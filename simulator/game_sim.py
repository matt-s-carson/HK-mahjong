"""Full games: four prevailing-wind rounds (East, South, West, North).

Structure: config `deal_rotation`. every_hand (current, the user's rule from
2026-12-04): the deal passes after every hand, so each wind round is exactly
4 hands. dealer_keeps (mahjonggame.hk "Full Game (4 Rounds)", the default
when the key is missing): the dealer keeps the deal after a dealer win or a
wall game; it passes only when a non-dealer wins. A wind round ends once all
four players have dealt; the game ends when the last North-round dealer
passes. Scores are cumulative points from payouts.py.

Two arms on identical game seeds, three EV opponents in both:
  EV  : the focal player is a plain EV bot (control; symmetric table)
  DEF : the focal player is an EV bot with the defensive rule switched on
The focal physical player rotates with the game number.

usage: python3 game_sim.py --games 1000 --seed-start 7000001 --workers 2 \
                           --out-dir results/games
"""
import argparse
import copy
import csv
import json
import os
import random
import sys
import time
from multiprocessing import Pool

import table_sim
import yaml_lite
from bots.ev_bot import EVBot
from estimator import Estimator
from game import Game
from labels import classify
from payouts import settle_result
from tiles import build_wall
from value_model import ValueModel

ROOT = os.path.dirname(os.path.abspath(__file__))
MAX_HANDS = 300
ARMS = ("EV", "DEF")
GAME_FIELDS = ["game", "arm", "focal", "hands", "score_0", "score_1", "score_2", "score_3",
               "focal_score", "focal_rank", "focal_wins", "focal_dealins",
               "focal_triggers", "focal_withholds", "focal_withhold_threat_tile",
               "focal_withhold_broke_tenpai"]
HAND_FIELDS = ["game", "arm", "hand", "seed", "prevailing", "dealer", "focal", "outcome",
               "winner", "loser", "win_type", "fan", "label", "net_0", "net_1", "net_2",
               "net_3", "focal_net", "focal_triggers", "focal_withholds"]


def _abs(p):
    return p if os.path.isabs(p) else os.path.join(ROOT, p)


DEAL_ROTATIONS = ("every_hand", "dealer_keeps")


def deal_passes(r, cfg):
    """Does the deal pass after this hand? Config `deal_rotation`:
    every_hand (the deal always passes: a wind round is 4 hands) or
    dealer_keeps (default when missing: passes only on a non-dealer win)."""
    rot = cfg.get("deal_rotation", "dealer_keeps") or "dealer_keeps"
    if rot not in DEAL_ROTATIONS:
        raise ValueError("unknown deal_rotation %r (use %s)" % (rot, " or ".join(DEAL_ROTATIONS)))
    if rot == "every_hand":
        return True
    return r.outcome == "win" and r.winner != 0


def play_game(game_no, seed_start, arm, cfg, cfg_def, est, vm):
    focal = game_no % 4
    scores = [0, 0, 0, 0]
    dealer, prevailing, passes, h = 0, 0, 0, 0
    hands = []
    tot = {"wins": 0, "dealins": 0, "triggers": 0, "withholds": 0, "threat": 0, "broke": 0}
    while prevailing < 4 and h < MAX_HANDS:
        seed = seed_start + game_no * MAX_HANDS + h
        phys = [(dealer + s) % 4 for s in range(4)]          # seat s -> physical player
        bots = []
        for s in range(4):
            p = phys[s]
            rng = random.Random("%d-%d-g-%d" % (game_no, h, p))
            c = cfg_def if (arm == "DEF" and p == focal) else cfg
            bots.append(EVBot(rng, c, est, vm))
        g = Game(build_wall(seed), bots, cfg, prevailing_wind=prevailing)
        r = g.play()
        net_seat = settle_result(r, cfg)
        net = [0, 0, 0, 0]
        for s in range(4):
            net[phys[s]] = net_seat[s]
            scores[phys[s]] += net_seat[s]
        fs = phys.index(focal)
        fb = bots[fs]
        win_p = phys[r.winner] if r.outcome == "win" else ""
        lose_p = phys[r.loser] if (r.outcome == "win" and r.loser is not None) else ""
        tot["wins"] += int(win_p == focal)
        tot["dealins"] += int(lose_p == focal)
        tot["triggers"] += fb.safety_triggers
        tot["withholds"] += fb.sacrifices
        tot["threat"] += fb.sac_averted
        tot["broke"] += fb.sac_broke_tenpai
        label = ""
        wt = ""
        if r.outcome == "win":
            label = classify(r.score)[0]
            wt = ("flower" if r.score.shape.startswith("flower") else
                  "robbing_kong" if "robbing_kong" in r.score.items else
                  "self_draw" if r.self_draw else "discard")
        hands.append({"game": game_no, "arm": arm, "hand": h, "seed": seed,
                      "prevailing": "ESWN"[prevailing], "dealer": dealer, "focal": focal,
                      "outcome": r.outcome, "winner": win_p, "loser": lose_p,
                      "win_type": wt, "fan": r.score.fan if r.outcome == "win" else "",
                      "label": label, "net_0": net[0], "net_1": net[1], "net_2": net[2],
                      "net_3": net[3], "focal_net": net[focal],
                      "focal_triggers": fb.safety_triggers, "focal_withholds": fb.sacrifices})
        if deal_passes(r, cfg):
            dealer = (dealer + 1) % 4
            passes += 1
            if passes == 4:
                passes = 0
                prevailing += 1
        h += 1
    if sum(scores) != 0:
        raise AssertionError("game %d not zero-sum" % game_no)
    order = sorted(range(4), key=lambda p: -scores[p])
    # average rank for ties (1 = best)
    rank = sum(1 + i for i, p in enumerate(order) if scores[p] == scores[focal]) / \
        sum(1 for p in order if scores[p] == scores[focal])
    row = {"game": game_no, "arm": arm, "focal": focal, "hands": h,
           "score_0": scores[0], "score_1": scores[1], "score_2": scores[2],
           "score_3": scores[3], "focal_score": scores[focal], "focal_rank": rank,
           "focal_wins": tot["wins"], "focal_dealins": tot["dealins"],
           "focal_triggers": tot["triggers"], "focal_withholds": tot["withholds"],
           "focal_withhold_threat_tile": tot["threat"],
           "focal_withhold_broke_tenpai": tot["broke"]}
    return row, hands


def _worker(args):
    games, seed_start, cfg_path, n_control = args
    cfg = yaml_lite.load(cfg_path)
    cfg["adaptive"]["safety"]["enabled"] = False
    cfg_def = copy.deepcopy(cfg)
    cfg_def["adaptive"]["safety"]["enabled"] = True
    est = Estimator(cfg, calibration=_abs(cfg["ev"]["calibration_P"]), policy="EV-A")
    vm = ValueModel(cfg, _abs(cfg["ev"]["calibration_V"]))
    out = []
    for gno in games:
        for arm in ARMS:
            if arm == "EV" and gno >= n_control:
                continue
            out.append(play_game(gno, seed_start, arm, cfg, cfg_def, est, vm))
    return out


def run(cfg_path, n_games, seed_start, workers, out_dir, chunk=10, n_control=None):
    """n_control: games (from game 0) that also run the EV control arm. The control's
    expected focal score is exactly 0 by symmetry, so a subset serves as a check."""
    n_control = n_games if n_control is None else n_control
    games = list(range(n_games))
    jobs = [(games[i:i + chunk], seed_start, cfg_path, n_control)
            for i in range(0, n_games, chunk)]
    t0 = time.time()
    res = []
    with Pool(workers) as pool:
        for part in pool.imap(_worker, jobs):
            res.extend(part)
            print("  %d game-arms done, %.0fs" % (len(res), time.time() - t0),
                  file=sys.stderr, flush=True)
    res.sort(key=lambda x: (x[0]["game"], ARMS.index(x[0]["arm"])))
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "games.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=GAME_FIELDS)
        w.writeheader()
        w.writerows(r for r, _ in res)
    with open(os.path.join(out_dir, "hands.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=HAND_FIELDS)
        w.writeheader()
        for _, hs in res:
            w.writerows(hs)
    meta = {"games": n_games, "control_games": n_control, "seed_start": seed_start,
            "arms": ARMS,
            "code_version": table_sim._hash(table_sim.SOURCES + ["payouts.py", "value_model.py",
                                                                 "bots/ev_bot.py",
                                                                 "game_sim.py"]),
            "seconds": round(time.time() - t0, 1), "python": sys.version.split()[0]}
    with open(os.path.join(out_dir, "meta.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=os.path.join(ROOT, "config.yaml"))
    ap.add_argument("--games", type=int, default=1000)
    ap.add_argument("--seed-start", type=int, default=7000001)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--control-games", type=int, default=None)
    ap.add_argument("--out-dir", default=os.path.join(ROOT, "results", "games"))
    a = ap.parse_args()
    print(json.dumps(run(a.config, a.games, a.seed_start, a.workers, a.out_dir,
                         n_control=a.control_games), indent=2))


if __name__ == "__main__":
    main()
