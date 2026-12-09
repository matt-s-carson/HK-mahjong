"""Deal rotation (config `deal_rotation`)."""
import unittest
from types import SimpleNamespace

from game_sim import deal_passes
from tests.test_ev import CFG


class DealRotation(unittest.TestCase):
    def test_every_hand_is_current_rule(self):
        self.assertEqual(CFG["deal_rotation"], "every_hand")
        for r in (SimpleNamespace(outcome="win", winner=0), SimpleNamespace(outcome="win", winner=2),
                  SimpleNamespace(outcome="wall", winner=None)):
            self.assertTrue(deal_passes(r, CFG))

    def test_dealer_keeps_when_key_missing(self):
        old = {k: v for k, v in CFG.items() if k != "deal_rotation"}
        self.assertFalse(deal_passes(SimpleNamespace(outcome="win", winner=0), old))
        self.assertFalse(deal_passes(SimpleNamespace(outcome="wall", winner=None), old))
        self.assertTrue(deal_passes(SimpleNamespace(outcome="win", winner=3), old))

    def test_unknown_value_refused(self):
        with self.assertRaises(ValueError):
            deal_passes(SimpleNamespace(outcome="wall", winner=None), dict(CFG, deal_rotation="sometimes"))


if __name__ == "__main__":
    unittest.main()
