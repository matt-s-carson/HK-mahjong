"""Pilot runs that calibrate the win-chance estimator.

Every discard decision logs (target family, stage, raw estimate); at the
end of the round each record is marked 1 if that bot won the round.

Table: for each family|stage and for the pooled ALL|stage (stage = turns left:
T0 0-4, T1 5-8, T2 9-12, T3 13+), records are
binned by raw estimate; bin win rates are made monotone (pool-adjacent
violators) and stored as points (mean raw estimate, observed rate, n). The
estimator interpolates between points and blends the family curve with the
pooled curve according to how much family data there is.

Passes: pass 1 plays with raw estimates; each later pass plays with the
previous pass's table and refits on its own records, so the final table
describes the policy that will actually use it.

usage: python3 calibrate.py --deals 500 --passes 2 --seed-start 900001
"""
import argparse
import csv
import json
import os
from collections import defaultdict

import table_sim
import yaml_lite
from estimator import build_progress, rules_key

ROOT = os.path.dirname(os.path.abspath(__file__))
EDGES = [0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0]


def _pav(points):
    """Pool-adjacent-violators on [mean_pred, observed, n] sorted by mean_pred."""
    blocks = [list(p) for p in points]
    i = 0
    while i < len(blocks) - 1:
        if blocks[i][1] > blocks[i + 1][1]:
            a, b = blocks[i], blocks[i + 1]
            n = a[2] + b[2]
            blocks[i] = [(a[0] * a[2] + b[0] * b[2]) / n, (a[1] * a[2] + b[1] * b[2]) / n, n]
            del blocks[i + 1]
            i = max(0, i - 1)
        else:
            i += 1
    return [[round(x, 4), round(y, 4), int(n)] for x, y, n in blocks]


ZERO_MIN_N = 200


def merge_zero_heads(pts, min_n=ZERO_MIN_N):
    """A curve that starts with a bucket where nobody won reads every smaller
    estimate as exactly 0 (the curve runs from (0, 0) to that point). With
    fewer than min_n decisions that zero is noise: 31 ready hands that all
    missed made a 1-fan hand that needs the seat flower read 0.00% (coach
    screenshot hand 18, refit of 2026-12-09). Such a bucket is pooled into the
    next one. pts: [[mean_pred, observed, n], ...] sorted by mean_pred."""
    pts = [list(p) for p in pts]
    while len(pts) > 1 and pts[0][1] == 0 and pts[0][2] < min_n:
        a, b = pts[0], pts[1]
        n = a[2] + b[2]
        pts[1] = [round((a[0] * a[2] + b[0] * b[2]) / n, 4), round((a[1] * a[2] + b[1] * b[2]) / n, 4), int(n)]
        del pts[0]
    return pts


def _curve(rows, min_n):
    pts = []
    lo = -1.0
    for up in EDGES:
        sel = [(p, w) for p, w in rows if lo < p <= up]
        if len(sel) >= min_n:
            pts.append([sum(p for p, _ in sel) / len(sel), sum(w for _, w in sel) / len(sel),
                        len(sel)])
        lo = up
    return merge_zero_heads(_pav(pts))


def stage_records(records):
    """(family, curve key, raw, calibrated, won) from logged decision
    records, whose second field is the distance and second-to-last field the
    stage (turns-left bucket). Keys: T<stage>, plus "w" for tenpai."""
    return [(r[0], "T%d%s" % (r[-2], "w" if r[1] == 0 else ""), r[2], r[3], r[4])
            for r in records]


def build_table(records, min_n=30):
    """Curves keyed family|<key> and ALL|<key> from (family, key, raw,
    calibrated, won) records; the key is the stage, "T0".."T3"."""
    groups = defaultdict(list)
    for fam, k, p, _cal, won, *_ in records:
        groups["%s|%s" % (fam, k)].append((p, won))
        groups["ALL|%s" % k].append((p, won))
    table = {}
    for key, rows in sorted(groups.items()):
        pts = _curve(rows, min_n)
        if pts:
            table[key] = pts
    return table


def _outcomes(out_dir):
    rows = list(csv.DictReader(open(os.path.join(out_dir, "rounds.csv"))))
    n = len(rows)
    walls = sum(1 for r in rows if r["outcome"] == "wall")
    trig = sum(1 for r in rows if int(r["safety_triggers"]))
    return {"rounds": n, "wall_rate": round(walls / n, 4),
            "safety_round_rate": round(trig / n, 4)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=os.path.join(ROOT, "config.yaml"))
    ap.add_argument("--deals", type=int, default=500)
    ap.add_argument("--passes", type=int, default=2)
    ap.add_argument("--seed-start", type=int, default=900001)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--out", default=os.path.join(ROOT, "results", "calibration.json"))
    ap.add_argument("--work-dir", default=os.path.join(ROOT, "results"),
                    help="where the pilot_pass<k> run folders go (house-rule tables use their own)")
    a = ap.parse_args()
    if os.path.exists(a.out):
        os.remove(a.out)                      # pass 1 always starts from raw estimates
    history = []
    table, progress, records = {}, {}, []
    for k in range(1, a.passes + 1):
        out_dir = os.path.join(a.work_dir, "pilot_pass%d" % k)
        rules = rules_key(yaml_lite.load(a.config))
        if k > 1:
            with open(a.out, "w") as fh:
                json.dump({"rules": rules, "table": table, "progress": progress}, fh)
        meta, records = table_sim.run(a.config, a.deals, a.seed_start + (k - 1) * a.deals,
                                      a.workers, out_dir, log_calibration=True,
                                      calibration=a.out if k > 1 else "")
        table = build_table(stage_records(records))
        progress = build_progress([x for r in records for x in r[-1]])
        h = dict(_outcomes(out_dir), records=len(records), seed_start=meta["seed_start"])
        history.append(h)
        print("pass %d: %s" % (k, h), flush=True)
    with open(a.out, "w") as fh:
        json.dump({"rules": rules, "passes": history, "edges": EDGES, "table": table,
                   "progress": progress},
                  fh, indent=1)
    lines = ["# Estimator calibration\n",
             "| Pass | Rounds | Seeds from | Wall games | Rounds with safety trigger |",
             "|---|---|---|---|---|"]
    for i, h in enumerate(history, 1):
        lines.append("| %d | %d | %d | %.1f%% | %.1f%% |" % (
            i, h["rounds"], h["seed_start"], 100 * h["wall_rate"], 100 * h["safety_round_rate"]))
    lines += ["", "Final table (fitted on the last pass): mean raw estimate → observed win rate, "
              "monotone.\n", "| family\\|stage | points (raw → observed, n) |", "|---|---|"]
    for key, pts in sorted(table.items()):
        lines.append("| %s | %s |" % (key, "; ".join("%.3f→%.3f (%d)" % tuple(p)
                                                    for p in pts)))
    md = os.path.join(os.path.dirname(a.out), "calibration_report.md")
    with open(md, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print("wrote", a.out, "and", md)


if __name__ == "__main__":
    main()
