"""Scarce-tile steps (estimator.hard_needs, 2026-12-10 chase study)."""
import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import yaml_lite
from estimator import Estimator, TurnContext
from hand import JADE_PLANS, ORPHANS_PLAN, Plan, MODE_PUNGS, value_honors

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JADE = JADE_PLANS[0]                     # bamboo (18-26) + green dragon (32)


def ctx_for(cfg, c, unseen=None):
    x = object.__new__(TurnContext)
    x.cfg = cfg
    x.unseen = unseen or [4 - v for v in c]
    x.total = sum(x.unseen)
    x.turns = 18
    x.hazard = 0.1
    x.seat, x.prevailing, x.flowers, x.flower_fan = 1, 0, (), 0
    x.min_fan = cfg["table"]["min_fan"]
    x._wait_cache, x.skip_draw, x.flower_open = {}, False, False
    x.values = value_honors(27, 27)
    return x


def hand(tiles):
    c = [0] * 34
    for t in tiles:
        c[t] += 1
    return c


class HardGaps(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cfg = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
        cfg["adaptive"]["hard_gaps"] = True
        cls.cfg = cfg
        cls.est = Estimator(cfg)
        off = copy.deepcopy(cfg)
        off["adaptive"]["hard_gaps"] = False
        cls.old = Estimator(off)

    def test_jade_needs_by_greens_held(self):
        # bamboo sets plus 0..3 greens; the rest filler from other suits
        base = [18, 19, 20, 21, 22, 23, 24, 25, 26]
        for g, want in ((0, 3), (1, 2), (2, 1), (3, 0)):
            c = hand(base + [32] * g + [0, 4, 8, 12][:4 - g])
            steps = Estimator.hard_needs(JADE, c, [], ctx_for(self.cfg, c))
            self.assertEqual(len(steps), want, g)
        c = hand(base + [32, 0, 4, 8])
        self.assertEqual(Estimator.hard_needs(JADE, c, [], ctx_for(self.cfg, c)), [(3, 0), (2, 2)])

    def test_estimate_rises_with_greens_at_same_distance(self):
        # same distance (2 steps), 0 / 1 / 2 greens: more greens must read higher
        hands = [
            hand([18, 19, 20, 21, 22, 23, 24, 25, 26, 18, 19, 0, 4]),          # 0 greens
            hand([18, 19, 20, 21, 22, 23, 24, 25, 26, 32, 19, 0, 4]),          # 1 green
            hand([18, 19, 20, 21, 22, 23, 24, 25, 32, 32, 0, 4, 8]),           # 2 greens
        ]
        ps = []
        for c in hands:
            d = JADE.shanten(c, [])
            ps.append((d, self.est.raw(JADE, c, [], ctx_for(self.cfg, c))))
        self.assertTrue(ps[0][1] < ps[1][1] < ps[2][1], ps)

    def test_dead_green_reads_zero(self):
        c = hand([18, 19, 20, 21, 22, 23, 24, 25, 26, 32, 0, 4, 8])
        unseen = [4 - v for v in c]
        unseen[32] = 0                    # the other three greens are gone
        p = self.est.raw(JADE, c, [], ctx_for(self.cfg, c, unseen))
        self.assertLess(p, 1e-9)
        self.assertGreater(self.old.raw(JADE, c, [], ctx_for(self.cfg, c, unseen)), 0.01)

    def test_plain_hands_unchanged(self):
        plan = Plan("std_any", 0, family="standard_open")
        c = hand([0, 1, 2, 4, 5, 9, 10, 11, 13, 20, 22, 27, 31])
        cx = ctx_for(self.cfg, c)
        self.assertEqual(Estimator.hard_needs(plan, c, [], cx), [])
        self.assertAlmostEqual(self.est.raw(plan, c, [], cx), self.old.raw(plan, c, [], cx))

    def test_pung_plan_spares_and_no_spares(self):
        plan = Plan("all_pungs", 3, mode=MODE_PUNGS)
        spare = hand([0, 0, 0, 5, 5, 9, 9, 14, 14, 20, 27, 31, 33])   # 4 pairs+singles for 3 sets
        self.assertEqual(Estimator.hard_needs(plan, spare, [], ctx_for(self.cfg, spare)), [])
        tight = hand([0, 0, 0, 5, 5, 5, 9, 9, 9, 14, 14, 20, 20])     # eye + one pair to grow
        self.assertEqual(Estimator.hard_needs(plan, tight, [], ctx_for(self.cfg, tight)), [(2, 2)])

    def test_orphans_dead_kind(self):
        # 2 steps from ready: 11 kinds, a pair of East, missing Red and White
        c = hand([0, 8, 9, 17, 18, 26, 27, 27, 28, 29, 30, 32, 0])
        missing = [t for t in (0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33) if c[t] == 0]
        self.assertEqual(len(missing), 2)
        steps = Estimator.hard_needs(ORPHANS_PLAN, c, [], ctx_for(self.cfg, c))
        self.assertEqual(len(steps), ORPHANS_PLAN.shanten(c, []) + 1)
        live = self.est.raw(ORPHANS_PLAN, c, [], ctx_for(self.cfg, c))
        unseen = [4 - v for v in c]
        unseen[missing[0]] = 0            # every copy of one missing kind is seen
        dead = self.est.raw(ORPHANS_PLAN, c, [], ctx_for(self.cfg, c, unseen))
        self.assertGreater(live, 0.001)
        self.assertLess(dead, 1e-9)
        self.assertGreater(self.old.raw(ORPHANS_PLAN, c, [], ctx_for(self.cfg, c, unseen)), 0.001)
        unseen[missing[0]] = 1            # one copy left reads lower than four
        one = self.est.raw(ORPHANS_PLAN, c, [], ctx_for(self.cfg, c, unseen))
        self.assertTrue(dead < one < live, (dead, one, live))


if __name__ == "__main__":
    unittest.main()
