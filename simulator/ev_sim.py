"""All-EV table: four EV-maximising bots (bots/ev_bot.py).

calibrate: two passes of pilot hands fit the P (win chance) and V (points if
           won) correction tables for this setting (policy "EV-A").
run:       the main table run; writes rounds/players CSVs like table_sim.py,
           plus per-decision estimates for out-of-sample checks.

usage:
  python3 ev_sim.py calibrate --deals 500 --seed-start 5000001
  python3 ev_sim.py run --deals 10000 --seed-start 1 --out-dir results/ev
"""
import argparse
import csv
import json
import os
import random
import sys
import time
from collections import defaultdict
from multiprocessing import Pool

import calibrate as calib_mod
import table_sim
import yaml_lite
from bots.ev_bot import EVBot
from estimator import Estimator, build_progress, rules_key
from value_model import ValueModel

ROOT = os.path.dirname(os.path.abspath(__file__))
POLICY = "EV-A"
SOURCES = table_sim.SOURCES + ["payouts.py", "value_model.py", "bots/ev_bot.py", "ev_sim.py"]


def _abs(path):
    if not path:
        return path
    return path if os.path.isabs(path) else os.path.join(ROOT, path)


def _worker(args):
    seeds, cfg_path, log, p_path, v_path = args
    cfg = yaml_lite.load(cfg_path)
    est = Estimator(cfg, calibration=p_path if p_path else "", policy=POLICY)
    vm = ValueModel(cfg, v_path)

    def make_bots(seed):
        return [EVBot(random.Random("%d-ev-%d" % (seed, s)), cfg, est, vm, log)
                for s in range(4)]

    return [table_sim.run_round(s, cfg, log_calibration=log, make_bots=make_bots)
            for s in seeds]


def play(cfg_path, deals, seed_start, workers, out_dir, p_path, v_path, log=True, chunk=100):
    seeds = list(range(seed_start, seed_start + deals))
    jobs = [(seeds[i:i + chunk], cfg_path, log, p_path, v_path)
            for i in range(0, len(seeds), chunk)]
    t0 = time.time()
    results = []
    with Pool(workers) as pool:
        for part in pool.imap(_worker, jobs):
            results.extend(part)
            print("  %d/%d rounds, %.0fs" % (len(results), deals, time.time() - t0),
                  file=sys.stderr, flush=True)
    results.sort(key=lambda x: x[0]["seed"])
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "rounds.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=table_sim.ROUND_FIELDS)
        w.writeheader()
        w.writerows(r for r, _, _ in results)
    with open(os.path.join(out_dir, "players.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=table_sim.PLAYER_FIELDS)
        w.writeheader()
        for _, ps, _ in results:
            w.writerows(ps)
    recs = [c for _, _, cs in results for c in cs]
    if log:
        with open(os.path.join(out_dir, "estimates.csv"), "w", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["family", "distance", "raw", "calibrated", "won", "g", "v_pred",
                        "points_won", "stage", "seed", "paid", "p_opp"])
            w.writerows((f, d, round(p, 5), round(pc, 5), won, g, round(v, 2), got, stage, r["seed"],
                         paid, round(po, 4))
                        for r, _, cs in results for f, d, p, pc, won, g, v, got, paid, po, stage, _ in cs)
    meta = {"policy": POLICY, "code_version": table_sim._hash(SOURCES),
            "seed_start": seed_start, "deals": deals, "seconds": round(time.time() - t0, 1),
            "calibration_P": p_path, "calibration_V": v_path,
            "python": sys.version.split()[0]}
    with open(os.path.join(out_dir, "meta.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    return meta, recs


V_MAX_DIST = 6


def _non_increasing(means):
    """Weighted pool-adjacent-violators: the closest non-increasing sequence.
    means: [(mean, n)] in order of distance; returns one value per entry."""
    blocks = []                                   # [total, n, count]
    for m, n in means:
        blocks.append([m * n, n, 1])
        while len(blocks) > 1 and blocks[-2][0] / blocks[-2][1] < blocks[-1][0] / blocks[-1][1]:
            t, n2, c = blocks.pop()
            blocks[-1][0] += t
            blocks[-1][1] += n2
            blocks[-1][2] += c
    out = []
    for t, n, c in blocks:
        out.extend([t / n] * c)
    return out


def fit_v(recs):
    """Mean points collected on won hands by family|g|distance and family|*.

    Distances 1-6 each get a cell (6 = six or more steps away), forced to
    be non-increasing with distance (changed 2026-12-07). The wins behind a
    far-away target are often cheaper hands the player switched to, so its
    value falls with distance. Two earlier versions got this wrong:
      - separate noisy cells sometimes rose with distance (all chows, 3 fan:
        52.8 points two steps away, 63.7 three away), so the coach preferred
        discards that left the hand further from ready;
      - one pooled cell for distances 1-4 (2026-12-04) fixed that, but gave a
        Pearl Dragon six steps away the same 304 points as one a step away.
        In the stress test the coach's EV for such long shots was 30+ points
        above what replays collected, against about 12 for hands a step away.
    A monotone fit keeps both: no rise with distance, and real decline.
    Ready hands (distance 0) keep their own cell, outside the monotone fit;
    their value is usually exact anyway."""
    cell, fam = defaultdict(list), defaultdict(list)
    for f, d, p, pc, won, g, v, got, *_ in recs:
        if won:
            cell[(f, g, min(d, V_MAX_DIST))].append(got)
            fam["%s|*" % f].append(got)
    table = {}
    for (f, g) in {(f, g) for f, g, _ in cell}:
        if (f, g, 0) in cell:
            v0 = cell[(f, g, 0)]
            table["%s|%d|0" % (f, g)] = [round(sum(v0) / len(v0), 2), len(v0)]
        ds = [d for d in range(1, V_MAX_DIST + 1) if (f, g, d) in cell]
        if not ds:
            continue
        fitted = _non_increasing([(sum(cell[(f, g, d)]) / len(cell[(f, g, d)]), len(cell[(f, g, d)])) for d in ds])
        for d, val in zip(ds, fitted):
            table["%s|%d|%d" % (f, g, d)] = [round(val, 2), len(cell[(f, g, d)])]
    table.update({k: [round(sum(v) / len(v), 2), len(v)] for k, v in fam.items()})
    return table


def v_check(recs):
    won = [(v, got) for f, d, p, pc, w, g, v, got, *_ in recs if w]
    if not won:
        return None
    return {"won_decisions": len(won),
            "mean_predicted_V": round(sum(v for v, _ in won) / len(won), 1),
            "mean_realised": round(sum(g for _, g in won) / len(won), 1)}


LOSS_MIN_N = 200


def fit_loss(recs):
    """Loss per unit of P_opp: points paid to opponents' wins over the summed
    P_opp of the decisions, by family|T<stage>, family|* and ALL (added
    2026-12-07). One L for every target undercounted losses: in replays a
    half flush 2-3 steps away paid 46 points a hand against 21 estimated, an
    all-chows hand 28 against 22. Keyed by stage, not distance (distance
    cells rewarded staying further from ready). Cells: [value, decisions]."""
    acc = defaultdict(lambda: [0.0, 0.0, 0])
    for f, d, p, pc, won, g, v, got, paid, po, stage, *_ in recs:
        for k in ("%s|T%d" % (f, stage), "%s|*" % f, "ALL"):
            a = acc[k]
            a[0] += paid
            a[1] += po
            a[2] += 1
    return {k: [round(a[0] / a[1], 2), a[2]] for k, a in acc.items()
            if a[1] > 0 and (a[2] >= LOSS_MIN_N or k == "ALL")}


def fit_L(out_dirs):
    """Mean payment per non-winner over the won rounds in these runs' rounds.csv
    (added 2026-12-07). The config value, 22.9, came from an early baseline;
    once the EV bots played bigger hands the real figure was about 59."""
    pay = n = 0
    for d in out_dirs:
        for r in csv.DictReader(open(os.path.join(d, "rounds.csv"))):
            if r["outcome"] != "win":
                continue
            for s in range(4):
                if s != int(r["winner"]):
                    pay -= float(r["net_%d" % s])
                    n += 1
    return round(pay / n, 2) if n else None


def _outcomes(out_dir):
    rows = list(csv.DictReader(open(os.path.join(out_dir, "rounds.csv"))))
    walls = sum(1 for r in rows if r["outcome"] == "wall")
    return {"rounds": len(rows), "wall_rate": round(walls / len(rows), 4)}


def calibrate(cfg_path, deals, seed_start, workers, passes=2, work_dir=None, pool=2, init_dir=None):
    """pool: how many recent passes each fit pools (from pass 3 on, or from
    pass 1 when starting from init_dir). init_dir: a folder with
    calib_P_A.json and calib_V_A.json to start from instead of raw estimates
    (2026-12-08: continuing a house-rule fit with a wider pool)."""
    cfg = yaml_lite.load(cfg_path)
    p_out, v_out = _abs(cfg["ev"]["calibration_P"]), _abs(cfg["ev"]["calibration_V"])
    os.makedirs(os.path.dirname(p_out), exist_ok=True)
    rules = rules_key(cfg, POLICY)
    p_path = v_path = None
    if init_dir:
        p_path = os.path.join(_abs(init_dir), "calib_P_A.json")
        v_path = os.path.join(_abs(init_dir), "calib_V_A.json")
    history = []
    window = []                                   # [(records, run folder)] of recent passes
    for k in range(1, passes + 1):
        out_dir = os.path.join(work_dir or os.path.join(ROOT, "results", "ev"), "pilot_pass%d" % k)
        meta, recs = play(cfg_path, deals, seed_start + (k - 1) * deals, workers, out_dir,
                          p_path, v_path)
        # The EV policy moves with its own tables, so pass-to-pass fits
        # swing (wall games 13% -> 19% -> 37% in one run). From pass 3 on,
        # every fit pools the last `pool` passes, which damps the swing.
        window = (window + [(recs, out_dir)])[-pool:]
        use = window if (k >= 3 or init_dir) else window[-1:]
        fit = [x for rs, _ in use for x in rs]
        L = fit_L([d for _, d in use])
        ptab = calib_mod.build_table(calib_mod.stage_records(fit))
        prog = build_progress([x for r in fit for x in r[-1]])
        vtab = fit_v(fit)
        loss = fit_loss(fit)
        h = dict(_outcomes(out_dir), seed_start=meta["seed_start"], records=len(recs),
                 v_check=v_check(recs), L=L)
        history.append(h)
        print("pass %d: %s" % (k, h), flush=True)
        with open(p_out, "w") as fh:
            json.dump({"rules": rules, "passes": history, "table": ptab, "progress": prog},
                      fh, indent=1)
        with open(v_out, "w") as fh:
            json.dump({"rules": rules, "passes": history, "L": L, "loss": loss, "table": vtab},
                      fh, indent=1)
        p_path, v_path = p_out, v_out
    return history


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["calibrate", "run"])
    ap.add_argument("--config", default=os.path.join(ROOT, "config.yaml"))
    ap.add_argument("--deals", type=int, default=500)
    ap.add_argument("--seed-start", type=int, default=5000001)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--passes", type=int, default=2)
    ap.add_argument("--out-dir", default=os.path.join(ROOT, "results", "ev"))
    ap.add_argument("--pool", type=int, default=2, help="calibrate: recent passes each fit pools")
    ap.add_argument("--init-from", default=None, help="calibrate: folder of P/V tables to start from")
    a = ap.parse_args()
    if a.mode == "calibrate":
        # --out-dir also holds the calibration pilot runs (house-rule tables use their own)
        calibrate(a.config, a.deals, a.seed_start, a.workers, a.passes, a.out_dir, a.pool, a.init_from)
    else:
        cfg = yaml_lite.load(a.config)
        meta, _ = play(a.config, a.deals, a.seed_start, a.workers, a.out_dir,
                       _abs(cfg["ev"]["calibration_P"]), _abs(cfg["ev"]["calibration_V"]))
        print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
