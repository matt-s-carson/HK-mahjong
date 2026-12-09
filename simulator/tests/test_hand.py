"""Decomposition / shanten / ukeire tests, including a brute-force check of
shanten against direct search on random near-complete hands (Section 8)."""
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from hand import (shanten, shanten_std, shanten_seven_pairs, shanten_orphans,
                  decompositions, waits, ukeire, standard_plans, Plan,
                  SEVEN_PAIRS_PLAN, MODE_PUNGS, MODE_CHOWS)
from tiles import parse, counts_of


def C(s):
    return counts_of(parse(s))


def bf_complete(c):
    """Independent completeness test: explicit decomposition search, seven
    distinct pairs, or thirteen orphans."""
    if sum(c) != 14:
        return False
    if decompositions(c):
        return True
    if sum(1 for x in c if x == 2) == 7:
        return True
    orph = [0, 8, 9, 17, 18, 26] + list(range(27, 34))
    if all(c[k] >= 1 for k in orph) and sum(c[k] for k in orph) == 14:
        return True
    return False


def bf_tenpai(c13):
    for t in range(34):
        if c13[t] < 4:
            c13[t] += 1
            ok = bf_complete(c13)
            c13[t] -= 1
            if ok:
                return True
    return False


def bf_shanten_le1(c13):
    """Brute force: 0 if tenpai, 1 if some draw+discard reaches tenpai,
    otherwise 2 (meaning >= 2)."""
    if bf_tenpai(c13):
        return 0
    for t in range(34):
        if c13[t] >= 4:
            continue
        c13[t] += 1
        for d in range(34):
            if c13[d] and d != t:
                c13[d] -= 1
                ok = bf_tenpai(c13)
                c13[d] += 1
                if ok:
                    c13[t] -= 1
                    return 1
        c13[t] -= 1
    return 2


def random_complete(rng):
    while True:
        c = [0] * 34
        for _ in range(4):
            if rng.random() < 0.5:
                k = rng.randrange(34)
                c[k] += 3
            else:
                s = rng.randrange(3)
                r = rng.randrange(7)
                for i in range(3):
                    c[s * 9 + r + i] += 1
        c[rng.randrange(34)] += 2
        if max(c) <= 4:
            return c


class ShantenBasics(unittest.TestCase):
    def test_complete(self):
        self.assertEqual(shanten_std(C("123m456p789s11z222z")), -1)

    def test_tenpai(self):
        self.assertEqual(shanten_std(C("123m456p789s11z22z")), 0)

    def test_seven_pairs(self):
        self.assertEqual(shanten_seven_pairs(C("1122m3344p5566s7z")), 0)
        # four of a kind is one pair, not two: needs 7z + a new pair
        self.assertEqual(shanten_seven_pairs(C("1111m3344p5566s7z")), 2)

    def test_orphans(self):
        self.assertEqual(shanten_orphans(C("19m19p19s1234567z")), 0)

    def test_nine_gates_waits(self):
        self.assertEqual(waits(C("1112345678999m")), list(range(9)))

    def test_melds_reduce_slots(self):
        self.assertEqual(shanten_std(C("123m45p11s"), k=2), 0)
        self.assertEqual(shanten_std(C("55p"), k=4), -1)

    def test_decompositions_count(self):
        self.assertGreaterEqual(len(decompositions(C("11122233344455m"))), 3)

    def test_ukeire_simple(self):
        c = C("123m456p789s11z22z")     # shanpon wait on 1z / 2z
        unseen = [4] * 34
        for k in range(34):
            unseen[k] -= c[k]
        u = ukeire(c, 0, lambda x: shanten(x, 0), unseen)
        self.assertEqual(u, 2 + 2)


class ShantenBruteForce(unittest.TestCase):
    def test_against_brute_force(self):
        rng = random.Random(7)
        n = 0
        for i in range(250):
            c = random_complete(rng)
            for _ in range(rng.choice((1, 2, 2, 3))):
                # remove one tile, add another
                ks = [k for k in range(34) if c[k]]
                c[rng.choice(ks)] -= 1
                while True:
                    t = rng.randrange(34)
                    if c[t] < 4:
                        c[t] += 1
                        break
            ks = [k for k in range(34) if c[k]]
            c[rng.choice(ks)] -= 1          # 13 tiles
            bf = bf_shanten_le1(c)
            fs = shanten(c, 0)
            if bf <= 1:
                self.assertEqual(fs, bf, (c, fs, bf))
            else:
                self.assertGreaterEqual(fs, 2, (c, fs, bf))
            n += 1
        self.assertEqual(n, 250)

    def test_complete_14_agrees(self):
        rng = random.Random(11)
        for _ in range(300):
            c = random_complete(rng)
            self.assertTrue(bf_complete(c))
            self.assertEqual(shanten(c, 0), -1)
            ks = [k for k in range(34) if c[k]]
            c[rng.choice(ks)] -= 1
            t = rng.randrange(34)
            if c[t] < 4:
                c[t] += 1
                self.assertEqual(shanten(c, 0) == -1, bf_complete(c))


class Plans(unittest.TestCase):
    def test_half_flush_plan(self):
        c = C("123456789m11z22z5p")
        hf = [p for p in standard_plans(c, [], 27, 27) if p.name == "half_flush_0"][0]
        self.assertEqual(hf.shanten(c, []), 0)

    def test_all_pungs_plan(self):
        ap = Plan("ap", 3, mode=MODE_PUNGS)
        self.assertEqual(ap.shanten(C("111m222p333s44z55z"), []), 0)
        self.assertEqual(ap.shanten(C("123m456p789s11z22z"), []), 6 + 0 - 0 + 0)

    def test_chows_plan_rejects_pungs(self):
        ch = Plan("ch", 3, mode=MODE_CHOWS, concealed=True)
        self.assertEqual(ch.shanten(C("123m456p789s11z22z"), []), 1)
        self.assertGreaterEqual(ch.shanten(C("111m"), [("pung", 5, False)]), 99)

    def test_forced_value_pung(self):
        from hand import FULL_MASK
        p = Plan("v", 3, forced=(31,))
        self.assertEqual(p.shanten(C("123m456p789s555z1z"), []), 0)
        self.assertEqual(p.shanten(C("123m456p789s55z11z"), []), 0)
        self.assertEqual(p.shanten(C("123m456p789s11z22z"), []), 2)

    def test_seven_pairs_plan_no_melds(self):
        self.assertGreaterEqual(SEVEN_PAIRS_PLAN.shanten(C("1122m"), [("pung", 5, False)]), 99)


if __name__ == "__main__":
    unittest.main()
