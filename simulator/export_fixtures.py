"""Export JSON parity fixtures for the JavaScript engine (app milestone 1).

Writes to ../app/fixtures/:
  rules.json / rules.js   config.yaml as JSON (the app's single rules source)
  parity-fixtures.js      scoring, shanten, payouts, walls and engine traces

usage: python3 export_fixtures.py [--out ../app/fixtures]
"""
import argparse
import copy
import hashlib
import json
import os
import random
import sys
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)

import yaml_lite                                    # noqa: E402
from game import Game                               # noqa: E402
from hand import (shanten, shanten_std, shanten_seven_pairs, shanten_orphans,  # noqa: E402
                  waits, decompositions, MODE_STD, MODE_PUNGS, MODE_CHOWS)
from payouts import settle, base_points             # noqa: E402
from scoring import Ctx, score, is_legal_win        # noqa: E402
from tiles import build_wall, counts_of, parse      # noqa: E402
import tests.test_scoring as ts                     # noqa: E402

CFG = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
CFG_NF = copy.deepcopy(CFG)
CFG_NF["table"]["flower_table"] = False

CTX_FIELDS = ("win_tile", "self_draw", "seat", "prevailing", "flowers", "last_tile",
              "kong_chain", "robbing_kong", "heavenly", "earthly", "human")


def jcfg(cfg):
    """JSON-safe config (int keys become strings)."""
    return json.loads(json.dumps(cfg))


def score_json(s):
    if s is None:
        return None
    return {"fan": s.fan, "items": dict(s.items), "shape": s.shape, "is_limit": s.is_limit}


def ctx_json(ctx):
    d = {f: getattr(ctx, f) for f in CTX_FIELDS}
    d["flowers"] = list(d["flowers"])
    return d


def melds_json(melds):
    return [[t, k, bool(c)] for (t, k, c) in melds]


# --------------------------------------------------------------- scoring
def scoring_fixtures():
    """Every score() call made by the 37 tests in tests/test_scoring.py."""
    calls = []
    orig = ts.score

    def rec(c, melds, ctx, cfg):
        s = orig(c, melds, ctx, cfg)
        test_id = getattr(rec, "current", "?")
        calls.append({"test": test_id, "counts": list(c), "melds": melds_json(melds),
                      "ctx": ctx_json(ctx), "flower_table": cfg["table"]["flower_table"],
                      "expected": score_json(s),
                      "legal": bool(is_legal_win(s, cfg))})
        kf = cfg["house_rules"].get("kong_fan") or {}
        if kf.get("enabled"):                     # kong house rule (2026-12-08)
            calls[-1]["kong_fan"] = kf.get("fan", 1)
        return s

    ts.score = rec
    suite = unittest.defaultTestLoader.loadTestsFromModule(ts)
    tests = []

    def flatten(x):
        for t in x:
            if isinstance(t, unittest.TestSuite):
                flatten(t)
            else:
                tests.append(t)
    flatten(suite)
    n_ok = 0
    for t in tests:
        rec.current = t.id().split(".", 2)[-1]
        res = unittest.TestResult()
        t.run(res)
        if res.wasSuccessful():
            n_ok += 1
        else:
            raise SystemExit("python scoring test failed: %s" % t.id())
    ts.score = orig
    return {"tests": n_ok, "calls": calls}


def random_complete(rng, n_melds):
    """A complete hand with n_melds declared melds (or seven pairs / orphans)."""
    while True:
        r = rng.random()
        c = [0] * 34
        melds = []
        if n_melds == 0 and r < 0.08:
            ks = rng.sample(range(34), 7)
            for k in ks:
                c[k] += 2
        elif n_melds == 0 and r < 0.10:
            orph = [0, 8, 9, 17, 18, 26] + list(range(27, 34))
            for k in orph:
                c[k] += 1
            c[rng.choice(orph)] += 1
        else:
            # bias toward one suit + honours sometimes, for flush coverage
            suits = [rng.randrange(3)] if rng.random() < 0.35 else [0, 1, 2]
            honor_p = rng.choice((0.0, 0.3, 0.6))
            all_c = [0] * 34
            for i in range(4):
                if rng.random() < honor_p:
                    k = rng.randrange(27, 34)
                    typ = "pung"
                elif rng.random() < 0.45:
                    k = rng.choice(suits) * 9 + rng.randrange(9)
                    typ = "pung"
                else:
                    k = rng.choice(suits) * 9 + rng.randrange(7)
                    typ = "chow"
                if i < n_melds:
                    if typ == "pung" and rng.random() < 0.25:
                        typ = "kong"
                    melds.append((typ, k, typ == "kong" and rng.random() < 0.4))
                    if typ == "chow":
                        for j in range(3):
                            all_c[k + j] += 1
                    else:
                        all_c[k] += 4 if typ == "kong" else 3
                else:
                    if typ == "chow":
                        for j in range(3):
                            c[k + j] += 1
                    else:
                        c[k] += 3
            pair = rng.randrange(27, 34) if rng.random() < honor_p else \
                rng.choice(suits) * 9 + rng.randrange(9)
            c[pair] += 2
            if any(c[k] + all_c[k] > 4 for k in range(34)):
                continue
        if max(c) > 4:
            continue
        return c, melds


def random_ctx(rng, c, melds):
    tiles = [k for k in range(34) if c[k]]
    win = rng.choice(tiles)
    sd = rng.random() < 0.4
    fl = sorted(rng.sample(range(34, 42), rng.choice((0, 0, 1, 1, 2, 3, 4, 5))))
    kc = 0
    if sd and any(m[0] == "kong" for m in melds):
        kc = rng.choice((0, 1, 1, 2))
    r = rng.random()
    return Ctx(win, self_draw=sd, seat=rng.randrange(4), prevailing=27 + rng.randrange(4),
               flowers=fl, last_tile=rng.random() < 0.08, kong_chain=kc,
               robbing_kong=(not sd and rng.random() < 0.05),
               heavenly=(sd and r < 0.01), earthly=(not sd and r < 0.01),
               human=(sd and 0.01 <= r < 0.02))


def random_scoring(n, seed):
    rng = random.Random(seed)
    out = []
    for i in range(n):
        nm = rng.choice((0, 0, 0, 1, 2, 3, 4))
        c, melds = random_complete(rng, nm)
        if rng.random() < 0.1:              # break it: should score None
            ks = [k for k in range(34) if c[k]]
            c[rng.choice(ks)] -= 1
            c[rng.randrange(34)] += 1
            if max(c) > 4:
                continue
        ctx = random_ctx(rng, c, melds)
        if ctx.win_tile >= 34 or c[ctx.win_tile] == 0:
            continue
        cfg = CFG if rng.random() < 0.7 else CFG_NF
        s = score(c, melds, ctx, cfg)
        out.append({"counts": c, "melds": melds_json(melds), "ctx": ctx_json(ctx),
                    "flower_table": cfg["table"]["flower_table"],
                    "expected": score_json(s), "legal": bool(is_legal_win(s, cfg))})
    return out


# --------------------------------------------------------------- shanten
MASKS = [(True, True, True, True), (True, False, False, True), (False, True, True, True),
         (False, False, True, False), (True, True, False, True)]


def shanten_fixtures(n, seed):
    rng = random.Random(seed)
    pool = [k for k in range(34) for _ in range(4)]
    out = []
    for i in range(n):
        k = rng.choice((0, 0, 0, 1, 2, 3))
        size = 13 - 3 * k + (1 if rng.random() < 0.3 else 0)
        if rng.random() < 0.5:
            # near-complete: start from a complete 14-tile hand and perturb
            c, _ = random_complete(rng, 0)
            tiles = [t for t in range(34) for _ in range(c[t])]
            rng.shuffle(tiles)
            tiles = tiles[:size]
            for _ in range(rng.choice((0, 1, 2, 3))):
                tiles[rng.randrange(len(tiles))] = rng.randrange(34)
            c = counts_of(tiles)
            if max(c) > 4:
                continue
        else:
            c = counts_of(rng.sample(pool, size))
        mode = rng.choice((MODE_STD, MODE_STD, MODE_PUNGS, MODE_CHOWS))
        mask = rng.choice(MASKS)
        hon = [h for h in range(27, 34) if c[h] >= 1]
        forced = tuple(sorted(rng.sample(hon, min(len(hon), rng.choice((0, 0, 1, 2))))))
        if len(forced) > 4 - k:
            forced = ()
        rec = {"counts": c, "k": k, "std": shanten_std(c, k),
               "seven_pairs": shanten_seven_pairs(c, k), "orphans": shanten_orphans(c, k),
               "shanten": shanten(c, k),
               "restricted": {"mode": mode, "mask": list(mask), "forced": list(forced),
                              "value": shanten_std(c, k, mode, mask, forced)}}
        if sum(c) % 3 == 1:
            rec["waits"] = waits(list(c), k, True)
        if sum(c) % 3 == 2:
            rec["decompositions"] = [[p, [list(s) for s in sets]]
                                     for (p, sets) in decompositions(c)]
        out.append(rec)
    return out


# --------------------------------------------------------------- payouts
def payout_fixtures():
    out = []
    for fan in range(0, 16):
        for winner in range(4):
            out.append({"fan": fan, "winner": winner, "loser": None, "self_draw": True,
                        "base": base_points(fan, CFG),
                        "net": settle("win", winner, None, fan, True, CFG)})
            for loser in range(4):
                if loser != winner:
                    out.append({"fan": fan, "winner": winner, "loser": loser,
                                "self_draw": False, "base": base_points(fan, CFG),
                                "net": settle("win", winner, loser, fan, False, CFG)})
    out.append({"outcome": "wall", "net": settle("wall", None, None, 0, False, CFG)})
    return out


# --------------------------------------------------------------- walls + engine
class ScriptBot:
    """Deterministic bot shared with the JS test suite (no RNG), so the two
    engines can be compared move for move on the same walls.
    style 'greedy': takes every pung/kong/chow and declares every kong.
    style 'passive': never calls."""

    def __init__(self, style):
        self.style = style

    def decide_discard(self, g, seat):
        p = g.players[seat]
        if self.style == "shanten":
            best, pick = 99, None
            for t in range(34):
                if p.counts[t]:
                    p.counts[t] -= 1
                    s = shanten(p.counts, len(p.melds))
                    p.counts[t] += 1
                    if s < best:
                        best, pick = s, t
            return pick
        tiles = [k for k in range(34) for _ in range(p.counts[k])]
        return tiles[(g.turns * 7 + seat * 3 + len(p.discards)) % len(tiles)]

    def decide_call(self, g, seat, d, opts):
        if self.style == "shanten":
            p = g.players[seat]
            k = len(p.melds)
            base = shanten(p.counts, k)
            for o in opts:
                if o == "kong":
                    continue
                c = list(p.counts)
                if o == "pung":
                    c[d] -= 2
                else:
                    for x in range(o[1], o[1] + 3):
                        if x != d:
                            c[x] -= 1
                best = 99
                for t in range(34):
                    if c[t]:
                        c[t] -= 1
                        best = min(best, shanten(c, k + 1))
                        c[t] += 1
                if best < base:
                    return o
            return None
        if self.style != "greedy":
            return None
        return opts[(g.turns + seat) % len(opts)]

    def decide_kong(self, g, seat, opts):
        if self.style == "shanten":
            return opts[0]
        if self.style != "greedy":
            return None
        return opts[g.turns % len(opts)]

    def decide_win(self, g, seat, s):
        return True


STYLES = {"greedy": ["greedy"] * 4, "passive": ["passive"] * 4,
          "mixed": ["greedy", "passive", "greedy", "passive"],
          "shanten": ["shanten"] * 4}


def wall_fixtures(n_walls, seed_start):
    walls = []
    for seed in range(seed_start, seed_start + n_walls):
        w = build_wall(seed)
        g = Game(w, [ScriptBot("passive")] * 4, CFG)
        r = g.deal()
        walls.append({"seed": seed, "tiles": w,
                      "deal": [{"counts": list(p.counts), "flowers": list(p.flowers)}
                               for p in g.players],
                      "head": g.wall.head, "tail": g.wall.tail,
                      "deal_result": None if r is None else result_json(r, g)})
    return walls


def result_json(r, g):
    d = {"outcome": r.outcome, "winner": r.winner, "loser": r.loser,
         "self_draw": bool(r.self_draw), "draws": r.draws, "turns": r.turns,
         "win_tile": r.win_tile, "score": score_json(r.score)}
    d["players"] = [{"counts": list(p.counts), "melds": melds_json(p.melds),
                     "flowers": list(p.flowers), "discards": list(p.discards)}
                    for p in g.players]
    d["wall"] = [g.wall.head, g.wall.tail]
    return d


def engine_traces(walls):
    out = []
    for w in walls:
        for style, seats in STYLES.items():
            for prev in (0, 2):
                g = Game(w["tiles"], [ScriptBot(s) for s in seats], CFG,
                         prevailing_wind=prev, check_invariants=True)
                r = g.play()
                if g.conservation() != 144:
                    raise AssertionError("conservation")
                out.append({"seed": w["seed"], "style": style, "prevailing_wind": prev,
                            "result": result_json(r, g),
                            "settle": settle("win" if r.outcome == "win" else "wall",
                                             r.winner, r.loser,
                                             r.score.fan if r.score else 0,
                                             r.self_draw or r.loser is None, CFG)})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "..", "app", "fixtures"))
    ap.add_argument("--walls", type=int, default=50)
    ap.add_argument("--trace-walls", type=int, default=300)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    rules = jcfg(CFG)
    with open(os.path.join(ROOT, "config.yaml"), "rb") as f:
        cfg_hash = hashlib.sha256(f.read()).hexdigest()[:12]
    rules["_source"] = {"file": "simulator/config.yaml", "sha256_12": cfg_hash}

    sf = scoring_fixtures()
    walls = wall_fixtures(args.walls, 1)
    trace_walls = wall_fixtures(args.trace_walls, 20001)
    fx = {
        "meta": {"config_sha256_12": cfg_hash, "generator": "simulator/export_fixtures.py"},
        "scoring_tests": sf,
        "scoring_random": random_scoring(3000, 424242),
        "shanten": shanten_fixtures(500, 31337),
        "payouts": payout_fixtures(),
        "walls": walls,
        "trace_walls": [{"seed": w["seed"], "tiles": w["tiles"]} for w in trace_walls],
        "engine_traces": engine_traces(walls) + engine_traces(
            [{"seed": w["seed"], "tiles": w["tiles"]} for w in trace_walls]),
    }
    write(args.out, "rules", rules, "HKMJ_RULES")
    write(args.out, "parity-fixtures", fx, "HKMJ_FIXTURES")
    print("scoring tests %d (%d calls), random scoring %d, shanten %d, payouts %d, "
          "walls %d, engine traces %d, config %s" % (
              sf["tests"], len(sf["calls"]), len(fx["scoring_random"]), len(fx["shanten"]),
              len(fx["payouts"]), len(walls), len(fx["engine_traces"]), cfg_hash))


def write(out, stem, obj, globname):
    text = json.dumps(obj, separators=(",", ":"))
    if stem == "rules":
        with open(os.path.join(out, stem + ".json"), "w") as f:
            f.write(json.dumps(obj, indent=1))
    with open(os.path.join(out, stem + ".js"), "w") as f:
        f.write("// Generated by simulator/export_fixtures.py. Do not edit.\n")
        f.write("(function (g) { var d = %s;\n"
                "  if (typeof module !== 'undefined' && module.exports) module.exports = d;\n"
                "  else g.%s = d; })(typeof globalThis !== 'undefined' ? globalThis : this);\n"
                % (text, globname))


if __name__ == "__main__":
    main()
