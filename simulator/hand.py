"""Hand decomposition, shanten, ukeire and target plans.

Counts are lists of 34 ints (concealed tiles only). Melds are tuples
(type, kind, concealed) with type in {'chow','pung','kong'}; for a chow
`kind` is its lowest tile.

Shanten convention: -1 complete, 0 tenpai (one tile from complete), etc.
Standard shanten = 8 - 2k - 2m - min(t, slots - m) - p, where k is the number
of declared melds, m concealed sets, t partial sets, p a pair used as the eye,
slots = 4 - k.
"""
from itertools import combinations

from tiles import N_KINDS

INF = 99
MODE_STD, MODE_PUNGS, MODE_CHOWS = 0, 1, 2

# --------------------------------------------------------------------------
# Per-suit option tables (memoised). Each entry is a Pareto set of (m, t, p).
# --------------------------------------------------------------------------

_memo = ({}, {}, {})
_EMPTY = ((0, 0, 0),)


def _pareto(opts):
    opts = set(opts)
    keep = []
    for a in opts:
        dominated = False
        for b in opts:
            if b != a and b[0] >= a[0] and b[1] >= a[1] and b[2] >= a[2]:
                dominated = True
                break
        if not dominated:
            keep.append(a)
    keep.sort(reverse=True)
    return tuple(keep)


def _suit_opts(tup, mode):
    memo = _memo[mode]
    r = memo.get(tup)
    if r is not None:
        return r
    i = 0
    while i < 9 and tup[i] == 0:
        i += 1
    if i == 9:
        memo[tup] = _EMPTY
        return _EMPTY
    c = list(tup)
    out = []

    def sub(delta_idx, dm, dt, dp):
        cc = c[:]
        for j in delta_idx:
            cc[j] -= 1
        for (m, t, p) in _suit_opts(tuple(cc), mode):
            if p + dp <= 1:
                out.append((m + dm, t + dt, p + dp))

    ci = c[i]
    if mode != MODE_CHOWS:
        if ci >= 3:
            sub((i, i, i), 1, 0, 0)
        if ci >= 2:
            sub((i, i), 0, 1, 0)       # pair as partial pung
    if ci >= 2:
        sub((i, i), 0, 0, 1)           # pair as eye
    if mode != MODE_PUNGS:
        if i <= 6 and c[i + 1] and c[i + 2]:
            sub((i, i + 1, i + 2), 1, 0, 0)
        if i <= 7 and c[i + 1]:
            sub((i, i + 1), 0, 1, 0)
        if i <= 6 and c[i + 2]:
            sub((i, i + 2), 0, 1, 0)
    sub((i,), 0, 0, 0)                 # isolated tile
    r = _pareto(out)
    memo[tup] = r
    return r


def _honor_opts(c, mode, skip):
    m = q = 0
    for k in range(27, 34):
        if k in skip:
            continue
        x = c[k]
        if x >= 3:
            if mode == MODE_CHOWS:
                q += 1                 # only usable as the eye
            else:
                m += 1
        elif x == 2:
            q += 1
    if mode == MODE_CHOWS:
        return ((0, 0, 1),) if q else _EMPTY
    if q:
        return ((m, q, 0), (m, q - 1, 1))
    return ((m, 0, 0),)


_merge_memo = {}
_best_memo = {}


def _merge(a, b):
    key = (a, b)
    r = _merge_memo.get(key)
    if r is not None:
        return r
    r = _merge_raw(a, b)
    _merge_memo[key] = r
    return r


def _merge_raw(a, b):
    out = []
    for (m1, t1, p1) in a:
        for (m2, t2, p2) in b:
            if p1 + p2 <= 1:
                out.append((m1 + m2, t1 + t2, p1 + p2))
    return _pareto(out) if len(out) > 1 else tuple(out)


FULL_MASK = (True, True, True, True)


def shanten_std(c, k=0, mode=MODE_STD, mask=FULL_MASK, forced=()):
    """Standard (four sets + pair) shanten, optionally restricted.
    mask: (suit0, suit1, suit2, honors) allowed flags; tiles outside the mask
    are treated as useless. forced: honor kinds that must end as a pung."""
    slots = 4 - k - len(forced)
    base = 8 - 2 * k
    for h in forced:
        x = c[h]
        base -= 2 if x >= 3 else (1 if x == 2 else (0 if x == 1 else -1))
    acc = _EMPTY
    for s in range(3):
        if mask[s]:
            o = s * 9
            tup = (c[o], c[o + 1], c[o + 2], c[o + 3], c[o + 4],
                   c[o + 5], c[o + 6], c[o + 7], c[o + 8])
            if any(tup):
                acc = _merge(acc, _suit_opts(tup, mode))
    if mask[3]:
        acc = _merge(acc, _honor_opts(c, mode, forced))
    key = (acc, slots)
    best = _best_memo.get(key)
    if best is None:
        best = -1
        for (m, t, p) in acc:
            mm = m if m < slots else slots
            free = slots - mm
            v = 2 * mm + (t if t < free else free) + p
            if v > best:
                best = v
        _best_memo[key] = best
    sh = base - best
    if not all(mask):
        # Every concealed tile must be usable at tenpai, so each tile outside
        # the target needs its own swap: at least 13 - 3k usable tiles must be
        # held (added 2026-12-07). Without this bound a flush with four
        # off-suit tiles and no suit tiles at all read 2 steps away instead
        # of 4, and the win chance for it came out as exactly zero.
        valid = sum(c[s * 9 + i] for s in range(3) if mask[s] for i in range(9))
        valid += sum(c[h] for h in range(27, 34) if mask[3] or h in forced)
        need = 13 - 3 * k - valid
        if need > sh:
            sh = need
    return sh


def shanten_seven_pairs(c, k=0):
    if k:
        return INF
    pairs = kinds = 0
    for x in c:
        if x:
            kinds += 1
            if x >= 2:
                pairs += 1
    return 6 - pairs + (7 - kinds if kinds < 7 else 0)


_ORPHANS = (0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33)


def shanten_orphans(c, k=0):
    if k:
        return INF
    distinct = 0
    pair = 0
    for t in _ORPHANS:
        if c[t]:
            distinct += 1
            if c[t] >= 2:
                pair = 1
    return 13 - distinct - pair


def shanten(c, k=0):
    """Best of standard, seven pairs, thirteen orphans."""
    s = shanten_std(c, k)
    if k == 0:
        s = min(s, shanten_seven_pairs(c), shanten_orphans(c))
    return s


def is_complete(c, k=0, seven_pairs=True):
    if shanten_std(c, k) == -1:
        return True
    if k == 0:
        if seven_pairs and shanten_seven_pairs(c) == -1:
            return True
        if shanten_orphans(c) == -1:
            return True
    return False


# --------------------------------------------------------------------------
# Relevant tiles (for ukeire and wait search)
# --------------------------------------------------------------------------

NEIGHBORS = []
for _k in range(N_KINDS):
    if _k >= 27:
        NEIGHBORS.append((_k,))
    else:
        _s, _r = divmod(_k, 9)
        NEIGHBORS.append(tuple(_s * 9 + r for r in range(max(0, _r - 2), min(8, _r + 2) + 1)))


def relevant_kinds(c):
    rel = set()
    for k in range(N_KINDS):
        if c[k]:
            rel.update(NEIGHBORS[k])
    return rel


def waits(c, k=0, seven_pairs=True):
    """Kinds that complete a 13-tile (concealed) hand. Ignores availability."""
    out = []
    cand = relevant_kinds(c)
    if k == 0:
        cand.update(_ORPHANS)
    for t in cand:
        if c[t] >= 4:
            continue
        c[t] += 1
        if is_complete(c, k, seven_pairs):
            out.append(t)
        c[t] -= 1
    out.sort()
    return out


def ukeire(c, k, fn, unseen, base=None):
    """Number of unseen tiles that reduce fn(c) for a 13-tile hand.
    fn(counts) -> shanten; unseen[t] = copies not visible to this player."""
    if base is None:
        base = fn(c)
    total = 0
    for t in relevant_kinds(c):
        if unseen[t] <= 0:
            continue
        c[t] += 1
        if fn(c) < base:
            total += unseen[t]
        c[t] -= 1
    return total


# --------------------------------------------------------------------------
# Decomposition (for scoring)
# --------------------------------------------------------------------------

def decompositions(c):
    """All ways to split concealed counts (3n+2 tiles) into sets and one pair.
    Returns list of (pair_kind, [('pung'|'chow', kind), ...])."""
    out = []
    cc = list(c)

    def rec(sets, pair):
        i = 0
        while i < N_KINDS and cc[i] == 0:
            i += 1
        if i == N_KINDS:
            if pair is not None:
                out.append((pair, list(sets)))
            return
        if pair is None and cc[i] >= 2:
            cc[i] -= 2
            rec(sets, i)
            cc[i] += 2
        if cc[i] >= 3:
            cc[i] -= 3
            sets.append(("pung", i))
            rec(sets, pair)
            sets.pop()
            cc[i] += 3
        if i < 27 and i % 9 <= 6 and cc[i + 1] and cc[i + 2]:
            cc[i] -= 1
            cc[i + 1] -= 1
            cc[i + 2] -= 1
            sets.append(("chow", i))
            rec(sets, pair)
            sets.pop()
            cc[i] += 1
            cc[i + 1] += 1
            cc[i + 2] += 1

    rec([], None)
    return out


# --------------------------------------------------------------------------
# Target plans (for the target-aware bot)
# --------------------------------------------------------------------------

class Plan:
    """A target shape with a guaranteed fan on any win that follows it.

    mask:  (suit0, suit1, suit2, honors) allowed flags.
    kinds: optional frozenset of allowed tile kinds (finer than mask).
    kind:  'std', 'seven_pairs' or 'orphans'.
    family: grouping used for calibration and reporting."""
    __slots__ = ("name", "mask", "mode", "forced", "concealed", "fan", "kind",
                 "kinds", "family")

    def __init__(self, name, fan, mask=FULL_MASK, mode=MODE_STD, forced=(),
                 concealed=False, kind="std", kinds=None, family=None):
        self.name = name
        self.fan = fan
        self.mask = mask
        self.mode = mode
        self.forced = tuple(forced)
        self.concealed = concealed or kind in ("seven_pairs", "orphans")
        self.kind = kind
        self.kinds = kinds
        self.family = family or _family_of(name)

    def allows_kind(self, t):
        if t in self.forced:
            return True
        if self.kinds is not None and t not in self.kinds:
            return False
        return self.mask[t // 9 if t < 27 else 3]

    def allows_meld(self, mtype, kind):
        if self.concealed:
            return False
        if mtype == "chow":
            if self.mode == MODE_PUNGS:
                return False
            return all(self.allows_kind(x) for x in (kind, kind + 1, kind + 2))
        if self.mode == MODE_CHOWS:
            return False
        return self.allows_kind(kind)

    def shanten(self, c, melds):
        if self.kind == "seven_pairs":
            return shanten_seven_pairs(c, len(melds))
        if self.kind == "orphans":
            return shanten_orphans(c, len(melds))
        forced = self.forced
        for (mt, kd, conc) in melds:
            if self.concealed:          # any meld, incl. concealed kong, breaks it
                return INF
            if mt == "chow":
                if self.mode == MODE_PUNGS or not self.allows_kind(kd):
                    return INF
            else:
                if self.mode == MODE_CHOWS or not self.allows_kind(kd):
                    return INF
                if kd in forced:
                    forced = tuple(h for h in forced if h != kd)
        if self.kinds is not None:
            ks = self.kinds
            c = [c[k] if k in ks else 0 for k in range(N_KINDS)]
        return shanten_std(c, len(melds), self.mode, self.mask, forced)

    def __repr__(self):
        return "Plan(%s,%d)" % (self.name, self.fan)


def _family_of(name):
    for prefix, fam in (("seven_pairs", "seven_pairs"), ("orphans", "thirteen_orphans"),
                        ("half_flush", "half_flush"), ("full_flush", "full_flush"),
                        ("all_pungs", "all_pungs"), ("mixed_terminals", "mixed_terminals"),
                        ("jade", "jade_dragon"), ("void_conc_allchows", "cheap_concealed"),
                        ("void_conc_val", "cheap_concealed"), ("conc_val", "cheap_concealed"),
                        ("val3", "dragons_winds"), ("val2", "value_pungs"),
                        ("void_val", "value_pungs"), ("val_", "value_pungs")):
        if name.startswith(prefix):
            return fam
    return "other"


SEVEN_PAIRS_PLAN = Plan("seven_pairs", 4, kind="seven_pairs")


def _void_mask(s):
    m = [True, True, True, True]
    m[s] = False
    return tuple(m)


def _suit_mask(s, honors):
    m = [False, False, False, honors]
    m[s] = True
    return tuple(m)


STATIC_PLANS = (
    [Plan("half_flush_%d" % s, 3, _suit_mask(s, True)) for s in range(3)]
    + [Plan("full_flush_%d" % s, 7, _suit_mask(s, False)) for s in range(3)]
    + [Plan("all_pungs", 3, mode=MODE_PUNGS)]
    + [Plan("void_conc_allchows_%d" % s, 3, _void_mask(s), MODE_CHOWS, concealed=True)
       for s in range(3)]
)


def value_honors(seat_wind, prevailing_wind):
    """{honor kind: fan from its pung} for the given seat."""
    v = {31: 1, 32: 1, 33: 1}
    v[seat_wind] = v.get(seat_wind, 0) + 1
    v[prevailing_wind] = v.get(prevailing_wind, 0) + 1
    return v


def standard_plans(c, melds, seat_wind, prevailing_wind):
    """Plans whose wins are guaranteed >= 3 fan (excluding self-draw luck).
    Value-pung plans are generated only for honors already held as a pair or
    better (or melded), which keeps the list short."""
    plans = list(STATIC_PLANS)
    vals = value_honors(seat_wind, prevailing_wind)
    melded = {kd for (mt, kd, _) in melds if mt != "chow"}
    live = [h for h in sorted(vals) if c[h] >= 2 or h in melded]
    for h in live:
        f1 = vals[h]
        for s in range(3):
            plans.append(Plan("void_conc_val_%d_%d" % (s, h), 2 + f1,
                              _void_mask(s), forced=(h,), concealed=True))
            if 1 + f1 >= 3:
                plans.append(Plan("void_val_%d_%d" % (s, h), 1 + f1,
                                  _void_mask(s), forced=(h,)))
        if 1 + f1 >= 3:
            plans.append(Plan("conc_val_%d" % h, 1 + f1, forced=(h,), concealed=True))
        if f1 >= 3:
            plans.append(Plan("val_%d" % h, f1, forced=(h,)))
    for h, h2 in combinations(live, 2):
        f2 = vals[h] + vals[h2]
        if f2 >= 3:
            plans.append(Plan("val2_%d_%d" % (h, h2), f2, forced=(h, h2)))
        else:
            plans.append(Plan("conc_val2_%d_%d" % (h, h2), f2 + 1,
                              forced=(h, h2), concealed=True))
            for s in range(3):
                plans.append(Plan("void_val2_%d_%d_%d" % (s, h, h2), f2 + 1,
                                  _void_mask(s), forced=(h, h2)))
    for trio in combinations(live, 3):
        plans.append(Plan("val3_%d_%d_%d" % trio, sum(vals[x] for x in trio),
                          forced=trio))
    return plans


# --------------------------------------------------------------------------
# Full menu for the adaptive bot: every route that reaches 3 fan, plus the
# larger hands a lucky deal can make the likeliest win.
# --------------------------------------------------------------------------

_TERM_HONORS = frozenset([0, 8, 9, 17, 18, 26] + list(range(27, 34)))
ORPHANS_PLAN = Plan("orphans", 13, kind="orphans")
MIXED_TERMINALS_PLAN = Plan("mixed_terminals", 4, mode=MODE_PUNGS, kinds=_TERM_HONORS)
JADE_PLANS = [
    Plan("jade_%s" % nm, 10, mask=_suit_mask(s, False), forced=(d,),
         kinds=frozenset(list(range(s * 9, s * 9 + 9)) + [d]))
    for nm, s, d in (("jade", 2, 32), ("ruby", 0, 31), ("pearl", 1, 33))
]


# Generic standard hands with no guaranteed pattern fan. The estimator tops
# their fan up with the player's flower fan and applies a legality share for
# the fan still missing (self-draw, value pungs and the like may supply it);
# at tenpai legality is checked exactly against the scorer.
GENERIC_PLANS = [
    Plan("std_any", 0, family="standard_open"),
    Plan("conc_any", 1, concealed=True, family="standard_concealed"),
    Plan("conc_allchows", 2, mode=MODE_CHOWS, concealed=True, family="all_chows_concealed"),
]


def full_menu(c, melds, seat_wind, prevailing_wind, seven_pairs=True):
    """standard_plans + generic standard hands + seven pairs + thirteen
    orphans + mixed terminals + jade/ruby/pearl. Concealed-only shapes are
    dropped once a meld exists."""
    plans = standard_plans(c, melds, seat_wind, prevailing_wind)
    plans += GENERIC_PLANS + [MIXED_TERMINALS_PLAN] + JADE_PLANS
    if not melds:
        if seven_pairs:
            plans.append(SEVEN_PAIRS_PLAN)
        plans.append(ORPHANS_PLAN)
    return plans
