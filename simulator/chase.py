"""Limit-hand chase study (2026-12-09): is going for a rare limit hand ever
worth more points than normal EV play, and from how close a start?

Method (paired simulation)
  For each target hand we build deals where South (seat 1) starts with m
  tiles from that hand's pool and 13 - m ordinary random tiles from outside
  it. The rest of the wall stays a normal shuffle. Each deal is played twice
  with the same wall and the same three EV bots as opponents (same random
  seeds): once with a ChaserBot in South, once with the normal EV bot. The
  difference in South's points is what chasing gained or lost on that deal.
  It already contains every way chasing can cost points: slower wins, other
  players winning first, and dealing in.

  "natural" deals are plain shuffles (the average starting hand); on those
  one EV run is compared with a chaser run for every target.

ChaserBot commits to one target for the whole hand:
  discard: the tile that leaves the hand fewest steps from the target; ties
           go to more live tiles that would take a step (ukeire), then to
           tiles the EV bots' safety reads mark as less dangerous.
  claims:  pung/chow/kong only when the target allows the meld and it takes
           the hand a step closer.
  kongs:   declared when the target allows them and they cost no step.
  win:     takes any legal win (a full flush on the way to nine gates is
           still points).

usage (from simulator/):
  python chase.py run --plan quick --workers 7 --out-dir results/chase/run1
  python chase.py report --in-dir results/chase/run1
"""
import argparse
import csv
import json
import os
import random
import sys
import time
from collections import Counter
from multiprocessing import Pool

import yaml_lite
from bots.ev_bot import EVBot
from estimator import Estimator
from game import Game
from hand import (INF, MODE_PUNGS, ORPHANS_PLAN, JADE_PLANS, MIXED_TERMINALS_PLAN,
                  Plan, _ORPHANS, _suit_mask)
from payouts import settle_result
from safety import threats
from tiles import build_wall, is_terminal, N_KINDS
from value_model import ValueModel

ROOT = os.path.dirname(os.path.abspath(__file__))
SEAT = 1                         # South: not the dealer, no double-wind quirks
DEFAULT_CFG = os.path.join(ROOT, "results", "kong3p", "config.yaml")   # all house rules on


def _abs(path):
    return path if os.path.isabs(path) else os.path.join(ROOT, path)


# --------------------------------------------------------------------------
# Target plans the normal menu lacks
# --------------------------------------------------------------------------

class NineGatesPlan(Plan):
    """1112345678999 in one suit, concealed, plus any tile of that suit.
    Steps away = 13 - pattern tiles held - (1 if a spare suit tile is held)."""
    __slots__ = ("suit",)
    PAT = (3, 1, 1, 1, 1, 1, 1, 1, 3)

    def __init__(self, suit):
        super().__init__("nine_gates_%d" % suit, 10, concealed=True, family="nine_gates")
        self.suit = suit

    def shanten(self, c, melds):
        if melds:
            return INF
        o = self.suit * 9
        matched = extra = 0
        for i, need in enumerate(self.PAT):
            x = c[o + i]
            matched += x if x < need else need
            if x > need:
                extra = 1
        return 13 - matched - extra


class KindsPlan(Plan):
    """Plan limited to a set of tile kinds, with the same 'every concealed
    tile must be usable' bound shanten_std applies to masked plans (kinds
    alone zero out the other tiles, which hides how many must be swapped)."""
    __slots__ = ()

    def shanten(self, c, melds):
        sh = super().shanten(c, melds)
        if sh >= INF:
            return sh
        valid = sum(c[k] for k in self.kinds)
        need = 13 - 3 * len(melds) - valid
        return need if need > sh else sh


TERMINALS = frozenset(k for k in range(27) if is_terminal(k))
HONOURS = frozenset(range(27, 34))
WINDS = (27, 28, 29, 30)
DRAGONS = (31, 32, 33)
NG_SUIT = 1                      # dots (the suit makes no difference)
JADE = JADE_PLANS[0]             # bamboo + green dragon

# name: (plan, pool kinds, how the start is built, limit/score items that count as "hit")
TARGETS = {
    "thirteen_orphans": (ORPHANS_PLAN, tuple(_ORPHANS), "distinct", ("thirteen_orphans",)),
    "nine_gates": (NineGatesPlan(NG_SUIT), tuple(range(NG_SUIT * 9, NG_SUIT * 9 + 9)),
                   "pattern", ("nine_gates",)),
    "all_honours": (KindsPlan("all_honours", 10, mask=(False, False, False, True),
                              kinds=HONOURS, family="all_honours"),
                    tuple(sorted(HONOURS)), "pool", ("all_honours",)),
    "pure_terminals": (KindsPlan("pure_terminals", 10, mask=(True, True, True, False),
                                 mode=MODE_PUNGS, kinds=TERMINALS, family="pure_terminals"),
                       tuple(sorted(TERMINALS)), "pool", ("pure_terminals",)),
    "great_four_winds": (Plan("great_four_winds", 13, forced=WINDS, family="great_four_winds"),
                         WINDS, "pool", ("great_four_winds",)),
    "great_three_dragons": (Plan("great_three_dragons", 8, forced=DRAGONS,
                                 family="great_three_dragons"),
                            DRAGONS, "pool", ("great_three_dragons",)),
    "jade_dragon": (JADE, tuple(range(18, 27)) + (32,), "pool", ("jade_dragon",)),
    # High hands under the limit (added 2026-12-09 for the distance/value curve).
    # Payout grows with fan below 10: 3 fan 8 base ... 7 fan 48, 8 fan 64.
    "all_concealed_pungs": (Plan("all_concealed_pungs", 8, mode=MODE_PUNGS, concealed=True,
                                 family="all_concealed_pungs"),
                            tuple(range(34)), "groups", ("all_concealed_pungs",)),
    "full_flush": (Plan("full_flush_%d" % NG_SUIT, 7, _suit_mask(NG_SUIT, False)),
                   tuple(range(NG_SUIT * 9, NG_SUIT * 9 + 9)), "pool", ("full_flush",)),
    "mixed_terminals": (MIXED_TERMINALS_PLAN, tuple(sorted(TERMINALS | HONOURS)), "ideal",
                        ("mixed_terminals",)),
    "half_flush": (Plan("half_flush_%d" % NG_SUIT, 3, _suit_mask(NG_SUIT, True)),
                   tuple(range(NG_SUIT * 9, NG_SUIT * 9 + 9)) + tuple(sorted(HONOURS)), "ideal",
                   ("half_flush", "full_flush")),
}

LIMIT_TARGETS = ("thirteen_orphans", "nine_gates", "all_honours", "pure_terminals",
                 "great_four_winds", "great_three_dragons", "jade_dragon")
SUB_TARGETS = ("all_concealed_pungs", "full_flush", "mixed_terminals", "half_flush")

# m values (tiles from the pool at the deal) run per target in a full study
M_RANGE = {
    "thirteen_orphans": range(6, 14),
    "nine_gates": range(6, 14),
    "all_honours": range(6, 14),
    "pure_terminals": range(6, 14),
    "great_four_winds": range(5, 13),
    "great_three_dragons": range(3, 10),
    "jade_dragon": range(6, 14),
    "all_concealed_pungs": range(5, 14),
    "full_flush": range(7, 14),
    "mixed_terminals": range(6, 14),
    "half_flush": range(6, 14),
}


# --------------------------------------------------------------------------
# Deal construction
# --------------------------------------------------------------------------

def make_hand(rng, target, m):
    """13 tile kinds for South: m from the target's pool, the rest from
    ordinary tiles outside it.
      distinct: m different pool kinds (orphans: m of the 13 different tiles)
      pattern:  m of the 13 nine-gates tiles 1112345678999
      pool:     m tiles drawn from all copies of the pool kinds
      groups:   m tiles in pungs of random kinds (last group a pair or single);
                the rest are singles of other kinds (all concealed pungs)"""
    plan, pool, how, _ = TARGETS[target]
    if how == "distinct":
        got = rng.sample(list(pool), m)
    elif how == "ideal":
        got = rng.sample(ideal_hand(rng, target), m)
    elif how == "groups":
        kinds = rng.sample(range(N_KINDS), N_KINDS)
        got, i = [], 0
        while len(got) < m:
            got += [kinds[i]] * min(3, m - len(got))
            i += 1
        rest = [k for k in kinds[i:] for _ in range(4)]
        return got + rng.sample(rest, 13 - m)
    elif how == "pattern":
        pat = [pool[i] for i, n in enumerate(NineGatesPlan.PAT) for _ in range(n)]
        got = rng.sample(pat, m)
    else:
        got = rng.sample([k for k in pool for _ in range(4)], m)
    ps = set(pool)
    rest = [k for k in range(N_KINDS) if k not in ps for _ in range(4)]
    return got + rng.sample(rest, 13 - m)


def ideal_hand(rng, target):
    """A random ready (13-tile) hand of the target: four sets and a pair
    from the sets the target allows, minus one random tile."""
    pool = TARGETS[target][1]
    sets = [[k] * 3 for k in pool]
    if target == "half_flush":
        o = NG_SUIT * 9
        sets += [[o + i, o + i + 1, o + i + 2] for i in range(7)] * 3   # chows as common as pungs
    while True:
        used = Counter()
        hand = []
        for st in rng.sample(sets, len(sets))[:12]:
            if len(hand) == 12:
                break
            if all(used[k] + st.count(k) <= 4 for k in set(st)):
                hand += st
                used.update(st)
        if len(hand) < 12:
            continue
        pairs = [k for k in pool if used[k] <= 2]
        k = rng.choice(pairs)
        hand += [k, k]
        hand.pop(rng.randrange(14))
        return hand


def seat_positions(seat, hand_size=13):
    """Wall indexes dealt to `seat` (one tile each round, East first)."""
    return [4 * i + seat for i in range(hand_size)]


def place_hand(wall, seat, hand, rng):
    """Return a copy of `wall` in which `seat` is dealt exactly `hand`.
    The tiles it displaces go back where the hand's tiles were taken from,
    in random order, so the wall stays a full 144-tile set."""
    w = list(wall)
    pos = seat_positions(seat, len(hand))
    ps = set(pos)
    displaced = [w[p] for p in pos]
    for p in pos:
        w[p] = None
    holes = []
    for k in hand:
        if k in displaced:
            displaced.remove(k)
            continue
        j = next(j for j in range(len(w)) if j not in ps and w[j] == k)
        w[j] = None
        holes.append(j)
    rng.shuffle(displaced)
    for j, t in zip(holes, displaced):
        w[j] = t
    for p, k in zip(pos, hand):
        w[p] = k
    return w


# --------------------------------------------------------------------------
# The chaser
# --------------------------------------------------------------------------

class ChaserBot:
    tier = 0

    def __init__(self, rng, cfg, plan):
        self.rng = rng
        self.cfg = cfg
        self.plan = plan
        # attributes other code may read off a bot
        self.target = plan.name
        self.target_family = plan.family
        self.target_at_deal = plan.family
        self.switches = self.safety_triggers = self.sacrifices = 0
        self.sac_averted = self.sac_broke_tenpai = 0
        self.last_estimate = None

    def _ukeire(self, c, melds, d, unseen):
        n = 0
        for x in range(N_KINDS):
            if unseen[x] > 0:
                c[x] += 1
                if self.plan.shanten(c, melds) < d:
                    n += unseen[x]
                c[x] -= 1
        return n

    def _best_discard_dist(self, c, melds):
        best = INF
        for t in range(N_KINDS):
            if c[t]:
                c[t] -= 1
                d = self.plan.shanten(c, melds)
                c[t] += 1
                if d < best:
                    best = d
        return best

    def decide_discard(self, state, seat):
        p = state.players[seat]
        c, melds = p.counts, p.melds
        unseen = state.unseen(seat)
        danger = {}
        for rd in threats(state, seat, self.cfg):
            for t in rd.danger:
                danger[t] = danger.get(t, 0) + 1
        rows = []
        for t in range(N_KINDS):
            if c[t]:
                c[t] -= 1
                d = self.plan.shanten(c, melds)
                uk = self._ukeire(c, melds, d, unseen) if d < INF else 0
                c[t] += 1
                rows.append(((d, -uk, danger.get(t, 0)), t))
        top = min(r[0] for r in rows)
        best = [t for k, t in rows if k == top]
        return best[0] if len(best) == 1 else self.rng.choice(best)

    def decide_call(self, state, seat, discard, options):
        if self.plan.concealed:
            return None
        p = state.players[seat]
        c, melds = p.counts, p.melds
        cur = self.plan.shanten(c, melds)
        best, choice = cur, None
        for opt in options:
            if opt == "kong":
                take, newm = [discard] * 3, melds + [("kong", discard, False)]
            elif opt == "pung":
                take, newm = [discard] * 2, melds + [("pung", discard, False)]
            else:
                low = opt[1]
                take = [x for x in range(low, low + 3) if x != discard]
                newm = melds + [("chow", low, False)]
            for x in take:
                c[x] -= 1
            # a kong gets a replacement draw; a pung/chow must discard next
            d = self.plan.shanten(c, newm) if opt == "kong" else self._best_discard_dist(c, newm)
            for x in take:
                c[x] += 1
            if d < best:
                best, choice = d, opt
        return choice

    def decide_kong(self, state, seat, options):
        if self.plan.concealed:
            return None
        p = state.players[seat]
        c, melds = p.counts, p.melds
        cur = self._best_discard_dist(c, melds)
        for (kind, t) in options:
            if kind == "concealed":
                c[t] -= 4
                newm = melds + [("kong", t, True)]
            else:
                c[t] -= 1
                newm = [("kong", t, False) if m == ("pung", t, False) else m for m in melds]
            d = self.plan.shanten(c, newm)
            c[t] += 4 if kind == "concealed" else 1
            if d <= cur:
                return (kind, t)
        return None

    def decide_win(self, state, seat, score):
        return True


# --------------------------------------------------------------------------
# Playing one deal
# --------------------------------------------------------------------------

def _outcome(r, seat, hits=()):
    if r.outcome != "win":
        return "wall"
    if r.winner == seat:
        if any(h in r.score.items for h in hits):
            return "win_target"
        return "win_limit" if r.score.is_limit else "win_other"
    if r.loser == seat:
        return "dealt_in"
    return "other_won"


def _items(r, seat):
    if r.outcome != "win" or r.winner != seat:
        return ""
    return ";".join("%s=%d" % kv for kv in sorted(r.score.items.items()))


def _play(wall, cfg, est, vm, seed, chaser_plan=None):
    bots = [EVBot(random.Random("%d-ev-%d" % (seed, s)), cfg, est, vm) for s in range(4)]
    if chaser_plan is not None:
        bots[SEAT] = ChaserBot(random.Random("%d-chase" % seed), cfg, chaser_plan)
    g = Game(list(wall), bots, cfg, prevailing_wind=0)
    r = g.play()
    return r, settle_result(r, cfg)[SEAT]


def start_hand(wall, cfg):
    """South's 13 tiles after the deal (flowers replaced)."""
    g = Game(list(wall), [None] * 4, cfg)
    g.deal()
    p = g.players[SEAT]
    return list(p.counts), len(p.flowers)


SUIT_VARIANTS = {
    # On a plain deal a player picks the suit that suits the hand best.
    "nine_gates": lambda: [(NineGatesPlan(x), ("nine_gates",)) for x in range(3)],
    "full_flush": lambda: [(Plan("full_flush_%d" % x, 7, _suit_mask(x, False)), ("full_flush",))
                           for x in range(3)],
    "half_flush": lambda: [(Plan("half_flush_%d" % x, 3, _suit_mask(x, True)),
                            ("half_flush", "full_flush")) for x in range(3)],
    "jade_dragon": lambda: [(pl, (pl.name[5:] + "_dragon",)) for pl in JADE_PLANS],
}


def natural_plan(name, c0):
    """Plan and hit items for chasing `name` from a plain deal: for suit
    hands the suit closest at the deal (first suit on ties)."""
    plan, _, _, hits = TARGETS[name]
    if name in SUIT_VARIANTS:
        plan, hits = min(SUIT_VARIANTS[name](), key=lambda ph: ph[0].shanten(c0, []))
    return plan, hits


def play_deal(seed, target, m, cfg, est, vm, only=None):
    """One row per chaser target played on this deal. target 'natural' =
    plain shuffle, chased for every target."""
    wall = build_wall(seed)
    if target != "natural":
        rng = random.Random("%d-%s-%d-deal" % (seed, target, m))
        wall = place_hand(wall, SEAT, make_hand(rng, target, m), rng)
    c0, nflow = start_hand(wall, cfg)
    r_ev, net_ev = _play(wall, cfg, est, vm, seed)
    names = (list(only or TARGETS)) if target == "natural" else [target]
    rows = []
    for name in names:
        plan, hits = natural_plan(name, c0) if target == "natural" else TARGETS[name][::3]
        r, net = _play(wall, cfg, est, vm, seed, plan)
        rows.append({
            "deal": target, "target": name, "m": m, "seed": seed,
            "start_dist": plan.shanten(c0, []), "flowers": nflow,
            "chase_net": net, "ev_net": net_ev, "diff": net - net_ev,
            "chase_out": _outcome(r, SEAT, hits),
            "chase_fan": r.score.fan if r.outcome == "win" and r.winner == SEAT else "",
            "ev_out": _outcome(r_ev, SEAT, hits),
            "ev_fan": r_ev.score.fan if r_ev.outcome == "win" and r_ev.winner == SEAT else "",
            "chase_items": _items(r, SEAT), "ev_items": _items(r_ev, SEAT),
            "ev_hit": int(r_ev.outcome == "win" and r_ev.winner == SEAT
                          and any(h in r_ev.score.items for h in hits)),
        })
    return rows


FIELDS = ["deal", "target", "m", "seed", "start_dist", "flowers", "chase_net", "ev_net", "diff",
          "chase_out", "chase_fan", "ev_out", "ev_fan", "ev_hit", "chase_items", "ev_items"]


_W = {}


def _init(cfg_path, only=None):
    _W["only"] = only
    cfg = yaml_lite.load(cfg_path)
    ev = cfg["ev"]
    _W["cfg"] = cfg
    _W["est"] = Estimator(cfg, calibration=_abs(ev["calibration_P"]), policy="EV-A")
    _W["vm"] = ValueModel(cfg, _abs(ev["calibration_V"]))


def _job(args):
    seed, target, m = args
    return play_deal(seed, target, m, _W["cfg"], _W["est"], _W["vm"], _W.get("only"))


def jobs_for(plan_name, n, seed_start):
    """(seed, target, m) list. Seeds are shared across m and targets, so the
    background wall is the same and only South's hand differs."""
    out = []
    if plan_name in ("quick", "full"):
        for t, ms in M_RANGE.items():
            for m in ms:
                out += [(seed_start + i, t, m) for i in range(n)]
    if plan_name in ("natural", "full"):
        out += [(seed_start + i, "natural", 0) for i in range(n * 4)]
    return out


def _clean_resume(path, n_natural=None):
    """After an interrupted run (PC shut down mid-write), keep only jobs whose
    rows are all present and complete; rewrite the file without the rest.
    Returns the set of finished jobs."""
    with open(path, newline="") as fh:
        rows = list(csv.DictReader(fh))
    groups = {}
    for r in rows:
        if any(r.get(f) is None for f in FIELDS):
            continue                      # cut-off last line
        try:
            key = (int(r["seed"]), r["deal"], int(r["m"]))
            int(r["diff"])
        except (TypeError, ValueError):
            continue
        groups.setdefault(key, []).append(r)
    keep = {k: g for k, g in groups.items()
            if len(g) == ((n_natural or len(TARGETS)) if k[1] == "natural" else 1)}
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        for g in keep.values():
            w.writerows(g)
    return set(keep)


def parse_ms(text):
    """'a=10-12,b=13' -> {'a': range(10, 13), 'b': range(13, 14)}"""
    out = {}
    for part in text.split(","):
        t, r = part.split("=")
        lo, _, hi = r.partition("-")
        out[t.strip()] = range(int(lo), int(hi or lo) + 1)
    return out


def run(cfg_path, jobs, workers, out_dir, only=None):
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "deals.csv")
    done = set()
    if os.path.exists(path):              # resume: skip jobs already written
        done = _clean_resume(path, len(only) if only else None)
    todo = [j for j in jobs if j not in done]
    print("%d jobs, %d already done" % (len(jobs), len(jobs) - len(todo)), file=sys.stderr)
    new = not os.path.exists(path)
    t0 = time.time()
    with open(path, "a", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        if new:
            w.writeheader()
        with Pool(workers, initializer=_init, initargs=(cfg_path, only)) as pool:
            for i, rows in enumerate(pool.imap_unordered(_job, todo, chunksize=4), 1):
                w.writerows(rows)
                if i % 50 == 0 or i == len(todo):
                    fh.flush()
                    el = time.time() - t0
                    print("  %d/%d deals, %.0fs, ~%.0f min left" % (
                        i, len(todo), el, el / i * (len(todo) - i) / 60),
                        file=sys.stderr, flush=True)
    with open(os.path.join(out_dir, "meta.json"), "w") as fh:
        json.dump({"config": cfg_path, "seat": SEAT, "jobs": len(jobs),
                   "seconds_last_run": round(time.time() - t0, 1)}, fh, indent=2)


# --------------------------------------------------------------------------
# Report
# --------------------------------------------------------------------------

def summarise(rows):
    """Stats for a list of deal rows (one target)."""
    n = len(rows)
    d = [float(r["diff"]) for r in rows]
    mean = sum(d) / n
    var = sum((x - mean) ** 2 for x in d) / (n - 1) if n > 1 else 0.0
    se = (var / n) ** 0.5
    pct = lambda key, vals: 100.0 * sum(1 for r in rows if r[key] in vals) / n
    return {
        "n": n, "diff": mean, "se": se,
        "chase_net": sum(float(r["chase_net"]) for r in rows) / n,
        "ev_net": sum(float(r["ev_net"]) for r in rows) / n,
        "chase_hit": pct("chase_out", ("win_target",)),
        "chase_win": pct("chase_out", ("win_target", "win_limit", "win_other")),
        "chase_in": pct("chase_out", ("dealt_in",)),
        "ev_hit": 100.0 * sum(int(r["ev_hit"]) for r in rows) / n,
        "ev_win": pct("ev_out", ("win_target", "win_limit", "win_other")),
        "ev_in": pct("ev_out", ("dealt_in",)),
    }


def _bucket(d, cap=7):
    return min(int(d), cap)


def report(in_dir, min_n=30):
    with open(os.path.join(in_dir, "deals.csv"), newline="") as fh:
        rows = list(csv.DictReader(fh))
    built = [r for r in rows if r["deal"] != "natural"]
    natural = [r for r in rows if r["deal"] == "natural"]
    out = ["# Limit-hand chase study: %s" % os.path.basename(in_dir), "",
           "South (seat %d) chases the target for the whole hand; the same deal is "
           "replayed with the normal EV bot. diff = chaser points - EV bot points "
           "(per hand, +/- = 95%% range). Steps = tiles still to swap before the "
           "hand is ready (shanten), at the deal. 7 means 7 or more." % SEAT, ""]
    thresholds = {}
    for name in TARGETS:
        rs = [r for r in built if r["target"] == name]
        if not rs:
            continue
        out += ["## %s (built starts)" % name, "",
                "| steps | deals | diff | chaser pts | EV pts | chaser hits target | chaser wins | chaser deals in | EV hits target | EV wins | EV deals in |",
                "|---|---|---|---|---|---|---|---|---|---|---|"]
        best = None
        for b in sorted({_bucket(r["start_dist"]) for r in rs}):
            g = [r for r in rs if _bucket(r["start_dist"]) == b]
            if len(g) < min_n:
                continue
            x = summarise(g)
            out.append("| %d | %d | %+.1f +/- %.1f | %+.1f | %+.1f | %.1f%% | %.1f%% | %.1f%% | %.1f%% | %.1f%% | %.1f%% |" % (
                b, x["n"], x["diff"], 1.96 * x["se"], x["chase_net"], x["ev_net"],
                x["chase_hit"], x["chase_win"], x["chase_in"], x["ev_hit"], x["ev_win"], x["ev_in"]))
            if x["diff"] > 0 and (best is None or b > best[0]):
                best = (b, x["diff"], x["diff"] - 1.96 * x["se"] > 0)
        thresholds[name] = best
        out.append("")
    out += ["## Break-even (built starts)", "",
            "Farthest start, in steps, at which chasing averaged more points than normal play.", ""]
    for name, b in thresholds.items():
        if b is None:
            out.append("- %s: never ahead at any start tested" % name)
        else:
            out.append("- %s: up to %d steps (%+.1f a hand there; %s)" % (
                name, b[0], b[1], "clear" if b[2] else "within noise"))
    if natural:
        out += ["", "## Average starting hand (plain shuffles)", "",
                "| target | deals | diff | chaser pts | EV pts | chaser hits target | chaser deals in | EV deals in | typical steps |",
                "|---|---|---|---|---|---|---|---|---|"]
        for name in TARGETS:
            rs = [r for r in natural if r["target"] == name]
            if not rs:
                continue
            x = summarise(rs)
            med = sorted(int(r["start_dist"]) for r in rs)[len(rs) // 2]
            out.append("| %s | %d | %+.1f +/- %.1f | %+.1f | %+.1f | %.2f%% | %.1f%% | %.1f%% | %d |" % (
                name, x["n"], x["diff"], 1.96 * x["se"], x["chase_net"], x["ev_net"],
                x["chase_hit"], x["chase_in"], x["ev_in"], med))
    text = "\n".join(out) + "\n"
    with open(os.path.join(in_dir, "report.md"), "w", encoding="utf-8") as fh:
        fh.write(text)
    return text, thresholds


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "report"])
    ap.add_argument("--in-dir", default="")
    ap.add_argument("--plan", default="quick", choices=["quick", "natural", "full"])
    ap.add_argument("--n", type=int, default=50, help="deals per target and m")
    ap.add_argument("--seed-start", type=int, default=8000001)
    ap.add_argument("--workers", type=int, default=7)
    ap.add_argument("--config", default=DEFAULT_CFG)
    ap.add_argument("--out-dir", default=os.path.join(ROOT, "results", "chase", "run1"))
    ap.add_argument("--targets", default="", help="comma list to limit targets")
    ap.add_argument("--ms", default="", help="only these m per target, e.g. nine_gates=10-12,full_flush=13")
    a = ap.parse_args()
    if a.cmd == "report":
        print(report(_abs(a.in_dir or a.out_dir))[0])
        return
    jobs = jobs_for(a.plan, a.n, a.seed_start)
    if a.targets:
        keep = set(a.targets.split(",")) | {"natural"}
        jobs = [j for j in jobs if j[1] in keep]
    if a.ms:
        rng_m = parse_ms(a.ms)
        jobs = [j for j in jobs if j[1] in rng_m and j[2] in rng_m[j[1]]]
    only = [t for t in a.targets.split(",") if t] if a.targets and a.plan == "natural" else None
    run(_abs(a.config), jobs, a.workers, _abs(a.out_dir), only)


if __name__ == "__main__":
    main()
