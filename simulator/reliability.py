"""Held-out check of the win-chance estimate against what happened.

Reads <run>/estimates.csv (one row per discard decision: the chosen target's
corrected estimate, whether that player went on to win the round, and the
round's seed) from a run whose seeds were not used for calibration, and
writes <run>/reliability.md:

  - predicted vs actual win rate by estimate bucket, overall and for each
    distance from ready
  - 95% intervals by resampling whole rounds (decisions in one round share
    an outcome, so treating them as independent would make the intervals
    far too narrow)
  - Brier score, against a constant-rate baseline

A bucket passes when its mean prediction is inside the interval or within
TOL (3 percentage points) of the actual rate.

usage: python3 reliability.py results/ev/heldout [--json]
"""
import csv
import json
import os
import random
import sys
from collections import defaultdict

EDGES = [0.0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1.0001]
TOL = 0.03
RESAMPLES = 400
STAGES = ["0-4", "5-8", "9-12", "13+"]


def load(run):
    rows = []
    with open(os.path.join(run, "estimates.csv")) as fh:
        for r in csv.DictReader(fh):
            rows.append((min(int(r["distance"]), 4), float(r["calibrated"]), int(r["won"]), r.get("seed", ""),
                         int(r.get("stage") or 0)))
    return rows


def _cells(rows, key):
    """{cell: {seed: [sum_pred, sum_won, n]}}"""
    cells = defaultdict(lambda: defaultdict(lambda: [0.0, 0, 0]))
    for r in rows:
        k = key(r)
        if k is None:
            continue
        a = cells[k][r[3]]
        a[0] += r[1]
        a[1] += r[2]
        a[2] += 1
    return cells


def _interval(per_seed, rng):
    seeds = list(per_seed.values())
    rates = []
    for _ in range(RESAMPLES):
        w = n = 0
        for _ in range(len(seeds)):
            s = seeds[rng.randrange(len(seeds))]
            w += s[1]
            n += s[2]
        if n:
            rates.append(w / n)
    rates.sort()
    return rates[int(0.025 * len(rates))], rates[int(0.975 * len(rates)) - 1]


def bucket_of(p):
    for i, (lo, hi) in enumerate(zip(EDGES, EDGES[1:])):
        if lo <= p < hi:
            return i
    return len(EDGES) - 2


def rows_for(rows, key, rng):
    out = []
    for k, per_seed in sorted(_cells(rows, key).items()):
        sp = sum(v[0] for v in per_seed.values())
        sw = sum(v[1] for v in per_seed.values())
        n = sum(v[2] for v in per_seed.values())
        lo, hi = _interval(per_seed, rng)
        pred, act = sp / n, sw / n
        ok = lo <= pred <= hi or abs(pred - act) <= TOL
        out.append({"cell": k, "n": n, "rounds": len(per_seed), "pred": pred, "actual": act,
                    "lo": lo, "hi": hi, "ok": ok})
    return out


def _fmt(cells, label):
    lines = ["| %s | Decisions (rounds) | Mean predicted | Actual win rate | 95%% interval | Gap | Pass |" % label,
             "|---|---|---|---|---|---|---|"]
    for c in cells:
        lines.append("| %s | %d (%d) | %.1f%% | %.1f%% | %.1f to %.1f%% | %+.1f pp | %s |" % (
            c["label"], c["n"], c["rounds"], 100 * c["pred"], 100 * c["actual"], 100 * c["lo"],
            100 * c["hi"], 100 * (c["pred"] - c["actual"]), "yes" if c["ok"] else "**no**"))
    return lines + [""]


def report(run):
    rows = load(run)
    rng = random.Random(20261204)
    n = len(rows)
    pred = sum(r[1] for r in rows) / n
    act = sum(r[2] for r in rows) / n
    brier = sum((r[1] - r[2]) ** 2 for r in rows) / n
    base = sum((act - r[2]) ** 2 for r in rows) / n
    by_d = rows_for(rows, lambda r: r[0], rng)
    for c in by_d:
        c["label"] = str(c["cell"])
    by_s = rows_for(rows, lambda r: r[4], rng)
    for c in by_s:
        c["label"] = STAGES[c["cell"]]
    allb = rows_for(rows, lambda r: bucket_of(r[1]), rng)

    def lab(c):
        lo, hi = EDGES[c["cell"]], min(1.0, EDGES[c["cell"] + 1])
        c["label"] = "%.0f to %.0f%%" % (100 * lo, 100 * hi)
    for c in allb:
        lab(c)
    per_d = {}
    for d in sorted({r[0] for r in rows}):
        cells = rows_for([r for r in rows if r[0] == d], lambda r: bucket_of(r[1]), rng)
        for c in cells:
            lab(c)
        per_d[d] = cells
    checked = by_d + by_s + allb + [c for cs in per_d.values() for c in cs if c["n"] >= 200]
    fails = [c for c in checked if not c["ok"]]
    summary = {"decisions": n, "rounds": len({r[3] for r in rows}), "mean_predicted": pred,
               "actual": act, "brier": brier, "brier_constant": base,
               "cells_checked": len(checked), "cells_failed": len(fails),
               "worst_gap_pp": max(abs(c["pred"] - c["actual"]) for c in checked) * 100}
    lines = ["# Win-chance estimate: held-out check", "",
             "Run: `%s`. Each decision is one discard: the estimate for the target the player "
             "chose, and whether that player won the round. These seeds were not used to fit the "
             "correction tables. Intervals come from resampling whole rounds." %
             os.path.basename(os.path.normpath(run)), "",
             "- Decisions: %d in %d rounds" % (n, summary["rounds"]),
             "- Mean predicted %.2f%%, actual %.2f%%" % (100 * pred, 100 * act),
             "- Brier score %.4f (always guessing the average rate scores %.4f; lower is better)"
             % (brier, base),
             "- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with "
             "200+ decisions): %d; failed: %d (a cell passes when the prediction is inside the "
             "interval or within %d pp)" % (len(checked), len(fails), round(100 * TOL)),
             "- Largest gap: %.1f pp" % summary["worst_gap_pp"], "",
             "### By distance from ready", ""]
    lines += _fmt(by_d, "Distance")
    lines += ["### By stage of the hand (turns left)", ""] + _fmt(by_s, "Turns left")
    lines += ["### All decisions by estimate", ""] + _fmt(allb, "Estimate")
    for d, cells in per_d.items():
        lines += ["### Distance %d" % d, ""] + _fmt(cells, "Estimate")
    path = os.path.join(run, "reliability.md")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    with open(os.path.join(run, "reliability.json"), "w") as fh:
        json.dump(summary, fh, indent=1)
    return summary, path


if __name__ == "__main__":
    s, path = report(sys.argv[1])
    print(path, json.dumps(s))
