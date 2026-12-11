"""Game library (library.py): recording, replay check, re-scoring, resume."""
import json
import os
import random
import shutil
import tempfile
import unittest

import library
import yaml_lite
from bots.ev_bot import EVBot
from estimator import Estimator
from scoring import score
from tiles import N_KINDS, build_wall
from value_model import ValueModel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _setup():
    cfg = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
    cfg["adaptive"]["safety"]["enabled"] = False
    est = Estimator(cfg, calibration=library._abs(cfg["ev"]["calibration_P"]), policy="EV-A")
    vm = ValueModel(cfg, library._abs(cfg["ev"]["calibration_V"]))
    return cfg, est, vm


def _hand(seed, cfg, est, vm):
    bots = [EVBot(random.Random("%d-t-%d" % (seed, s)), cfg, est, vm, log_calibration=True)
            for s in range(4)]
    g = library.RecGame(build_wall(seed), bots, cfg)
    r = g.play()
    return library.hand_record(g, r, bots, seed, 0, 0, cfg)


class LibraryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cfg, est, vm = _setup()
        cls.hands = [_hand(s, cls.cfg, est, vm) for s in range(20000001, 20000009)]

    def test_events_replay(self):
        for h in self.hands:
            self.assertEqual(library.replay_check(h), [], h["seed"])
            self.assertTrue(all(len(t) + len(f) >= 13 for t, f in h["deal"]))
            ops = {e[0] for e in library.parse_events(h["ev"])}
            self.assertIn("X", ops)
            self.assertIn("D", ops)
            self.assertEqual(sum(h["net"]), 0)

    def test_wins_rescore_to_saved_fan(self):
        wins = [h for h in self.hands if h["out"] == "win" and h["hand"]["ctx"]]
        self.assertTrue(wins, "no win in the test seeds")
        for h in wins:
            c = [0] * N_KINDS
            for t in h["hand"]["c"]:
                c[t] += 1
            s = score(c, [tuple(m) for m in h["hand"]["m"]],
                      library.ctx_from_dict(h["hand"]["ctx"]), self.cfg)
            self.assertEqual(s.fan, h["fan"])
            self.assertEqual(s.items, h["items"])

    def test_decisions_logged(self):
        for h in self.hands:
            self.assertTrue(h["dec"])
            for d in h["dec"]:
                self.assertEqual(len(d), len(library.DEC_FIELDS))
                self.assertIn(d[0], range(4))
                self.assertTrue(0.0 <= d[4] <= 1.0)

    def test_tampered_hand_is_caught(self):
        h = next(h for h in self.hands if h["out"] == "win" and h["hand"]["ctx"])
        bad = json.loads(json.dumps(h))
        toks = bad["ev"].split()
        i = next(i for i, t in enumerate(toks) if t.startswith("X%d." % h["w"]))
        del toks[i]                                   # drop one of the winner's discards
        bad["ev"] = " ".join(toks)
        self.assertTrue(library.replay_check(bad))

    def test_robbed_kong_replay(self):
        # seat 1 holds a pung of 5 Dots (kind 13), draws the 4th and adds it;
        # seat 2 robs it. Synthetic hand: only the replay logic is checked.
        deal = [[[], []] for _ in range(4)]
        deal[1][0] = [13, 13, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
        deal[2][0] = [11, 12, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 24]
        deal[0][0] = [13] + list(range(27, 34)) + [25, 25, 26, 26, 17]
        deal[3][0] = [0] * 13
        h = {"seed": 0, "deal": deal, "out": "win", "w": 2, "l": 1, "sd": 0,
             "ev": "X0.13 P1.13 X1.10 D2.30 X2.30 D3.0 X3.0 D0.27 X0.27 D1.13 A1.13 W2.13",
             "hand": {"c": [11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 24],
                      "m": [], "fl": [], "ctx": {"rob": 1}}}
        self.assertEqual(library.replay_check(h), [])


class GenerateTest(unittest.TestCase):
    def test_generate_resume_and_meta(self):
        tmp = tempfile.mkdtemp()
        try:
            out, n, _ = library.generate("standard", 1, 1, tmp, seed_start=20500001)
            self.assertEqual(n, 1)
            meta = json.load(open(os.path.join(out, "meta.json")))
            self.assertIn("simulate again", meta["validity"])
            self.assertEqual(meta["play"]["min_fan"], 3)
            self.assertTrue(os.path.exists(os.path.join(out, "config.yaml")))
            _out, n2, _ = library.generate("standard", 1, 1, tmp, seed_start=20500001)
            self.assertEqual(n2, 0)                   # already saved: nothing replayed
            hands, probs = library.check(out)
            self.assertGreaterEqual(hands, 16)
            self.assertEqual(probs, [])
            with self.assertRaises(SystemExit):       # other seeds into the same folder
                library.generate("standard", 1, 1, tmp, seed_start=1)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
