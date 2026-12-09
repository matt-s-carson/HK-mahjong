"""Scorer fixtures with hand-verified fan (Section 8)."""
import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import yaml_lite
from scoring import Ctx, score, is_legal_win
from tiles import parse, counts_of

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
CFG_NF = copy.deepcopy(CFG)
CFG_NF["table"]["flower_table"] = False   # isolate the page's worked examples


def P(kind_str):
    return parse(kind_str)[0]


def S(concealed, melds=(), win=None, cfg=CFG_NF, **kw):
    """concealed: tiles in hand incl. the winning tile. melds: list of
    (type, tile_str, concealed). win: winning tile string (default last tile)."""
    tiles = parse(concealed)
    wt = P(win) if win else tiles[-1]
    ms = [(t, P(k), conc) for (t, k, conc) in melds]
    return score(counts_of(tiles), ms, Ctx(wt, **kw), cfg)


class PageWorkedExamples(unittest.TestCase):
    def test_half_flush_all_pungs_6(self):
        s = S("999m444z22m", [("pung", "1m", False), ("pung", "5m", False)],
              win="2m", seat=1)
        self.assertEqual(s.fan, 6, s)
        self.assertEqual(set(s.items), {"all_pungs", "half_flush"})

    def test_full_flush_all_chows_8(self):
        s = S("45678923455m", [("chow", "1m", False)], win="5m")
        self.assertEqual(s.fan, 8, s)
        self.assertEqual(set(s.items), {"all_chows", "full_flush"})

    def test_full_flush_all_pungs_10(self):
        s = S("55577799p", [("pung", "1p", False), ("pung", "3p", False)], win="9p")
        self.assertEqual(s.fan, 10, s)

    def test_small_three_dragons_half_flush_8(self):
        s = S("77z123456s", [("pung", "5z", False), ("pung", "6z", False)], win="3s")
        self.assertEqual(s.fan, 8, s)
        self.assertEqual(set(s.items), {"small_three_dragons", "half_flush"})

    def test_great_three_dragons_half_flush_11_uncapped(self):
        s = S("12399s", [("pung", "5z", False), ("pung", "6z", False),
                         ("pung", "7z", False)], win="9s")
        self.assertEqual(s.fan, 11, s)

    def test_all_chows_concealed_self_draw_3(self):
        s = S("123m456p789s234s55p", win="5p", self_draw=True)
        self.assertEqual(s.fan, 3, s)
        self.assertTrue(is_legal_win(s, CFG_NF))

    def test_small_four_winds_east_east_8(self):
        s = S("44z123m", [("pung", "1z", False), ("pung", "2z", False),
                          ("pung", "3z", False)], win="3m", seat=0)
        self.assertEqual(s.fan, 8, s)
        self.assertNotIn("half_flush", s.items)


class HouseRules(unittest.TestCase):
    def test_seven_pairs_4(self):
        s = S("1122m3344p5566s77z", win="7z")
        self.assertEqual(s.shape, "seven_pairs")
        self.assertEqual(s.fan, 4, s)

    def test_seven_pairs_half_flush_self_draw(self):
        s = S("1122334455m1122z", win="2z", self_draw=True)
        self.assertEqual(s.fan, 8, s)

    def test_seven_pairs_needs_different_pairs(self):
        self.assertIsNone(S("11112233m4455p66s", win="6s"))

    def test_voided_suit_1(self):
        s = S("45678923455m", [("chow", "7p", False)], win="5m")
        self.assertEqual(s.items.get("voided_suit"), 1, s)
        self.assertEqual(s.fan, 2, s)      # all chows 1 + voided suit 1

    def test_jade(self):
        s = S("123456789s666z55s", win="5s")
        self.assertEqual(s.items, {"jade_dragon": 10}, s)

    def test_ruby(self):
        s = S("123456789m555z22m", win="2m")
        self.assertEqual(s.items, {"ruby_dragon": 10}, s)

    def test_pearl(self):
        s = S("123456789p777z33p", win="3p")
        self.assertEqual(s.items, {"pearl_dragon": 10}, s)

    def test_jade_needs_matching_dragon(self):
        s = S("123456789s555z22s", win="2s")   # bamboo + red: not jade
        self.assertNotIn("jade_dragon", s.items)
        self.assertEqual(s.fan, 3 + 1 + 1, s)   # half flush, dragon pung, concealed


class Limits(unittest.TestCase):
    def test_all_honours_does_not_stack(self):
        s = S("77z", [("pung", "1z", False), ("pung", "2z", False),
                      ("pung", "5z", False), ("pung", "6z", False)], win="7z", seat=2)
        self.assertEqual(s.items, {"all_honours": 10}, s)

    def test_thirteen_orphans(self):
        s = S("19m19p19s12345677z", win="7z")
        self.assertEqual(s.fan, 13)

    def test_nine_gates(self):
        s = S("11123456789995m", win="5m")
        self.assertEqual(s.items, {"nine_gates": 10}, s)

    def test_great_four_winds(self):
        s = S("55m", [("pung", "1z", False), ("pung", "2z", False),
                      ("pung", "3z", False), ("pung", "4z", False)], win="5m")
        self.assertEqual(s.items, {"great_four_winds": 13}, s)

    def test_pure_terminals(self):
        s = S("99s", [("pung", "1m", False), ("pung", "9m", False),
                      ("pung", "1p", False), ("pung", "9p", False)], win="9s")
        self.assertEqual(s.items, {"pure_terminals": 10}, s)

    def test_all_kongs(self):
        s = S("55m", [("kong", "2m", False), ("kong", "4p", False),
                      ("kong", "6s", True), ("kong", "8s", False)], win="5m")
        self.assertEqual(s.items, {"all_kongs": 13}, s)

    def test_heavenly(self):
        s = S("123m456p789s234s55p", win="5p", self_draw=True, heavenly=True)
        self.assertEqual(s.items, {"heavenly_hand": 13}, s)


class StandardItems(unittest.TestCase):
    def test_mixed_terminals_includes_all_pungs(self):
        s = S("99s", [("pung", "1m", False), ("pung", "9p", False),
                      ("pung", "4z", False), ("pung", "1s", False)], win="9s", seat=1)
        self.assertEqual(s.items, {"mixed_terminals": 4}, s)

    def test_all_concealed_pungs_self_draw(self):
        s = S("222444m666p888s55z", win="5z", self_draw=True)
        self.assertEqual(s.items, {"all_concealed_pungs": 8, "self_draw": 1}, s)

    def test_concealed_pungs_broken_by_discard_pung(self):
        s = S("222444m666p888s55s", win="8s")
        self.assertEqual(s.items, {"all_pungs": 3, "concealed_hand": 1}, s)

    def test_concealed_pungs_on_pair_wait_discard(self):
        s = S("222444m666p888s55s", win="5s")
        self.assertEqual(s.items, {"all_concealed_pungs": 8}, s)

    def test_double_wind_N1(self):
        s = S("123m456p789s11155z", [], win="5z", seat=0)
        self.assertEqual(s.items.get("seat_wind_pung"), 1)
        self.assertEqual(s.items.get("prevailing_wind_pung"), 1)

    def test_dragon_pung_per_pung(self):
        s = S("123m456p11s", [("pung", "5z", False), ("pung", "7z", False)], win="1s")
        self.assertEqual(s.items, {"dragon_pung": 2}, s)

    def test_concealed_kong_breaks_concealed(self):
        s = S("123m456p789s55p", [("kong", "3z", True)], win="5p", seat=0)
        self.assertNotIn("concealed_hand", s.items)

    def test_win_on_kong(self):
        s = S("123m456p789s55p", [("kong", "3z", False)], win="5p",
              self_draw=True, kong_chain=1)
        self.assertEqual(s.items.get("win_on_kong"), 2)
        self.assertNotIn("self_draw", s.items)

    def test_double_kong_win(self):
        s = S("123m456p55p", [("kong", "3z", False), ("kong", "9s", False)],
              win="5p", self_draw=True, kong_chain=2)
        self.assertEqual(s.items.get("double_kong_win"), 8)

    def test_last_tile_discard_and_self_draw(self):
        a = S("123m456p789s234s55p", win="5p", last_tile=True)
        b = S("123m456p789s234s55p", win="5p", last_tile=True, self_draw=True)
        self.assertEqual(b.fan - a.fan, 1)
        self.assertEqual(a.items.get("last_tile"), 1)

    def test_robbing_kong(self):
        s = S("123m456p789s234s55p", win="5p", robbing_kong=True)
        self.assertEqual(s.items.get("robbing_kong"), 1)

    def test_below_min_fan_rejected(self):
        s = S("123m456p789s234s55p", win="5p")
        # concealed + all chows = 2 fan, below 3
        self.assertEqual(s.fan, 2)
        self.assertFalse(is_legal_win(s, CFG_NF))


class Flowers(unittest.TestCase):
    H = "123m456p789s234s55p"

    def test_no_flowers(self):
        s = S(self.H, win="5p", cfg=CFG)
        self.assertEqual(s.items.get("no_flowers"), 1)

    def test_seat_flower(self):
        s = S(self.H, win="5p", cfg=CFG, seat=1, flowers=parse("2f3x"))
        self.assertEqual(s.items.get("seat_flower_0"), 1)
        self.assertNotIn("seat_flower_1", s.items)
        self.assertNotIn("no_flowers", s.items)

    def test_full_flower_set_replaces_seat_flower(self):
        s = S(self.H, win="5p", cfg=CFG, seat=0, flowers=parse("1234f1x"))
        self.assertEqual(s.items.get("full_flower_set_0"), 2)
        self.assertNotIn("seat_flower_0", s.items)
        self.assertEqual(s.items.get("seat_flower_1"), 1)


if __name__ == "__main__":
    unittest.main()


class KongHouseRule20261208(unittest.TestCase):
    """User's choice: a flat +1 fan per kong on top of normal scoring."""

    def test_flat_bonus_per_kong(self):
        on = copy.deepcopy(CFG_NF)
        on["house_rules"]["kong_fan"] = {"enabled": True, "fan": 1}
        melds = [("kong", "1z", False)]          # East kong, East seat, East round: 2 from winds
        off = S("123m123p123s55m", melds, win="5m", seat=0)
        s = S("123m123p123s55m", melds, win="5m", cfg=on, seat=0)
        self.assertEqual(off.items.get("seat_wind_pung", 0) + off.items.get("prevailing_wind_pung", 0), 2)
        self.assertNotIn("kongs", off.items)
        self.assertEqual(s.items["kongs"], 1)
        self.assertEqual(s.fan, off.fan + 1)