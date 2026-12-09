"""Engine invariants: conservation, deal, draw count, legality, reproducibility."""
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import yaml_lite
from bots.random_bot import RandomBot
from experiment import run_deal
from game import Game, IllegalAction
from tiles import build_wall, full_set, parse, counts_of, is_flower

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = yaml_lite.load(os.path.join(ROOT, "config.yaml"))


class Wall(unittest.TestCase):
    def test_144_tiles(self):
        w = full_set()
        self.assertEqual(len(w), 144)
        self.assertEqual(sum(1 for t in w if is_flower(t)), 8)
        self.assertEqual(sorted(build_wall(5)), sorted(w))

    def test_seeded(self):
        self.assertEqual(build_wall(3), build_wall(3))
        self.assertNotEqual(build_wall(3), build_wall(4))

    def test_deal(self):
        bots = [RandomBot(random.Random(i)) for i in range(4)]
        for seed in range(50):
            g = Game(build_wall(seed), bots, CFG)
            r = g.deal()
            if r:
                continue
            for p in g.players:
                self.assertEqual(sum(p.counts), 13)
                self.assertFalse(any(is_flower(f) is False for f in p.flowers))
            self.assertEqual(g.conservation(), 144)
            self.assertEqual(g.wall.remaining() + 52 + sum(len(p.flowers) for p in g.players),
                             144)


class FullHands(unittest.TestCase):
    def test_conservation_all_tiers(self):
        for tier in (1, 2, 3):
            for seed in range(1, 31):
                for pol in ("A", "B"):
                    run_deal(seed, tier, pol, CFG, check_invariants=True)

    def test_wall_game_draw_count(self):
        draws = [run_deal(s, 1, "B", CFG)["draws"] for s in range(1, 201)]
        # random bots almost always exhaust the wall: 144 - 52 - 14 = 78,
        # plus the rare replacement taken from the reserve on the last tile
        self.assertTrue(all(d >= 78 for d in draws))
        self.assertGreater(sum(1 for d in draws if d == 78) / len(draws), 0.85)

    def test_reproducible(self):
        a = [run_deal(s, 3, "B", CFG) for s in range(1, 21)]
        b = [run_deal(s, 3, "B", CFG) for s in range(1, 21)]
        self.assertEqual(a, b)

    def test_no_win_below_min_fan(self):
        for tier in (2, 3):
            for s in range(1, 61):
                for pol in ("A", "B"):
                    r = run_deal(s, tier, pol, CFG)
                    if r["outcome"] == "focal_win":
                        self.assertGreaterEqual(r["fan"], 3)


class Legality(unittest.TestCase):
    def _game(self):
        bots = [RandomBot(random.Random(i)) for i in range(4)]
        g = Game(build_wall(1), bots, CFG)
        g.deal()
        return g

    def test_engine_rejects_low_fan(self):
        g = self._game()
        p = g.players[1]
        p.counts = counts_of(parse("123m456p789s234s5p"))   # all chows tenpai
        p.flowers = [36]     # flower 3: not seat 1's number (2), so no flower fan
        # discard win: all chows 1 + concealed 1 = 2 < 3
        self.assertFalse(g.check_declaration(1, parse("5p")[0], self_draw=False))
        # self-draw adds 1 -> 3, legal
        g.any_call = True    # not a first-turn limit hand
        self.assertTrue(g.check_declaration(1, parse("5p")[0], self_draw=True))

    def test_incomplete_rejected(self):
        g = self._game()
        p = g.players[2]
        p.counts = counts_of(parse("123m456p789s234s1z"))
        self.assertFalse(g.check_declaration(2, parse("5p")[0], self_draw=True))

    def test_bad_discard_raises(self):
        class Bad(RandomBot):
            def decide_discard(self, state, seat):
                return next(k for k in range(34) if state.players[seat].counts[k] == 0)
        bots = [Bad(random.Random(i)) for i in range(4)]
        with self.assertRaises(IllegalAction):
            Game(build_wall(2), bots, CFG).play()


if __name__ == "__main__":
    unittest.main()
