"""Paired experiment: for each seed, build one wall and play every policy on
that exact wall, at each bot tier. Writes one CSV row per deal per policy.

usage: python3 experiment.py --config config.yaml --deals 10000 --seed-start 1
                             --tiers 1 2 3 --workers 2 --out results/deals.csv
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
from bots.greedy_bot import GreedyBot
from bots.random_bot import RandomBot
from bots.target_bot import TargetBot
from game import Game
from hand import shanten_seven_pairs, shanten_std, waits
from scoring import Ctx, score
from tiles import build_wall

ROOT = os.path.dirname(os.path.abspath(__file__))
SOURCES = ["tiles.py", "hand.py", "scoring.py", "game.py", "experiment.py",
           "bots/random_bot.py", "bots/greedy_bot.py", "bots/target_bot.py"]
FIELDS = ["tier", "seed", "policy", "seat", "outcome", "fan", "shape",
          "target_reached", "tenpai_reached", "winner", "loser", "focal_dealin",
          "self_draw", "draws", "turns", "items", "target_default_flag"]


def code_version():
    h = hashlib.sha256()
    for f in SOURCES:
        with open(os.path.join(ROOT, f), "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()[:12]


def config_hash(path):
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:12]


def make_bot(tier, role, rng):
    """role: 'A', 'B' (focal policies) or 'base' (baseline opponents)."""
    if tier == 1:
        return RandomBot(rng, target="A" if role == "A" else None)
    if tier == 2:
        return GreedyBot(rng, metric="7p" if role == "A" else "std")
    if tier == 3:
        return TargetBot(rng, mode={"A": "A", "B": "B", "base": "adapt"}[role])
    raise ValueError("unknown tier %r" % tier)


class Tracker:
    """Observes the focal player's discards to record whether the target
    shape was reached (tenpai on the target with a legal >= 3-fan win)."""

    def __init__(self, focal, policy, cfg):
        self.focal = focal
        self.policy = policy
        self.cfg = cfg
        self.target_reached = False
        self.tenpai = False

    def __call__(self, game, seat):
        if seat != self.focal or self.target_reached:
            return
        p = game.players[seat]
        c, melds = p.counts, p.melds
        if self.policy == "A":
            if not melds and shanten_seven_pairs(c) == 0:
                self.target_reached = self.tenpai = True
            elif p.waits:
                self.tenpai = True
            return
        if p.waits:
            self.tenpai = True
        if shanten_std(c, len(melds)) != 0:
            return
        for w in waits(c, len(melds), seven_pairs=False):
            c[w] += 1
            s = score(c, melds, Ctx(w, self_draw=True, seat=seat,
                                    prevailing=game.prevailing,
                                    flowers=p.flowers), self.cfg)
            c[w] -= 1
            if s is not None and s.shape != "seven_pairs" and \
                    s.fan >= self.cfg["table"]["min_fan"]:
                self.target_reached = True
                return


def run_deal(seed, tier, policy, cfg, check_invariants=False):
    ex = cfg["experiment"]
    wall = build_wall(seed)
    focal = seed % 4 if ex.get("focal_seat", "rotate") == "rotate" else int(ex["focal_seat"])
    bots = []
    for s in range(4):
        rng = random.Random("%d-%d-%d" % (seed, tier, s))
        bots.append(make_bot(tier, policy if s == focal else "base", rng))
    tr = Tracker(focal, policy, cfg)
    g = Game(wall, bots, cfg, prevailing_wind=ex.get("prevailing_wind", 0),
             observer=tr, check_invariants=check_invariants)
    r = g.play()
    if check_invariants and r.outcome == "wall":
        assert g.conservation() == 144
    focal_win = r.outcome == "win" and r.winner == focal
    row = {
        "tier": tier, "seed": seed, "policy": policy, "seat": focal,
        "outcome": ("focal_win" if focal_win else
                    "other_win" if r.outcome == "win" else "wall"),
        "fan": r.score.fan if focal_win else "",
        "shape": r.score.shape if r.outcome == "win" else "",
        "target_reached": int(tr.target_reached),
        "tenpai_reached": int(tr.tenpai),
        "winner": "" if r.winner is None else r.winner,
        "loser": "" if r.loser is None else r.loser,
        "focal_dealin": int(r.outcome == "win" and r.loser == focal),
        "self_draw": int(bool(r.self_draw)) if r.outcome == "win" else "",
        "draws": r.draws, "turns": r.turns,
        "items": ";".join("%s=%d" % kv for kv in sorted(r.score.items.items()))
                 if r.outcome == "win" else "",
        "target_default_flag": int(policy == "A" and
                                   cfg["targets"]["A"].get("flagged_default", False)),
    }
    if r.outcome == "win" and r.score.fan < cfg["table"]["min_fan"]:
        raise AssertionError("win below min fan: %r" % row)
    return row


def _worker(args):
    seeds, tiers, policies, cfg_path, check = args
    cfg = yaml_lite.load(cfg_path)
    out = []
    for tier in tiers:
        for seed in seeds:
            for pol in policies:
                out.append(run_deal(seed, tier, pol, cfg, check))
    return out


def run(cfg_path, deals, seed_start, tiers, policies, workers, out_path,
        check=False, chunk=250):
    seeds = list(range(seed_start, seed_start + deals))
    jobs = [(seeds[i:i + chunk], tiers, policies, cfg_path, check)
            for i in range(0, len(seeds), chunk)]
    t0 = time.time()
    rows = []
    if workers > 1:
        with Pool(workers) as pool:
            for i, part in enumerate(pool.imap(_worker, jobs)):
                rows.extend(part)
                if (i + 1) % max(1, len(jobs) // 10) == 0:
                    print("  %d/%d chunks, %.0fs" % (i + 1, len(jobs), time.time() - t0),
                          file=sys.stderr, flush=True)
    else:
        for j in jobs:
            rows.extend(_worker(j))
    rows.sort(key=lambda r: (r["tier"], r["seed"], policies.index(r["policy"])))
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    meta = {"config": cfg_path, "config_hash": config_hash(cfg_path),
            "code_version": code_version(), "seed_start": seed_start,
            "deals": deals, "tiers": tiers, "policies": policies,
            "rows": len(rows), "seconds": round(time.time() - t0, 1),
            "python": sys.version.split()[0]}
    with open(os.path.splitext(out_path)[0] + "_meta.json", "w") as fh:
        json.dump(meta, fh, indent=2)
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=os.path.join(ROOT, "config.yaml"))
    ap.add_argument("--deals", type=int)
    ap.add_argument("--seed-start", type=int)
    ap.add_argument("--tiers", type=int, nargs="+")
    ap.add_argument("--policies", nargs="+")
    ap.add_argument("--workers", type=int)
    ap.add_argument("--out", default=os.path.join(ROOT, "results", "deals.csv"))
    ap.add_argument("--check", action="store_true", help="tile-conservation asserts")
    a = ap.parse_args()
    cfg = yaml_lite.load(a.config)
    ex = cfg["experiment"]
    meta = run(a.config, a.deals or ex["deals"], a.seed_start or ex["seed_start"],
               a.tiers or ex["tiers"], a.policies or ex["policies"],
               a.workers or ex.get("workers", 1), a.out, a.check)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
