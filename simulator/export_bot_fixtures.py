"""Export JSON parity fixtures for the JavaScript bots (app milestone 2).

Writes ../app/fixtures/bot-fixtures.js with:
  decisions  every decision the Python standard, EV and gambler bots made in
             real hands (seeded Python RNGs): the game state the bot saw, its
             target before deciding, its choice, and for discards the score of
             every candidate tile
  traces     whole hands where every tie is broken by taking the first option
             (no RNG), so the JS bots must reproduce the hand move for move
             and end in the same state, with the same targets and switches

Seeds 9,000,001 onward (decisions) and 9,100,001 onward (traces) are not used
by any study. Uses the same correction tables and policies as the runs:
standard -> results/calibration.json (WIN); EV and gambler ->
results/ev/calib_P_A.json and calib_V_A.json (EV-A).

usage: python export_bot_fixtures.py [--hands 30] [--traces 40]
"""
import argparse
import hashlib
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)

import yaml_lite                                    # noqa: E402
from bots.adaptive_bot import AdaptiveBot           # noqa: E402
from bots.ev_bot import EVBot                       # noqa: E402
from estimator import Estimator, TurnContext        # noqa: E402
from export_fixtures import result_json, melds_json  # noqa: E402
from game import Game                               # noqa: E402
from hand import INF                                # noqa: E402
from tiles import build_wall                        # noqa: E402
from value_model import ValueModel                  # noqa: E402

CFG = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
EST_WIN = Estimator(CFG)                            # results/calibration.json, policy WIN
EST_EV = Estimator(CFG, calibration=os.path.join(ROOT, CFG["ev"]["calibration_P"]), policy="EV-A")
VM = ValueModel(CFG, os.path.join(ROOT, CFG["ev"]["calibration_V"]))

MIXES = {
    "mixed_a": ["standard", "ev", "gambler", "ev"],
    "mixed_b": ["gambler", "standard", "ev", "standard"],
    "standard": ["standard"] * 4,
    "ev": ["ev"] * 4,
    "gambler": ["gambler"] * 4,
}


class FirstRng:
    """Breaks every tie by taking the first option (mirrored in the JS suite)."""

    def choice(self, seq):
        return seq[0]


def make_bot(kind, rng):
    if kind == "standard":
        return AdaptiveBot(rng, CFG, EST_WIN)
    return EVBot(rng, CFG, EST_EV, VM, alpha=1.5 if kind == "gambler" else 1.0)


def opt_json(o):
    return list(o) if isinstance(o, tuple) else o


def snapshot(g, seat):
    return {"seat": seat, "prevailing": g.prevailing, "remaining": g.wall.remaining(),
            "reserve": g.wall.reserve, "visible": list(g.visible),
            "players": [{"counts": list(p.counts), "melds": melds_json(p.melds),
                         "flowers": list(p.flowers), "discards": list(p.discards)}
                        for p in g.players]}


class Recorder:
    """Wraps a bot and logs each decision with the state the bot saw."""

    def __init__(self, bot, kind, log):
        self.bot, self.kind, self.log = bot, kind, log

    def _base(self, g, seat, typ):
        return {"type": typ, "bot": self.kind, "target": self.bot.target, "state": snapshot(g, seat)}

    def decide_discard(self, g, seat):
        rec = self._base(g, seat, "discard")
        p = g.players[seat]
        c, melds = p.counts, p.melds
        ctx = TurnContext(g, seat)
        plans = self.bot._plans(g, seat, c, melds)
        rows = []
        lo = self.bot._floor(c, melds, plans)          # one window for every discard
        for d in range(34):
            if c[d]:
                c[d] -= 1
                sc, prob, dist, fan, plan = self.bot._evaluate(c, melds, plans, ctx, lo)[:5]
                c[d] += 1
                rows.append([d, sc, prob, dist, fan, plan.name if plan else None])
        rec["rows"] = rows
        rec["choice"] = self.bot.decide_discard(g, seat)
        rec["target_after"] = self.bot.target
        self.log.append(rec)
        return rec["choice"]

    def decide_call(self, g, seat, discard, options):
        rec = self._base(g, seat, "call")
        rec["discard"] = discard
        rec["options"] = [opt_json(o) for o in options]
        ch = self.bot.decide_call(g, seat, discard, options)
        rec["choice"] = opt_json(ch)
        self.log.append(rec)
        return ch

    def decide_kong(self, g, seat, options):
        rec = self._base(g, seat, "kong")
        rec["options"] = [opt_json(o) for o in options]
        ch = self.bot.decide_kong(g, seat, options)
        rec["choice"] = opt_json(ch)
        self.log.append(rec)
        return ch

    def decide_win(self, g, seat, s):
        return self.bot.decide_win(g, seat, s)


def decisions(n_hands, seed_start):
    log = []
    names = ["mixed_a", "mixed_b", "standard", "ev", "gambler"]
    for i in range(n_hands):
        seed = seed_start + i
        mix = names[i % len(names)]
        bots = [Recorder(make_bot(k, random.Random("%d-bot-%d" % (seed, s))), k, log)
                for s, k in enumerate(MIXES[mix])]
        g = Game(build_wall(seed), bots, CFG, prevailing_wind=seed % 4)
        g.play()
        print("  decisions: hand %d/%d (%s), %d records" % (i + 1, n_hands, mix, len(log)),
              file=sys.stderr, flush=True)
    return log


def traces(n_walls, seed_start):
    out = []
    for i in range(n_walls):
        seed = seed_start + i
        w = build_wall(seed)
        for mix, kinds in MIXES.items():
            bots = [make_bot(k, FirstRng()) for k in kinds]
            prev = seed % 4
            g = Game(w, bots, CFG, prevailing_wind=prev, check_invariants=True)
            r = g.play()
            out.append({"seed": seed, "tiles": w, "mix": mix, "prevailing_wind": prev,
                        "result": result_json(r, g),
                        "bots": [{"target": b.target, "switches": b.switches,
                                  "target_at_deal": b.target_at_deal} for b in bots]})
        print("  traces: wall %d/%d" % (i + 1, n_walls), file=sys.stderr, flush=True)
    return out


def sha12(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "..", "app", "fixtures"))
    ap.add_argument("--hands", type=int, default=30)
    ap.add_argument("--traces", type=int, default=40)
    a = ap.parse_args()
    fx = {
        "meta": {"generator": "simulator/export_bot_fixtures.py",
                 "config_sha256_12": sha12(os.path.join(ROOT, "config.yaml")),
                 # the table path comes from the config (it was fixed to results/calibration.json before 2026-12-09)
                 "tables": {"standard_P": sha12(os.path.join(ROOT, CFG["adaptive"]["calibration_file"])),
                            "ev_P": sha12(os.path.join(ROOT, CFG["ev"]["calibration_P"])),
                            "ev_V": sha12(os.path.join(ROOT, CFG["ev"]["calibration_V"]))},
                 "mixes": MIXES, "python": sys.version.split()[0]},
        "decisions": decisions(a.hands, 9000001),
        "traces": traces(a.traces, 9100001),
    }
    text = json.dumps(fx, separators=(",", ":"))
    with open(os.path.join(a.out, "bot-fixtures.js"), "w") as f:
        f.write("// Generated by simulator/export_bot_fixtures.py. Do not edit.\n")
        f.write("(function (g) { var d = %s;\n"
                "  if (typeof module !== 'undefined' && module.exports) module.exports = d;\n"
                "  else g.HKMJ_BOT_FIXTURES = d; })(typeof globalThis !== 'undefined' ? globalThis : this);\n"
                % text)
    kinds = {}
    for r in fx["decisions"]:
        kinds[r["type"]] = kinds.get(r["type"], 0) + 1
    print("decisions %d %s, traces %d, %.1f MB" % (len(fx["decisions"]), kinds, len(fx["traces"]),
                                                   len(text) / 1e6))


if __name__ == "__main__":
    main()
