"""Four adaptive bots at one table. One row per round (rounds.csv) and one row
per player per round (players.csv).

usage: python3 table_sim.py --deals 10000 --seed-start 1 --workers 2 \
                            --out-dir results/table
"""
import argparse
import csv
import hashlib
import json
import os
import random
import sys
import time
from multiprocessing import Pool

import yaml_lite
from bots.adaptive_bot import AdaptiveBot
from estimator import Estimator, TurnContext
from game import Game
from hand import shanten, full_menu
from labels import classify
from payouts import settle_result
from tiles import build_wall

ROOT = os.path.dirname(os.path.abspath(__file__))
SOURCES = ["tiles.py", "hand.py", "scoring.py", "game.py", "estimator.py", "safety.py",
           "labels.py", "table_sim.py", "bots/adaptive_bot.py"]

ROUND_FIELDS = ["seed", "outcome", "winner", "loser", "win_type", "fan", "label", "combo",
                "items", "wall_left", "live_left", "draws", "turns",
                "winner_target_at_deal", "winner_target_end", "winner_switches",
                "winner_last_estimate", "others_tenpai", "others_legal_tenpai",
                "others_mean_distance", "safety_triggers", "sacrifices",
                "sac_averted", "sac_broke_tenpai", "claims",
                "net_0", "net_1", "net_2", "net_3"]
PLAYER_FIELDS = ["seed", "seat", "dealer", "result", "distance", "plan_distance",
                 "tenpai", "legal_tenpai", "target_at_deal", "target_end", "switches",
                 "safety_triggers", "sacrifices", "sac_averted", "sac_broke_tenpai",
                 "melds", "upgrades", "downgrades"]


def _hash(paths):
    h = hashlib.sha256()
    for f in paths:
        with open(os.path.join(ROOT, f), "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()[:12]


def run_round(seed, cfg, est=None, log_calibration=False, check_invariants=False,
              make_bots=None):
    """make_bots(seed) -> four bots; default is four win-maximising AdaptiveBots."""
    if make_bots is not None:
        bots = make_bots(seed)
    else:
        est = est or Estimator(cfg)
        bots = [AdaptiveBot(random.Random("%d-adaptive-%d" % (seed, s)), cfg, est,
                            log_calibration) for s in range(4)]
    g = Game(build_wall(seed), bots, cfg,
             prevailing_wind=cfg.get("table_sim", {}).get("prevailing_wind", 0),
             check_invariants=check_invariants)
    r = g.play()
    wall_left = g.wall.remaining()
    players = []
    for s, p in enumerate(g.players):
        k = len(p.melds)
        is_w = r.outcome == "win" and r.winner == s
        if is_w:
            dist = pdist = -1
            ten = leg = 1
        else:
            dist = shanten(p.counts, k)
            plans = full_menu(p.counts, p.melds, 27 + s, g.prevailing)
            pdist = min(pl.shanten(p.counts, p.melds) for pl in plans)
            ten = int(dist == 0)
            leg = 0
            if ten:
                ts, rn = TurnContext(g, s).legal_waits(p.counts, p.melds)
                leg = int(ts > 0)
        b = bots[s]
        players.append({
            "seed": seed, "seat": s, "dealer": int(s == 0),
            "result": "win" if is_w else ("dealt_in" if r.outcome == "win" and r.loser == s
                                          else "none"),
            "distance": dist, "plan_distance": pdist if pdist < 99 else "",
            "tenpai": ten, "legal_tenpai": leg,
            "target_at_deal": b.target_at_deal or "", "target_end": b.target_family or "",
            "switches": b.switches, "safety_triggers": b.safety_triggers,
            "sacrifices": b.sacrifices,
            "sac_averted": b.sac_averted, "sac_broke_tenpai": b.sac_broke_tenpai,
            "melds": sum(1 for m in p.melds if not (m[0] == "kong" and m[2])),
            "upgrades": getattr(b, "upgrades", ""),
            "downgrades": getattr(b, "downgrades", ""),
        })
    others = [pl for pl in players if pl["result"] != "win"]
    row = {
        "seed": seed, "outcome": r.outcome,
        "wall_left": wall_left, "live_left": wall_left - g.wall.reserve,
        "draws": r.draws, "turns": r.turns,
        "others_tenpai": sum(pl["tenpai"] for pl in others),
        "others_legal_tenpai": sum(pl["legal_tenpai"] for pl in others),
        "others_mean_distance": round(sum(pl["distance"] for pl in others) / len(others), 3),
        "safety_triggers": sum(b.safety_triggers for b in bots),
        "sacrifices": sum(b.sacrifices for b in bots),
        "sac_averted": sum(b.sac_averted for b in bots),
        "sac_broke_tenpai": sum(b.sac_broke_tenpai for b in bots),
        "claims": sum(pl["melds"] for pl in players),
    }
    net = settle_result(r, cfg)
    for s_ in range(4):
        row["net_%d" % s_] = net[s_]
    if r.outcome == "win":
        main, combo = classify(r.score)
        wb = bots[r.winner]
        wt = ("flower" if r.score.shape.startswith("flower") else
              "robbing_kong" if "robbing_kong" in r.score.items else
              "self_draw" if r.self_draw else "discard")
        row.update({
            "winner": r.winner, "loser": "" if r.loser is None else r.loser,
            "win_type": wt, "fan": r.score.fan, "label": main, "combo": combo,
            "items": ";".join("%s=%d" % kv for kv in sorted(r.score.items.items())),
            "winner_target_at_deal": wb.target_at_deal or "",
            "winner_target_end": wb.target_family or "",
            "winner_switches": wb.switches,
            "winner_last_estimate": "" if wb.last_estimate is None
            else round(wb.last_estimate, 4),
        })
        if r.score.fan < cfg["table"]["min_fan"]:
            raise AssertionError("win below min fan at seed %d" % seed)
    calib = []
    if log_calibration:
        for s, b in enumerate(bots):
            won = int(r.outcome == "win" and r.winner == s)
            if hasattr(b, "vlog"):
                got = net[s] if won else 0
                # points paid when an opponent won (ev_sim.fit_loss)
                paid = -net[s] if r.outcome == "win" and not won else 0
                # EV records carry the distance up to 6 (from vlog) for the V fit
                calib += [(fam, vd, p, pc, won, g, v, got, paid, po, stage, prog)
                          for (fam, d, p, pc, stage, prog), (_f, g, vd, v, po) in zip(b.calib, b.vlog)]
            else:
                calib += [(fam, d, p, pc, won, stage, prog)
                          for (fam, d, p, pc, stage, prog) in b.calib]
    return row, players, calib


def _worker(args):
    seeds, cfg_path, log_cal, calibration = args
    cfg = yaml_lite.load(cfg_path)
    est = Estimator(cfg, calibration=calibration)
    out = []
    for s in seeds:
        out.append(run_round(s, cfg, est, log_cal))
    return out


def run(cfg_path, deals, seed_start, workers, out_dir, log_calibration=False, chunk=100,
        calibration=None):
    """calibration: None = path from config; "" = raw estimates; else a path."""
    seeds = list(range(seed_start, seed_start + deals))
    jobs = [(seeds[i:i + chunk], cfg_path, log_calibration, calibration)
            for i in range(0, len(seeds), chunk)]
    t0 = time.time()
    results = []
    if workers > 1:
        with Pool(workers) as pool:
            for part in pool.imap(_worker, jobs):
                results.extend(part)
                print("  %d/%d rounds, %.0fs" % (len(results), deals, time.time() - t0),
                      file=sys.stderr, flush=True)
    else:
        for j in jobs:
            results.extend(_worker(j))
    results.sort(key=lambda x: x[0]["seed"])
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "rounds.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=ROUND_FIELDS)
        w.writeheader()
        w.writerows(r for r, _, _ in results)
    with open(os.path.join(out_dir, "players.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=PLAYER_FIELDS)
        w.writeheader()
        for _, ps, _ in results:
            w.writerows(ps)
    calib = [c for _, _, cs in results for c in cs]
    if log_calibration:
        with open(os.path.join(out_dir, "estimates.csv"), "w", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["family", "distance", "raw", "calibrated", "won", "stage", "seed"])
            w.writerows((f, d, round(p, 5), round(pc, 5), won, rec[-2], r["seed"])
                        for r, _, cs in results for rec in cs for f, d, p, pc, won in [rec[:5]])
    meta = {"config_hash": _hash([os.path.relpath(cfg_path, ROOT)])
            if os.path.abspath(cfg_path).startswith(ROOT) else None,
            "code_version": _hash(SOURCES), "seed_start": seed_start, "deals": deals,
            "seconds": round(time.time() - t0, 1), "python": sys.version.split()[0],
            "calibration_records": len(calib),
            "calibration": calibration if calibration is not None else "config"}
    with open(os.path.join(out_dir, "meta.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    return meta, calib


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=os.path.join(ROOT, "config.yaml"))
    ap.add_argument("--deals", type=int)
    ap.add_argument("--seed-start", type=int)
    ap.add_argument("--workers", type=int)
    ap.add_argument("--out-dir", default=os.path.join(ROOT, "results", "table"))
    ap.add_argument("--no-estimate-log", action="store_true",
                    help="skip estimates.csv (out-of-sample calibration check)")
    a = ap.parse_args()
    cfg = yaml_lite.load(a.config)
    ts = cfg.get("table_sim", {})
    meta, _ = run(a.config, a.deals or ts.get("deals", 10000),
                  a.seed_start or ts.get("seed_start", 1),
                  a.workers or ts.get("workers", 1), a.out_dir,
                  log_calibration=not a.no_estimate_log)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
