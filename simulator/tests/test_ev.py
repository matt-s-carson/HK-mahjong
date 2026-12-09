"""Payouts, exact V, policy guard and EV bot basics."""
import copy
import json
import os
import random
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import yaml_lite
from bots.ev_bot import EVBot
from bots.random_bot import RandomBot
from estimator import Estimator, TurnContext, CalibrationMismatch, rules_key
from game import Game
from payouts import settle, base_points, winner_take
from tiles import build_wall, parse, counts_of
from value_model import ValueModel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = yaml_lite.load(os.path.join(ROOT, "config.yaml"))


def C(s):
    return counts_of(parse(s))


def table():
    g = Game(build_wall(1), [RandomBot(random.Random(i)) for i in range(4)], CFG)
    g.deal()
    for p in g.players:
        p.flowers = []
    return g


class Payouts(unittest.TestCase):
    def test_fixtures(self):
        # half gun (config): discarder 2 x base, the other two 1 x base each
        self.assertEqual(CFG["payout_scheme"], "half_gun")
        self.assertEqual(settle("win", 0, 2, 3, False, CFG), [32, -8, -16, -8])
        # self-draw (2026-12-08): each other player pays 1 x base
        self.assertEqual(CFG["self_draw_pay"], 1)
        self.assertEqual(settle("win", 1, None, 3, True, CFG), [-8, 24, -8, -8])
        self.assertEqual(settle("win", 0, 3, 13, False, CFG), [512, -128, -128, -256])
        self.assertEqual(settle("win", 2, None, 13, True, CFG), [-128, -128, 384, -128])
        # before 2026-12-08 (and when the key is missing): 2 x base each
        old = {k: v for k, v in CFG.items() if k != "self_draw_pay"}
        self.assertEqual(settle("win", 1, None, 3, True, old), [-16, 48, -16, -16])
        self.assertEqual(winner_take(True, old), 6)
        self.assertEqual(winner_take(True, CFG), 3)
        self.assertEqual(winner_take(False, CFG), 4)
        self.assertEqual(settle("wall", None, None, 0, False, CFG), [0, 0, 0, 0])

    def test_full_gun(self):
        cfg = dict(CFG, payout_scheme="full_gun")
        self.assertEqual(settle("win", 0, 2, 3, False, cfg), [32, 0, -32, 0])
        self.assertEqual(settle("win", 0, 3, 13, False, cfg), [512, 0, 0, -512])
        self.assertEqual(settle("win", 1, None, 3, True, cfg), [-8, 24, -8, -8])
        old = {k: v for k, v in CFG.items() if k != "payout_scheme"}   # missing key: full gun
        self.assertEqual(settle("win", 0, 2, 3, False, old), [32, 0, -32, 0])
        with self.assertRaises(ValueError):
            settle("win", 0, 2, 3, False, dict(CFG, payout_scheme="spicy"))

    def test_zero_sum(self):
        for f in range(3, 14):
            for sd in (True, False):
                for sch in ("half_gun", "full_gun"):
                    cfg = dict(CFG, payout_scheme=sch)
                    net = settle("win", 1, None if sd else 3, f, sd, cfg)
                    self.assertEqual(sum(net), 0)
                    # the winner's take does not depend on the scheme
                    self.assertEqual(net[1], (3 if sd else 4) * base_points(f, cfg))


class ExactV(unittest.TestCase):
    def test_self_draw_only_wait(self):
        g = table()
        p = g.players[1]
        p.counts = C("123m456p789s234s5p")       # all chows + concealed = 2; self-draw = 3
        p.flowers = [36]                         # no flower fan for seat 1
        v = ValueModel(CFG).exact(p.counts, [], TurnContext(g, 1))
        self.assertEqual(v, 24)                  # 3 x base(3) = 24 (self-draw pays 1 x base each since 2026-12-08), discard wins illegal

    def test_no_legal_wait(self):
        g = table()
        p = g.players[1]
        p.counts = C("123m456p789s11s")[:]       # 11 tiles: not a 13-tile tenpai shape
        p.counts = C("123m456p789s234s5p")
        p.flowers = [36]
        ctx = TurnContext(g, 1)
        for t in range(34):
            ctx.unseen[t] = 0
        self.assertIsNone(ValueModel(CFG).exact(p.counts, [], ctx))


class Guard(unittest.TestCase):
    def test_policy_guard(self):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump({"rules": rules_key(CFG, "WIN"), "table": {}}, fh)
        Estimator(CFG, calibration=fh.name)
        with self.assertRaises(CalibrationMismatch):
            Estimator(CFG, calibration=fh.name, policy="EV-A")

    def test_legacy_table_counts_as_win_policy(self):
        old = {k: v for k, v in rules_key(CFG).items() if k != "policy"}
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump({"rules": old, "table": {}}, fh)
        Estimator(CFG, calibration=fh.name)


class EVBotBasics(unittest.TestCase):
    def test_discards_and_logs(self):
        g = table()
        me = g.players[0]
        me.counts = C("123m456p789s23s55p7z")
        bot = EVBot(random.Random(1), CFG, Estimator(CFG, calibration="", policy="EV-A"),
                    ValueModel(CFG), log_calibration=True)
        d = bot.decide_discard(g, 0)
        self.assertEqual(d, 33)                  # isolated white dragon
        self.assertEqual(len(bot.vlog), len(bot.calib))


if __name__ == "__main__":
    unittest.main()


class Fits20261207(unittest.TestCase):
    """V falls (never rises) with distance; L is fitted; L reaches the bot."""

    def test_v_non_increasing_and_ready_kept_apart(self):
        import ev_sim
        recs = []
        # family x, 3 fan: 1 away 300, 2 away 320 (noise), 4 away 150; ready 500
        for d, got, n in [(1, 300, 20), (2, 320, 5), (4, 150, 30), (0, 500, 10), (9, 100, 3)]:
            recs += [("x", d if d < 9 else 6, 0.1, 0.1, 1, 3, 0, got, 0, [])] * n
        t = ev_sim.fit_v(recs)
        vals = [t["x|3|%d" % d][0] for d in (1, 2, 4, 6)]
        self.assertEqual(vals, sorted(vals, reverse=True))
        self.assertAlmostEqual(t["x|3|1"][0], t["x|3|2"][0])        # pooled where it rose
        self.assertEqual(t["x|3|0"][0], 500)                          # ready cell untouched

    def test_fit_L_from_rounds(self):
        import ev_sim
        d = tempfile.mkdtemp()
        with open(os.path.join(d, "rounds.csv"), "w") as fh:
            fh.write("outcome,winner,net_0,net_1,net_2,net_3\nwin,0,96,-32,-32,-32\nwall,,0,0,0,0\nwin,2,-64,-16,96,-16\n")
        self.assertAlmostEqual(ev_sim.fit_L([d]), (32 * 3 + 64 + 16 + 16) / 6, places=2)

    def test_bot_uses_fitted_L(self):
        est = Estimator(CFG, calibration="")
        vm = ValueModel(CFG)
        vm.L = 58.9
        self.assertEqual(EVBot(random.Random(1), CFG, est, vm).L, 58.9)
        vm.L = None
        self.assertEqual(EVBot(random.Random(1), CFG, est, vm).L, CFG["ev"]["L"])


class FanSources20261207(unittest.TestCase):
    """User's screenshots, hands 16 and 17: a generic hand one step away was
    assumed to find its missing fan, though nothing could supply it."""

    class _P:
        def __init__(self, flowers, melds=()):
            self.flowers, self.melds, self.counts, self.discards = list(flowers), list(melds), [0] * 34, []

    class _W:
        reserve = 14

        def remaining(self):
            return 28 + 14

    class _S:
        def __init__(self, players, seat_counts):
            self.players, self.prevailing, self.cfg, self.wall = players, 27, CFG, FanSources20261207._W()
            self._c = seat_counts

        def unseen(self, seat):
            return [max(0, 4 - n) for n in self._c]

    def _ctx(self, flowers, others, c):
        players = [self._P(f) for f in others] + [self._P(flowers)]      # seat 3 = North
        return TurnContext(self._S(players, c), 3)

    def test_hand16_has_nothing_left(self):
        from hand import GENERIC_PLANS
        c = C("3455m 222p 55p 234s 7s")          # dropped 6 Characters
        ctx = self._ctx([36], [[34], [35, 40, 41], [37]], c)
        self.assertEqual(ctx.flower_open, 0)      # North's flower and season are both out
        est = Estimator(CFG, calibration="")
        conc = GENERIC_PLANS[1]
        self.assertEqual(est.fan_open(conc, c, [], ctx), 0)
        dead = est.raw_full(conc, c, [], ctx, 1)[0]
        ctx.flower_open = 1                       # one source + self-draw covers the 2 missing fan
        live = est.raw_full(conc, c, [], ctx, 1)[0]
        self.assertLess(dead, 0.01)
        self.assertGreater(live, 3 * dead)

    def test_at_least(self):
        self.assertAlmostEqual(Estimator.at_least([0.5, 0.5], 1), 0.75)
        self.assertAlmostEqual(Estimator.at_least([0.5, 0.5], 2), 0.25)
        self.assertEqual(Estimator.at_least([0.5], 2), 0.0)
        self.assertEqual(Estimator.at_least([], 0), 1.0)

    def test_sources_counted(self):
        from hand import GENERIC_PLANS
        c = C("3455m 222p 55p 234s 77z")         # a Red pair, two Reds unseen
        ctx = self._ctx([36], [[34], [35], [39]], c)
        self.assertEqual(ctx.flower_open, 2)      # 4 Bamboo flower and Winter unseen
        est = Estimator(CFG, calibration="")
        self.assertEqual(est.fan_open(GENERIC_PLANS[0], c, [], ctx), 3)
        self.assertEqual(est.fan_open(GENERIC_PLANS[2], c, [], ctx), 2)   # all chows: no pungs
        ctx2 = self._ctx([], [[34], [35], [39]], c)
        self.assertEqual(ctx2.flower_open, 0)     # no flowers yet: a flower only replaces no-flowers


class RestrictedShanten20261207(unittest.TestCase):
    def test_off_suit_tiles_each_need_a_swap(self):
        from hand import shanten_std
        flush_dots = (False, True, False, False)
        c = C("1s 2s 6s 7s")
        self.assertEqual(shanten_std(c, 3, mask=flush_dots), 4)     # four swaps, then ready
        c = C("34p 1s 2s 6s 7s 2z")
        self.assertEqual(shanten_std(c, 2, mask=flush_dots), 5)     # the user's claim position, before claiming


class LossFit20261207(unittest.TestCase):
    """Loss per unit of P_opp by family and stage (flush fix, 2026-12-07)."""

    def test_fit_loss(self):
        import ev_sim
        # 300 late flush decisions: P_opp 0.5, paid 45 -> 90 per unit;
        # 300 early chow decisions: P_opp 0.4, paid 16 -> 40 per unit
        recs = ([("half_flush", 5, .1, .1, 0, 3, 100, 0, 45, 0.5, 3, [])] * 300 +
                [("all_chows", 1, .3, .3, 0, 1, 50, 0, 16, 0.4, 0, [])] * 300 +
                [("rare", 2, .1, .1, 0, 1, 50, 0, 10, 0.5, 1, [])] * 5)
        t = ev_sim.fit_loss(recs)
        self.assertAlmostEqual(t["half_flush|T3"][0], 90)
        self.assertAlmostEqual(t["all_chows|T0"][0], 40)
        self.assertNotIn("rare|T1", t)                        # too few decisions
        self.assertEqual(t["ALL"][1], 605)

    def test_loss_lookup_shrinks(self):
        from estimator import stage_of
        vm = ValueModel(CFG)
        self.assertEqual(vm.loss(type("P", (), {"family": "x"})(), 9, 41.0), 41.0)   # no table: fallback
        late, early = 2, 60                                    # turns left
        self.assertNotEqual(stage_of(late), stage_of(early))
        vm.loss_tab = {"ALL": [50.0, 9000], "half_flush|*": [80.0, 300],
                       "half_flush|T%d" % stage_of(late): [100.0, 300]}
        hf = type("P", (), {"family": "half_flush"})()
        fam = (300 * 80 + 300 * 50) / 600
        self.assertAlmostEqual(vm.loss(hf, late, 41.0), (300 * 100 + 300 * fam) / 600)
        self.assertAlmostEqual(vm.loss(hf, early, 41.0), fam)              # no cell: family
        self.assertAlmostEqual(vm.loss(type("P", (), {"family": "y"})(), 9, 41.0), 50.0)


class AnyTarget20261208(unittest.TestCase):
    """Multi-target win chance matches the app (hkmj-bots.js anyTarget)."""

    def test_groups(self):
        g = Estimator.blend_group
        self.assertEqual({g('half_flush_2', 'half_flush'), g('full_flush_2', 'full_flush'), g('jade_jade', 'jade_dragon')}, {'suit2'})
        self.assertEqual(g('jade_ruby', 'jade_dragon'), 'suit0')
        self.assertEqual(g('all_pungs', 'all_pungs'), 'all_pungs')

    def test_matches_js(self):
        est = Estimator(CFG, calibration="", policy="EV-A")
        self.assertEqual(est.any_target(0.2, "x", [(0.5, "y")], 10), 0.2)   # no fit: target alone
        # the 2026-12-08 fit (blend_A.json); reference values printed by the
        # app's Estimator.anyTarget with these coefficients
        est.blend = [[-0.41575, 0.8434, 0.3997, 7.10489], [-0.33218, 0.88917, 0.4712, 5.15928],
                     [-0.28205, 0.91793, 0.58638, 3.02094], [-0.27624, 0.93062, 0.72433, 2.54272]]
        self.assertAlmostEqual(est.any_target(0.2, "suit1", [(0.3, "suit2"), (0.1, "suit1"), (0.15, "all_pungs")], 10), 0.2698512218, places=8)
        self.assertAlmostEqual(est.any_target(0.05, "suit2", [], 1), 0.0521985741, places=8)
        self.assertAlmostEqual(est.any_target(0.4, "suit2", [(0.2, "suit2")], 18), 0.3421846109, places=8)

class MultiTargetOption20261208(unittest.TestCase):
    def test_plays_a_hand_with_the_option_on(self):
        cfg = copy.deepcopy(CFG)
        cfg["ev"]["multi_target"] = True
        calib = os.path.join(ROOT, "results", "ev")
        est = Estimator(cfg, calibration=os.path.join(calib, "calib_P_A.json"), policy="EV-A")
        self.assertIsNotNone(est.blend)
        vm = ValueModel(cfg, os.path.join(calib, "calib_V_A.json"))
        bots = [EVBot(random.Random(i), cfg, est, vm) for i in range(4)]
        self.assertTrue(bots[0].multi_target)
        Game(build_wall(7), bots, cfg).play()

class HouseRuleTables20261208(unittest.TestCase):
    """House-rule table sets: the kong rule keys tables only when on, and
    each results/<set>/config.yaml points at its own tables."""

    def test_kong_key(self):
        self.assertNotIn("kong_fan", rules_key(CFG))
        cfg = copy.deepcopy(CFG)
        cfg["house_rules"]["kong_fan"] = {"enabled": True, "fan": 1}
        self.assertEqual(rules_key(cfg)["kong_fan"], 1)

    def test_set_configs(self):
        for name, mf, kong in (("minfan1", 1, False), ("minfan2", 2, False), ("kong3", 3, True)):
            path = os.path.join(ROOT, "results", name, "config.yaml")
            if not os.path.exists(path):
                continue
            cfg = yaml_lite.load(path)
            self.assertEqual(cfg["table"]["min_fan"], mf, name)
            self.assertEqual(bool((cfg["house_rules"].get("kong_fan") or {}).get("enabled")), kong, name)
            for k in ("calibration_P", "calibration_V"):
                self.assertTrue(cfg["ev"][k].startswith("results/%s/" % name), name)
            self.assertTrue(cfg["adaptive"]["calibration_file"].startswith("results/%s/" % name), name)
