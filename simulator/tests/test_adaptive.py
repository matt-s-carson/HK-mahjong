"""Adaptive bot pieces: plan menu, estimator, safety reads, labels, bot."""
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import yaml_lite
from bots.adaptive_bot import AdaptiveBot
from bots.random_bot import RandomBot
from estimator import Estimator, TurnContext
from game import Game
from hand import (Plan, JADE_PLANS, MIXED_TERMINALS_PLAN, ORPHANS_PLAN, SEVEN_PAIRS_PLAN,
                  full_menu, _suit_mask)
from labels import classify
from safety import read_opponent, threats
from scoring import Score
from table_sim import run_round
from tiles import build_wall, parse, counts_of

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
EST = Estimator(CFG, calibration="")


def C(s):
    return counts_of(parse(s))


def table(seed=1):
    bots = [RandomBot(random.Random(i)) for i in range(4)]
    g = Game(build_wall(seed), bots, CFG)
    g.deal()
    for p in g.players:
        p.flowers = []
    return g


class Menu(unittest.TestCase):
    def test_menu_contents(self):
        names = {p.family for p in full_menu(C("123m456p789s11z22z"), [], 27, 27)}
        for fam in ("seven_pairs", "thirteen_orphans", "half_flush", "full_flush",
                    "all_pungs", "mixed_terminals", "jade_dragon", "cheap_concealed"):
            self.assertIn(fam, names)

    def test_concealed_shapes_dropped_after_meld(self):
        names = {p.family for p in full_menu(C("123m456p78s11z"), [("pung", 31, False)],
                                             27, 27)}
        self.assertNotIn("seven_pairs", names)
        self.assertNotIn("thirteen_orphans", names)

    def test_jade_plan(self):
        jade = [p for p in JADE_PLANS if p.name == "jade_jade"][0]
        self.assertEqual(jade.shanten(C("123456789s66z55s"), []), 0)
        self.assertEqual(jade.shanten(C("123456s5599s"), [("pung", 32, False)]), 0)

    def test_mixed_terminals_plan(self):
        self.assertEqual(MIXED_TERMINALS_PLAN.shanten(C("111m999p11z22z99s5m"), []), 1)

    def test_orphans_plan(self):
        self.assertEqual(ORPHANS_PLAN.shanten(C("19m19p19s1234566z"), []), 0)


class EstimatorTests(unittest.TestCase):
    def setUp(self):
        self.g = table()
        self.p = self.g.players[1]

    def est(self, plan, hand, melds=()):
        self.p.counts = C(hand)
        self.p.melds = list(melds)
        ctx = TurnContext(self.g, 1)
        return EST.raw(plan, self.p.counts, self.p.melds, ctx)

    def test_closer_is_better(self):
        plan = Plan("std", 3)
        near = self.est(plan, "123m456p789s234s5p")         # tenpai
        far = self.est(plan, "13m46p79s1357s125z")         # far away
        self.assertGreater(near, far)

    def test_fewer_turns_is_worse(self):
        plan = Plan("std", 3)
        a = self.est(plan, "123m456p78s234s59p")
        self.g.wall.head = self.g.wall.tail - 30
        b = self.est(plan, "123m456p78s234s59p")
        self.assertGreater(a, b)

    def test_illegal_discard_waits_excluded(self):
        self.p.counts = C("123m456p789s234s5p")         # all chows + concealed = 2 fan
        self.p.flowers = [36]                           # flower 3: no flower fan for seat 1
        ctx = TurnContext(self.g, 1)
        ts, rn = ctx.legal_waits(self.p.counts, [])
        self.assertGreater(ts, 0)                       # self-draw adds the 3rd fan
        self.assertEqual(rn, 0)

    def test_open_plan_beats_concealed_copy(self):
        mask = _suit_mask(0, True)
        open_p = Plan("half_flush_0", 3, mask)
        closed = Plan("half_flush_0c", 3, mask, concealed=True)
        h = "1133m5577m99m11z2z"
        self.assertGreater(self.est(open_p, h), self.est(closed, h))

    def test_seven_pairs_estimate_positive(self):
        self.assertGreater(self.est(SEVEN_PAIRS_PLAN, "1122m3344p5566s7z"), 0)


class SafetyTests(unittest.TestCase):
    def test_dragon_read(self):
        g = table()
        g.players[2].melds = [("pung", 31, False), ("pung", 32, False)]
        rd = read_opponent(g, 2, CFG["adaptive"]["safety"])
        self.assertTrue(rd.threat(6))
        self.assertEqual(rd.danger, {33})

    def test_one_dragon_no_threat(self):
        g = table()
        g.players[2].melds = [("pung", 31, False), ("chow", 0, False)]
        self.assertEqual(threats(g, 0, CFG), [])

    def test_full_flush_read(self):
        g = table()
        g.players[3].melds = [("chow", 9, False), ("pung", 14, False), ("chow", 11, False)]
        g.players[3].discards = parse("1z2z3z5m2p")
        rd = read_opponent(g, 3, CFG["adaptive"]["safety"])
        self.assertIn("full_flush", rd.reasons)
        self.assertTrue(rd.threat(6))
        self.assertEqual(rd.danger, set(range(9, 18)) - {10})   # 2p already discarded

    def test_two_sets_in_one_suit_is_only_half_flush(self):
        g = table()
        g.players[3].melds = [("chow", 9, False), ("pung", 14, False)]
        g.players[3].discards = parse("1z2z5m")
        rd = read_opponent(g, 3, CFG["adaptive"]["safety"])
        self.assertIn("half_flush", rd.reasons)
        self.assertFalse(rd.threat(6))

    def test_half_flush_alone_below_threshold(self):
        g = table()
        g.players[3].melds = [("chow", 9, False), ("pung", 27 + 3, False)]
        self.assertEqual(threats(g, 0, CFG), [])

    def test_bot_withholds_dangerous_tile(self):
        g = table()
        g.players[1].melds = [("pung", 31, False), ("pung", 32, False)]
        me = g.players[0]
        me.counts = C("123m456p789s23s55p7z")             # 7z is the natural discard
        import copy
        on = copy.deepcopy(CFG)
        on["adaptive"]["safety"]["enabled"] = True          # rule is off by default
        g.cfg = on
        bot = AdaptiveBot(random.Random(1), on, EST)
        d = bot.decide_discard(g, 0)
        self.assertNotEqual(d, 33)
        self.assertEqual(bot.safety_triggers, 1)
        self.assertEqual(bot.sacrifices, 1)

    def test_no_threat_discards_isolated_dragon(self):
        g = table()
        me = g.players[0]
        me.counts = C("123m456p789s23s55p7z")
        bot = AdaptiveBot(random.Random(1), CFG, EST)
        self.assertEqual(bot.decide_discard(g, 0), 33)


class CalibrationGuard(unittest.TestCase):
    def test_table_refused_under_other_rules(self):
        import copy, json, tempfile
        from estimator import CalibrationMismatch, rules_key
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump({"rules": rules_key(CFG), "table": {}}, fh)
        Estimator(CFG, calibration=fh.name)                 # same rules: accepted
        other = copy.deepcopy(CFG)
        other["table"]["min_fan"] = 0
        with self.assertRaises(CalibrationMismatch):
            Estimator(other, calibration=fh.name)


class Labels(unittest.TestCase):
    def test_main_and_combo(self):
        s = Score(7, {"half_flush": 3, "all_pungs": 3, "self_draw": 1}, "standard")
        self.assertEqual(classify(s), ("all_pungs", "all_pungs + half_flush"))

    def test_value_pungs_merged(self):
        s = Score(3, {"dragon_pung": 1, "seat_wind_pung": 1, "prevailing_wind_pung": 1},
                  "standard")
        self.assertEqual(classify(s)[0], "value_pungs")

    def test_situational_only(self):
        s = Score(3, {"concealed_hand": 1, "self_draw": 1, "seat_flower_0": 1}, "standard")
        self.assertEqual(classify(s)[0], "situational only")

    def test_limit(self):
        s = Score(13, {"thirteen_orphans": 13}, "limit:thirteen_orphans", True)
        self.assertEqual(classify(s)[0], "thirteen_orphans")


class Table(unittest.TestCase):
    def test_rounds_run_and_reproduce(self):
        a = [run_round(s, CFG, EST, check_invariants=True)[:2] for s in range(1, 4)]
        b = [run_round(s, CFG, EST)[:2] for s in range(1, 4)]
        self.assertEqual(a, b)
        for row, players in a:
            self.assertEqual(len(players), 4)
            if row["outcome"] == "win":
                self.assertGreaterEqual(row["fan"], 3)
                self.assertGreaterEqual(row["wall_left"], 0)


if __name__ == "__main__":
    unittest.main()
