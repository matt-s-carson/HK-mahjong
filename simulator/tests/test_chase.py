"""Limit-hand chase study (chase.py): target distances, deal building,
chaser decisions and a paired deal end to end."""
import os
import random
import sys
import unittest
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import yaml_lite
import chase
from chase import TARGETS, NineGatesPlan, ChaserBot, make_hand, place_hand, seat_positions
from game import Game
from scoring import Ctx, score
from tiles import build_wall, parse, counts_of, full_set

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = yaml_lite.load(chase.DEFAULT_CFG)


def C(s):
    return counts_of(parse(s))


def dist(target, s, melds=()):
    return TARGETS[target][0].shanten(C(s), list(melds))


class Distances(unittest.TestCase):
    def test_nine_gates(self):
        self.assertEqual(dist("nine_gates", "1112345678999p"), 0)       # 9-sided wait
        self.assertEqual(dist("nine_gates", "111234567899p5s"), 1)
        self.assertEqual(dist("nine_gates", "111234567899p5p"), 0)      # spare 5p, needs 9p
        self.assertEqual(dist("nine_gates", "11123456789p 1234z"), 2)
        self.assertEqual(NineGatesPlan(1).shanten(C("1112345678999p"), [("pung", 0, False)]),
                         chase.INF)

    def test_nine_gates_scores_as_limit(self):
        c = C("11123456789995p")
        s = score(c, [], Ctx(13, self_draw=True, seat=1), CFG)
        self.assertIn("nine_gates", s.items)
        self.assertEqual(dist("nine_gates", "1112345678999p") + 1, 1)

    def test_orphans(self):
        self.assertEqual(dist("thirteen_orphans", "19m19p19s1234567z"), 0)
        self.assertEqual(dist("thirteen_orphans", "19m19p19s123456z5m"), 1)

    def test_all_honours_counts_off_tiles(self):
        # 3 pungs + pair of honours + 2 number tiles: each must be swapped
        self.assertEqual(dist("all_honours", "111222333z44z5m6m"), 2)
        self.assertEqual(dist("all_honours", "1112223334445z"), 0)
        # only four honours: nine tiles to replace
        self.assertGreaterEqual(dist("all_honours", "1122z123456789m"), 9)

    def test_pure_terminals(self):
        self.assertEqual(dist("pure_terminals", "111999m111p99p99s"), 0)
        self.assertGreaterEqual(dist("pure_terminals", "19m19p19s 1234567z"), 7)

    def test_winds_and_dragons(self):
        self.assertEqual(dist("great_four_winds", "111222333444z5m"), 0)
        self.assertEqual(dist("great_three_dragons", "555666777z123m4p"), 0)
        self.assertEqual(dist("great_three_dragons", "556677z123m456p9s"), 3)

    def test_sub_limit_hands(self):
        self.assertEqual(dist("full_flush", "1112345678999p"), 0)
        self.assertEqual(dist("full_flush", "111234567899p1m"), 1)
        self.assertEqual(dist("half_flush", "123456789p111z2z"), 0)
        self.assertEqual(dist("mixed_terminals", "111m999p111z222z3z"), 0)
        self.assertEqual(dist("all_concealed_pungs", "111m222p333s444z5z"), 0)
        self.assertEqual(TARGETS["all_concealed_pungs"][0].shanten(
            C("111m222p333s5z"), [("pung", 27, False)]), chase.INF)

    def test_sub_limit_scores(self):
        s = score(C("111m222p333s44455z"), [], Ctx(31, self_draw=True, seat=1), CFG)
        self.assertIn("all_concealed_pungs", s.items)
        s = score(C("11123456789995p"), [], Ctx(13, self_draw=False, seat=1), CFG)
        self.assertGreaterEqual(s.fan, 10)

    def test_jade(self):
        self.assertEqual(dist("jade_dragon", "666z123456789s9s"), 0)


class Deals(unittest.TestCase):
    def test_make_hand_counts(self):
        rng = random.Random(3)
        for t in TARGETS:
            for m in chase.M_RANGE[t]:
                h = make_hand(rng, t, m)
                self.assertEqual(len(h), 13)
                pool = set(TARGETS[t][1])
                if TARGETS[t][2] == "groups":
                    # m tiles in pungs: the first m // 3 kinds are pungs
                    top = sorted(Counter(h).values(), reverse=True)
                    self.assertEqual(top[:m // 3], [3] * (m // 3), (t, m))
                else:
                    self.assertEqual(sum(1 for k in h if k in pool), m, (t, m))
                self.assertTrue(all(v <= 4 for v in Counter(h).values()))

    def test_parse_ms(self):
        self.assertEqual(chase.parse_ms("nine_gates=10-12,full_flush=13"),
                         {"nine_gates": range(10, 13), "full_flush": range(13, 14)})

    def test_orphans_distance_is_13_minus_m(self):
        rng = random.Random(5)
        for m in range(6, 14):
            h = make_hand(rng, "thirteen_orphans", m)
            self.assertEqual(TARGETS["thirteen_orphans"][0].shanten(counts_of(h), []), 13 - m)

    def test_nine_gates_distance_is_13_minus_m(self):
        rng = random.Random(6)
        for m in range(6, 14):
            h = make_hand(rng, "nine_gates", m)
            self.assertEqual(TARGETS["nine_gates"][0].shanten(counts_of(h), []), 13 - m)

    def test_place_hand_keeps_tile_set_and_deals_it(self):
        rng = random.Random(7)
        for seed in (1, 2, 3):
            hand = make_hand(rng, "thirteen_orphans", 11)
            w = place_hand(build_wall(seed), chase.SEAT, hand, rng)
            self.assertEqual(Counter(w), Counter(full_set()))
            self.assertEqual(sorted(w[p] for p in seat_positions(chase.SEAT)), sorted(hand))
            c, nf = chase.start_hand(w, CFG)
            self.assertEqual(c, counts_of(hand))
            self.assertEqual(nf, 0)


class Chaser(unittest.TestCase):
    def table(self, hand_s, target):
        g = Game(build_wall(1), [None] * 4, CFG)
        g.deal()
        p = g.players[chase.SEAT]
        p.counts = C(hand_s)
        return g, ChaserBot(random.Random(1), CFG, TARGETS[target][0])

    def test_discards_off_target_tile(self):
        g, b = self.table("19m19p19s123456z5m5p", "thirteen_orphans")
        self.assertIn(b.decide_discard(g, chase.SEAT), (4, 13))

    def test_concealed_target_never_claims(self):
        g, b = self.table("19m19p19s12345z55z", "thirteen_orphans")
        self.assertIsNone(b.decide_call(g, chase.SEAT, 31, ["pung"]))

    def test_claims_pung_that_helps(self):
        g, b = self.table("1122z3344z5m6m7m89p", "all_honours")
        self.assertEqual(b.decide_call(g, chase.SEAT, 27, ["pung"]), "pung")
        # a chow never helps all honours
        g, b = self.table("1122z3344z5m6m7m89p", "all_honours")
        self.assertIsNone(b.decide_call(g, chase.SEAT, 4, [("chow", 3)]))


class Report(unittest.TestCase):
    def test_summary_numbers(self):
        rows = [{"diff": 10, "chase_net": 20, "ev_net": 10, "chase_out": "win_target",
                 "ev_out": "other_won", "ev_hit": 0},
                {"diff": -30, "chase_net": -30, "ev_net": 0, "chase_out": "dealt_in",
                 "ev_out": "wall", "ev_hit": 0}]
        x = chase.summarise(rows)
        self.assertEqual(x["n"], 2)
        self.assertAlmostEqual(x["diff"], -10)
        self.assertAlmostEqual(x["chase_hit"], 50)
        self.assertAlmostEqual(x["chase_in"], 50)
        self.assertAlmostEqual(x["se"], 20)        # sd 28.28 / sqrt 2

    def test_report_writes_file(self):
        import csv
        import tempfile
        d = tempfile.mkdtemp()
        with open(os.path.join(d, "deals.csv"), "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=chase.FIELDS)
            w.writeheader()
            for i in range(40):
                w.writerow({"deal": "nine_gates", "target": "nine_gates", "m": 12, "seed": i,
                            "start_dist": 1, "flowers": 0, "chase_net": 8 if i % 2 else -8,
                            "ev_net": 0, "diff": 8 if i % 2 else -8, "chase_out": "other_won",
                            "chase_fan": "", "ev_out": "wall", "ev_fan": "", "ev_hit": 0,
                            "chase_items": "", "ev_items": ""})
        text, th = chase.report(d)
        self.assertIn("| 1 | 40 | +0.0", text)
        self.assertIsNone(th["nine_gates"])
        self.assertTrue(os.path.exists(os.path.join(d, "report.md")))


class Resume(unittest.TestCase):
    def test_cut_off_file_keeps_only_whole_jobs(self):
        import csv
        import tempfile
        p = os.path.join(tempfile.mkdtemp(), "deals.csv")
        base = {f: "" for f in chase.FIELDS}
        base.update({"start_dist": 1, "flowers": 0, "chase_net": 0, "ev_net": 0, "diff": 0,
                     "chase_out": "wall", "ev_out": "wall", "ev_hit": 0})
        with open(p, "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=chase.FIELDS)
            w.writeheader()
            w.writerow(dict(base, deal="nine_gates", target="nine_gates", m=12, seed=1))
            for t in list(TARGETS)[:3]:      # natural job with only 3 of 7 rows
                w.writerow(dict(base, deal="natural", target=t, m=0, seed=2))
            fh.write("nine_gates,nine_gates,11,3,2,0,-8")     # cut-off line
        done = chase._clean_resume(p)
        self.assertEqual(done, {(1, "nine_gates", 12)})
        with open(p, newline="") as fh:
            self.assertEqual(len(list(csv.DictReader(fh))), 1)


class EndToEnd(unittest.TestCase):
    def test_paired_deal_runs(self):
        cfg = CFG
        chase._init(chase.DEFAULT_CFG)
        rows = chase.play_deal(8000001, "thirteen_orphans", 11, chase._W["cfg"],
                               chase._W["est"], chase._W["vm"])
        self.assertEqual(len(rows), 1)
        r = rows[0]
        self.assertEqual(r["start_dist"], 2)
        self.assertEqual(r["diff"], r["chase_net"] - r["ev_net"])
        self.assertIn(r["chase_out"], ("win_target", "win_limit", "win_other", "dealt_in", "other_won", "wall"))




class IdealStarts(unittest.TestCase):
    def test_ideal_start_is_13_minus_m_steps(self):
        rng = random.Random(11)
        for t in ("mixed_terminals", "half_flush"):
            for _ in range(50):
                h = chase.ideal_hand(rng, t)
                self.assertEqual(len(h), 13)
                self.assertEqual(TARGETS[t][0].shanten(counts_of(h), []), 0, (t, h))
            self.assertEqual(TARGETS[t][0].shanten(counts_of(make_hand(rng, t, 11)), []), 2)


class NaturalSuit(unittest.TestCase):
    def test_picks_closest_suit(self):
        c = C("1112345678s 19m 5p 1z")
        pl, hits = chase.natural_plan("full_flush", c)
        self.assertEqual(pl.name, "full_flush_2")
        pl, hits = chase.natural_plan("jade_dragon", C("12345678s 666z 1m 2p"))
        self.assertEqual(hits, ("jade_dragon",))
        pl, hits = chase.natural_plan("jade_dragon", C("12345678m 555z 1s 2p"))
        self.assertEqual(hits, ("ruby_dragon",))
        pl, _ = chase.natural_plan("thirteen_orphans", c)
        self.assertIs(pl, TARGETS["thirteen_orphans"][0])


if __name__ == "__main__":
    unittest.main()
