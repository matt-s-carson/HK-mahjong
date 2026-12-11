"""Game library: full games played by four EV bots, saved move by move so that
later payout or scoring changes can be re-scored without new simulation
(rescore.py, added 2026-12-11).

One library per rule set (RULE_SETS): standard (min fan 3), minfan1, minfan2,
kong3 (+1 fan per kong). Each game is a full game like game_sim.py: four wind
rounds, the deal passing as config `deal_rotation` says (every_hand: 16
hands). Every set uses the same game seeds, so the sets are paired.

What is saved, per hand (one JSON object; games are JSON lines, gzipped in
chunks of CHUNK games):
  seed, pw (prevailing wind 0-3), dl (physical player dealing), deal (each
  seat's 13 tiles and flowers after the deal), ev (every event, see EVENT
  CODES), out (win/wall), the win (winner, loser, self-draw, fan, items,
  shape, and the winning hand + context needed to score it again), net
  (points per seat), and dec (every logged discard decision of every seat:
  the coach-style estimates the EV/correction fits are built from).
Seats in a hand are table seats (0 = the dealer, East); physical player of
seat s = (dl + s) % 4.

EVENT CODES (space-separated tokens, <seat> one digit, <tile> 0-41):
  D<s>.<t>  draw from the front of the wall    B<s>.<t>  replacement draw from the back
  F<s>.<t>  flower set aside                   X<s>.<t>  discard
  P<s>.<t>  pung claim of the last discard     K<s>.<t>  exposed kong claim
  C<s>.<lo> chow claim (lowest tile of the run)
  Q<s>.<t>.<opts>  passed on a claim offered (opts: p pung, k kong, c chow)
  J<s>.<t>  concealed kong                     A<s>.<t>  added kong (pung -> kong)
  N<s>.<t>  declined a legal win               W<s>.<t>  win (t = win tile, -1 for none)

VALIDITY (also written into each library's meta.json): the bots' play depends
on the minimum fan, the win and claim rules, the house rules switched on, the
fitted tables and the bot settings. A library is valid only for changes that
leave all of those alone: payouts (points table, gun scheme, self-draw pay,
payout cap). Fan values can be re-scored too, but only approximately (a win
that would now fall below the minimum, or a hand that would now be legal
sooner, would have been played differently). rescore.py refuses play-
changing settings and warns on fan-value changes.

usage:
  python library.py generate --set all --games 10000 --workers 7
  python library.py generate --set standard --games 4 --workers 1 --out-root results/library_smoke
  python library.py check --dir library/standard          # replay every hand's events
  python library.py info --dir library/standard
"""
import argparse
import glob
import gzip
import hashlib
import json
import os
import random
import shutil
import sys
import time
from multiprocessing import Pool

import yaml_lite
from bots.ev_bot import EVBot
from estimator import Estimator, rules_key
from game import Game
from game_sim import MAX_HANDS, deal_passes
from payouts import settle_result
from tiles import Wall, build_wall, is_flower, N_KINDS

ROOT = os.path.dirname(os.path.abspath(__file__))
FORMAT = 1
CHUNK = 25                       # games per chunk file
DEFAULT_SEED_START = 20000001    # clear of calibration (5xxxxxx), held-out (7xxxxxx), chase (8xxxxxx)
RULE_SETS = {
    "standard": "config.yaml",
    "minfan1": "results/minfan1q/config.yaml",
    "minfan2": "results/minfan2q/config.yaml",
    "kong3": "results/kong3h/config.yaml",
}
CODE_SOURCES = ["tiles.py", "hand.py", "scoring.py", "game.py", "estimator.py", "safety.py",
                "payouts.py", "value_model.py", "bots/adaptive_bot.py", "bots/ev_bot.py",
                "game_sim.py", "library.py"]
OPT_CODE = {"pung": "p", "kong": "k"}

VALIDITY_NOTE = (
    "Games were played by EV bots under this config's minimum fan, win and claim rules, "
    "house rules, fitted tables and bot settings. Re-scoring is valid for payout changes "
    "(points_at_fan_limit_10, payout_scheme, self_draw_pay, payout_fan_cap). Fan-value "
    "changes are approximate: wins are re-scored, but hands were not replayed, so wins that "
    "would now be illegal or become legal sooner are not handled exactly. Do not use this "
    "library for changes to the minimum fan, win rules, claims, house rules switched on/off, "
    "or bot strategy/tables: those change how the hands are played; simulate again.")


def _abs(p):
    return p if os.path.isabs(p) else os.path.join(ROOT, p)


def _sha(path):
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:12]


def code_version():
    h = hashlib.sha256()
    for f in CODE_SOURCES:
        with open(os.path.join(ROOT, f), "rb") as fh:
            h.update(fh.read())
    return h.hexdigest()[:12]


# --------------------------------------------------------------- recording
class _RecWall(Wall):
    """Wall that remembers whether its last draw came from the front or back."""
    __slots__ = ("src",)

    def __init__(self, tiles, reserve):
        super().__init__(tiles, reserve)
        self.src = "D"

    def draw(self):
        self.src = "D"
        return super().draw()

    def draw_back(self):
        self.src = "B"
        return super().draw_back()


class _RecBot:
    """Passes every decision through to the real bot and logs it."""

    def __init__(self, bot, game_ref, seat):
        self.bot = bot
        self.g = game_ref
        self.seat = seat

    def __getattr__(self, name):
        return getattr(self.bot, name)

    def decide_discard(self, state, seat):
        return self.bot.decide_discard(state, seat)      # the engine logs the discard

    def decide_call(self, state, seat, discard, options):
        ch = self.bot.decide_call(state, seat, discard, options)
        ev = self.g[0].events
        if not ch:
            codes = "".join(OPT_CODE.get(o, "c") if isinstance(o, str) else "c" for o in options)
            ev.append("Q%d.%d.%s" % (seat, discard, "".join(sorted(set(codes)))))
        elif ch == "pung":
            ev.append("P%d.%d" % (seat, discard))
        elif ch == "kong":
            ev.append("K%d.%d" % (seat, discard))
        else:
            ev.append("C%d.%d" % (seat, ch[1]))
        return ch

    def decide_kong(self, state, seat, options):
        ch = self.bot.decide_kong(state, seat, options)
        if ch:
            self.g[0].events.append("%s%d.%d" % ("J" if ch[0] == "concealed" else "A", seat, ch[1]))
        return ch

    def decide_win(self, state, seat, score):
        ok = self.bot.decide_win(state, seat, score)
        if not ok:
            self.g[0].events.append("N%d.%d" % (seat, self.g[0].pending_tile))
        return ok


class RecGame(Game):
    """Game that records every event and the context of the winning score."""

    def __init__(self, wall_tiles, bots, cfg, prevailing_wind=0):
        ref = [None]
        super().__init__(wall_tiles, [_RecBot(b, ref, s) for s, b in enumerate(bots)], cfg,
                         prevailing_wind=prevailing_wind)
        ref[0] = self
        self.wall = _RecWall(list(wall_tiles), cfg["wall"]["dead_wall_reserve"])
        self.events = []
        self.dealt = None
        self.last_ctx = {}
        self.pending_tile = -1

    def deal(self):
        r = super().deal()
        self.dealt = [[[k for k in range(N_KINDS) for _ in range(p.counts[k])], list(p.flowers)]
                      for p in self.players]
        return r

    def _ctx(self, p, tile, self_draw, *a, **kw):
        ctx = super()._ctx(p, tile, self_draw, *a, **kw)
        self.last_ctx[p.seat] = ctx
        self.pending_tile = tile
        return ctx

    def _take_flowers(self, p, tile):
        self.events.append("%s%d.%d" % (self.wall.src, p.seat, tile))
        while is_flower(tile):
            self.events.append("F%d.%d" % (p.seat, tile))
            p.flowers.append(tile)
            if len(p.flowers) >= 7:
                from scoring import flower_win
                return tile, self._win(p.seat, None, flower_win(len(p.flowers), self.cfg),
                                       True, tile)
            if self.wall.remaining() == 0:
                return None, self._wall_game()
            tile = self.wall.draw_back()
            self.events.append("B%d.%d" % (p.seat, tile))
        return tile, None

    def _discard(self, p):
        d = super()._discard(p)
        self.events.append("X%d.%d" % (p.seat, d))
        return d

    def _win(self, winner, loser, s, self_draw, tile):
        self.events.append("W%d.%d" % (winner, -1 if tile is None else tile))
        return super()._win(winner, loser, s, self_draw, tile)


def _ctx_dict(ctx):
    return {"tile": ctx.win_tile, "sd": int(ctx.self_draw), "seat": ctx.seat,
            "pw": ctx.prevailing, "fl": list(ctx.flowers), "last": int(ctx.last_tile),
            "kc": ctx.kong_chain, "rob": int(ctx.robbing_kong), "hv": int(ctx.heavenly),
            "ea": int(ctx.earthly), "hu": int(ctx.human)}


def ctx_from_dict(d):
    from scoring import Ctx
    return Ctx(d["tile"], self_draw=bool(d["sd"]), seat=d["seat"], prevailing=d["pw"],
               flowers=d["fl"], last_tile=bool(d["last"]), kong_chain=d["kc"],
               robbing_kong=bool(d["rob"]), heavenly=bool(d["hv"]), earthly=bool(d["ea"]),
               human=bool(d["hu"]))


def hand_record(g, r, bots, seed, prevailing, dealer, cfg):
    net = settle_result(r, cfg)
    rec = {"seed": seed, "pw": prevailing, "dl": dealer, "deal": g.dealt,
           "ev": " ".join(g.events), "out": r.outcome, "net": net, "turns": r.turns,
           "wall_left": g.wall.remaining()}
    if r.outcome == "win":
        w = g.players[r.winner]
        flower = r.score.shape.startswith("flower")
        counts = list(w.counts)
        if not flower and not r.self_draw:
            counts[r.win_tile] += 1                # discard / robbed tile joins the hand
        rec.update({"w": r.winner, "l": r.loser, "sd": int(bool(r.self_draw)),
                    "fan": r.score.fan, "items": r.score.items, "shape": r.score.shape,
                    "lim": int(bool(r.score.is_limit)),
                    "hand": {"c": [k for k in range(N_KINDS) for _ in range(counts[k])],
                             "m": [list(m) for m in w.melds], "fl": list(w.flowers),
                             "ctx": None if flower else _ctx_dict(g.last_ctx[r.winner])}})
    dec = []
    for s, b in enumerate(bots):
        # same pairing as table_sim.run_round: adaptive calib row + EV vlog row per discard
        for (fam, _d4, raw, pc, stage, prog), (_f, gf, vd, v, po) in zip(b.calib, b.vlog):
            dec.append([s, fam, vd, round(raw, 5), round(pc, 5), stage, gf, round(v, 2),
                        round(po, 4), prog[0] if prog else None])
    rec["dec"] = dec
    return rec


DEC_FIELDS = ["seat", "family", "distance", "raw", "calibrated", "stage", "g", "v_pred",
              "p_opp", "progress"]


# ------------------------------------------------------------------ games
def play_game(game_no, seed_start, cfg, est, vm):
    scores = [0, 0, 0, 0]
    dealer = prevailing = passes = h = 0
    hands = []
    while prevailing < 4 and h < MAX_HANDS:
        seed = seed_start + game_no * MAX_HANDS + h
        bots = [EVBot(random.Random("%d-%d-lib-%d" % (game_no, h, (dealer + s) % 4)), cfg, est, vm,
                      log_calibration=True) for s in range(4)]
        g = RecGame(build_wall(seed), bots, cfg, prevailing_wind=prevailing)
        r = g.play()
        rec = hand_record(g, r, bots, seed, prevailing, dealer, cfg)
        for s in range(4):
            scores[(dealer + s) % 4] += rec["net"][s]
        hands.append(rec)
        if deal_passes(r, cfg):
            dealer = (dealer + 1) % 4
            passes += 1
            if passes == 4:
                passes = 0
                prevailing += 1
        h += 1
    if sum(scores) != 0:
        raise AssertionError("game %d not zero-sum" % game_no)
    return {"game": game_no, "scores": scores, "hands": hands}


def _worker(args):
    games, seed_start, cfg_path, path = args
    cfg = yaml_lite.load(cfg_path)
    cfg["adaptive"]["safety"]["enabled"] = False
    est = Estimator(cfg, calibration=_abs(cfg["ev"]["calibration_P"]), policy="EV-A")
    from value_model import ValueModel
    vm = ValueModel(cfg, _abs(cfg["ev"]["calibration_V"]))
    tmp = path + ".tmp"
    t0 = time.time()
    with gzip.open(tmp, "wt", encoding="utf-8") as fh:
        for gno in games:
            fh.write(json.dumps(play_game(gno, seed_start, cfg, est, vm), separators=(",", ":")))
            fh.write("\n")
    os.replace(tmp, path)
    return path, len(games), time.time() - t0


def chunk_path(out_dir, first):
    return os.path.join(out_dir, "chunk_%06d.jsonl.gz" % first)


def build_meta(set_name, cfg_path, cfg, games, seed_start):
    play = {"rules_key": rules_key(cfg, "EV-A"), "min_fan": cfg["table"]["min_fan"],
            "calibration_P": cfg["ev"]["calibration_P"], "calibration_V": cfg["ev"]["calibration_V"],
            "calibration_P_sha": _sha(_abs(cfg["ev"]["calibration_P"])),
            "calibration_V_sha": _sha(_abs(cfg["ev"]["calibration_V"])),
            "deal_rotation": cfg.get("deal_rotation", "dealer_keeps")}
    return {"format": FORMAT, "rule_set": set_name, "config_source": os.path.relpath(_abs(cfg_path), ROOT),
            "config_sha": _sha(_abs(cfg_path)), "code_version": code_version(),
            "games": games, "chunk": CHUNK, "seed_start": seed_start, "max_hands": MAX_HANDS,
            "seed_rule": "hand seed = seed_start + game * max_hands + hand",
            "bots": "4 x EVBot (safety off), log_calibration on", "play": play,
            "validity": VALIDITY_NOTE, "decision_fields": DEC_FIELDS,
            "python": sys.version.split()[0]}


def generate(set_name, games, workers, out_root, seed_start=DEFAULT_SEED_START, cfg_path=None):
    cfg_path = _abs(cfg_path or RULE_SETS[set_name])
    cfg = yaml_lite.load(cfg_path)
    out_dir = os.path.join(_abs(out_root), set_name)
    os.makedirs(out_dir, exist_ok=True)
    meta_path = os.path.join(out_dir, "meta.json")
    meta = build_meta(set_name, cfg_path, cfg, games, seed_start)
    if os.path.exists(meta_path):
        old = json.load(open(meta_path))
        for k in ("seed_start", "config_sha", "code_version", "chunk", "format"):
            if old.get(k) != meta.get(k):
                raise SystemExit("%s: existing library has %s=%r, now %r. Use a new --out-root "
                                 "or delete the folder." % (out_dir, k, old.get(k), meta.get(k)))
        meta["games"] = max(games, old.get("games", 0))
    shutil.copyfile(cfg_path, os.path.join(out_dir, "config.yaml"))
    with open(meta_path, "w") as fh:
        json.dump(meta, fh, indent=2)
    for t in glob.glob(os.path.join(out_dir, "*.tmp")):
        os.remove(t)                                  # cut off mid-chunk last time
    jobs = []
    for first in range(0, games, CHUNK):
        p = chunk_path(out_dir, first)
        if not os.path.exists(p):
            jobs.append((list(range(first, min(first + CHUNK, games))), seed_start, cfg_path, p))
    print("%s: %d chunks to play (%d already saved)" %
          (set_name, len(jobs), (games + CHUNK - 1) // CHUNK - len(jobs)), file=sys.stderr, flush=True)
    t0 = time.time()
    done = 0
    if workers > 1 and len(jobs) > 1:
        with Pool(workers) as pool:
            for _p, n, _s in pool.imap_unordered(_worker, jobs):
                done += n
                el = time.time() - t0
                left = sum(len(j[0]) for j in jobs) - done
                print("  %s %d games, %.0fs, ~%.0f min left" % (set_name, done, el, el / done * left / 60),
                      file=sys.stderr, flush=True)
    else:
        for j in jobs:
            _p, n, _s = _worker(j)
            done += n
    return out_dir, done, time.time() - t0


# ---------------------------------------------------------------- reading
def iter_games(lib_dir):
    for p in sorted(glob.glob(os.path.join(lib_dir, "chunk_*.jsonl.gz"))):
        with gzip.open(p, "rt", encoding="utf-8") as fh:
            for line in fh:
                yield json.loads(line)


def iter_hands(lib_dir):
    for g in iter_games(lib_dir):
        for h in g["hands"]:
            yield g["game"], h


def parse_events(ev):
    out = []
    for tok in ev.split():
        parts = tok[1:].split(".")
        out.append((tok[0], int(parts[0]), int(parts[1]), parts[2] if len(parts) > 2 else ""))
    return out


def replay_check(h):
    """Rebuild every seat's hand from the deal and the events; check the tile
    totals and, for a win, that the winner's recorded hand matches. Returns a
    list of problems (empty = fine)."""
    counts = [[0] * N_KINDS for _ in range(4)]
    flowers = [list(f) for _, f in h["deal"]]
    melds = [[] for _ in range(4)]
    for s, (tiles, _) in enumerate(h["deal"]):
        for t in tiles:
            counts[s][t] += 1
    last_disc = None
    probs = []
    for op, s, t, _x in parse_events(h["ev"]):
        if op in "DB":
            if not is_flower(t):
                counts[s][t] += 1
        elif op == "F":
            flowers[s].append(t)
        elif op == "X":
            counts[s][t] -= 1
            last_disc = t
        elif op == "P":
            counts[s][t] -= 2
            melds[s].append(["pung", t, False])
        elif op == "K":
            counts[s][t] -= 3
            melds[s].append(["kong", t, False])
        elif op == "C":
            for x in range(t, t + 3):
                if x != last_disc:
                    counts[s][x] -= 1
            melds[s].append(["chow", t, False])
        elif op == "J":
            counts[s][t] -= 4
            melds[s].append(["kong", t, True])
        elif op == "A":
            counts[s][t] -= 1
            for m in melds[s]:
                if m == ["pung", t, False]:
                    m[0] = "kong"
                    break
        elif op == "W":
            if h["out"] != "win" or s != h["w"]:
                probs.append("win event for seat %d does not match the result" % s)
            if not h.get("sd") and t >= 0 and h.get("hand", {}).get("ctx") is not None:
                counts[s][t] += 1
                if h["hand"]["ctx"]["rob"]:
                    # robbed: the added kong never happened (its A event already took
                    # the tile from the declarer's hand), so the meld stays a pung
                    for m in melds[h["l"]]:
                        if m == ["kong", t, False]:
                            m[0] = "pung"
                            break
    for s in range(4):
        if min(counts[s]) < 0:
            probs.append("seat %d went below zero" % s)
    if h["out"] == "win" and h["hand"]["ctx"] is not None:
        w = h["w"]
        want = [0] * N_KINDS
        for t in h["hand"]["c"]:
            want[t] += 1
        if counts[w] != want:
            probs.append("winner's concealed tiles differ from the replay")
        if melds[w] != h["hand"]["m"]:
            probs.append("winner's melds differ from the replay")
        if sorted(flowers[w]) != sorted(h["hand"]["fl"]):
            probs.append("winner's flowers differ from the replay")
    return probs


def check(lib_dir, rescore=True):
    """Replay every hand; also re-score every win with the library's own config
    (must give the saved fan). Returns (hands, problems)."""
    from scoring import score
    cfg = yaml_lite.load(os.path.join(lib_dir, "config.yaml"))
    n = 0
    probs = []
    for gno, h in iter_hands(lib_dir):
        n += 1
        for p in replay_check(h):
            probs.append("game %d seed %d: %s" % (gno, h["seed"], p))
        if rescore and h["out"] == "win" and h["hand"]["ctx"] is not None:
            c = [0] * N_KINDS
            for t in h["hand"]["c"]:
                c[t] += 1
            s = score(c, [tuple(m) for m in h["hand"]["m"]], ctx_from_dict(h["hand"]["ctx"]), cfg)
            if s is None or s.fan != h["fan"]:
                probs.append("game %d seed %d: re-scored fan %s, saved %d" %
                             (gno, h["seed"], None if s is None else s.fan, h["fan"]))
    return n, probs


def info(lib_dir):
    meta = json.load(open(os.path.join(lib_dir, "meta.json")))
    files = glob.glob(os.path.join(lib_dir, "chunk_*.jsonl.gz"))
    size = sum(os.path.getsize(f) for f in files)
    games = sum(1 for _ in iter_games(lib_dir)) if files else 0
    return {"rule_set": meta["rule_set"], "games_saved": games, "games_planned": meta["games"],
            "chunks": len(files), "megabytes": round(size / 1e6, 2),
            "code_version_now": code_version(), "code_version_saved": meta["code_version"]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["generate", "check", "info"])
    ap.add_argument("--set", default="all", help="standard, minfan1, minfan2, kong3, or all")
    ap.add_argument("--games", type=int, default=10000)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--seed-start", type=int, default=DEFAULT_SEED_START)
    ap.add_argument("--out-root", default="library")
    ap.add_argument("--dir", help="check/info: one library folder")
    a = ap.parse_args()
    if a.mode == "generate":
        sets = list(RULE_SETS) if a.set == "all" else a.set.split(",")
        for s in sets:
            out_dir, n, sec = generate(s, a.games, a.workers, a.out_root, a.seed_start)
            print(json.dumps({"set": s, "dir": out_dir, "games_played": n, "seconds": round(sec, 1)}))
    elif a.mode == "check":
        n, probs = check(_abs(a.dir))
        print(json.dumps({"hands": n, "problems": len(probs), "first": probs[:10]}, indent=2))
        sys.exit(1 if probs else 0)
    else:
        print(json.dumps(info(_abs(a.dir)), indent=2))


if __name__ == "__main__":
    main()
