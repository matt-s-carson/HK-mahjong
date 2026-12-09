"""Tier 3: target-aware.

Each discard is scored by the distance (shanten) to the nearest plan in the
bot's plan set, where every plan guarantees >= 3 fan on any win that follows
it (Section 9). Plans are rebuilt from the hand after every draw, so the
target is re-evaluated continuously.

mode 'A'     : seven pairs only (focal Target A). Never calls.
mode 'B'     : standard-hand plans that reach 3 fan (focal Target B).
               Ties broken by ukeire, not by fan (minimum-fan target).
mode 'adapt' : B plans plus seven pairs; ties broken by higher fan, then
               ukeire ("highest target that still reaches 3 fan"). Baseline.

Safety: when an opponent looks close to winning (3+ exposed sets, or 2+ late
in the wall), discards with equal distance are ranked by safety before
ukeire; with 3+ sets exposed and own distance >= 2 the bot folds to the
safest tile. HK has no furiten, so safety is a proxy: fewer unseen copies and
tiles the threatening player has discarded are treated as safer.
"""
from hand import (SEVEN_PAIRS_PLAN, standard_plans, ukeire, INF,
                  shanten_seven_pairs)

THREAT_LATE_WALL = 40


class TargetBot:
    tier = 3

    def __init__(self, rng, mode="adapt", safety=True):
        self.rng = rng
        self.mode = mode
        self.safety = safety

    # ---------------------------------------------------------------- plans
    def plans(self, state, seat):
        p = state.players[seat]
        if self.mode == "A":
            return [SEVEN_PAIRS_PLAN]
        ps = standard_plans(p.counts, p.melds, 27 + seat, state.prevailing)
        if self.mode == "adapt" and not p.melds:
            ps.append(SEVEN_PAIRS_PLAN)
        return ps

    @staticmethod
    def _dist(plans, c, melds):
        best, bp = INF, []
        for pl in plans:
            s = pl.shanten(c, melds)
            if s < best:
                best, bp = s, [pl]
            elif s == best:
                bp.append(pl)
        return best, bp

    def _prune(self, plans, c, melds):
        vals = [(pl.shanten(c, melds), pl) for pl in plans]
        lo = min(v for v, _ in vals)
        if lo >= INF:
            return [], INF
        return [pl for v, pl in vals if v <= lo + 1], lo

    # --------------------------------------------------------------- threat
    def _threats(self, state, seat):
        out = []
        late = state.remaining() < THREAT_LATE_WALL
        for o in range(4):
            if o == seat:
                continue
            n = len(state.players[o].melds)
            if n >= 3 or (n >= 2 and late):
                out.append(o)
        return out

    def _safety(self, state, d, unseen, threats):
        s = -unseen[d]
        for o in threats:
            if d in state.players[o].discards:
                s += 2
        return s

    # -------------------------------------------------------------- discard
    def decide_discard(self, state, seat):
        p = state.players[seat]
        c, melds = p.counts, p.melds
        plans, _ = self._prune(self.plans(state, seat), c, melds)
        cands = [d for d in range(34) if c[d]]
        if not plans:
            return self.rng.choice(cands)
        rows = []
        for d in cands:
            c[d] -= 1
            s, bp = self._dist(plans, c, melds)
            c[d] += 1
            fan = max(pl.fan for pl in bp) if bp else 0
            rows.append([d, s, fan, bp])
        threats = self._threats(state, seat) if self.safety else []
        unseen = state.unseen(seat) if (threats or len(rows) > 1) else None
        best_s = min(r[1] for r in rows)
        if threats and best_s >= 2 and any(len(state.players[o].melds) >= 3
                                           for o in threats):
            top = max(self._safety(state, r[0], unseen, threats) for r in rows)
            pool = [r[0] for r in rows
                    if self._safety(state, r[0], unseen, threats) == top]
            return pool[0] if len(pool) == 1 else self.rng.choice(pool)
        rows = [r for r in rows if r[1] == best_s]
        if self.mode == "adapt" and len(rows) > 1:
            top = max(r[2] for r in rows)
            rows = [r for r in rows if r[2] == top]
        if threats and len(rows) > 1:
            sv = [self._safety(state, r[0], unseen, threats) for r in rows]
            top = max(sv)
            rows = [r for r, v in zip(rows, sv) if v == top]
        if len(rows) > 1:
            uks = []
            for r in rows:
                d, s, _, bp = r
                bp = bp[:3]
                fn = (lambda cc, bp=bp: min(pl.shanten(cc, melds) for pl in bp))
                c[d] -= 1
                uks.append(ukeire(c, len(melds), fn, unseen, s))
                c[d] += 1
            top = max(uks)
            rows = [r for r, u in zip(rows, uks) if u == top]
        if len(rows) == 1:
            return rows[0][0]
        return self.rng.choice([r[0] for r in rows])

    # ---------------------------------------------------------------- calls
    def _best_after_discard(self, plans, c, melds):
        best = INF
        for d in range(34):
            if c[d]:
                c[d] -= 1
                s, _ = self._dist(plans, c, melds)
                c[d] += 1
                if s < best:
                    best = s
        return best

    def decide_call(self, state, seat, discard, options):
        if self.mode == "A":
            return None
        p = state.players[seat]
        c, melds = p.counts, p.melds
        plans = self.plans(state, seat)
        cur, _ = self._dist(plans, c, melds)
        if cur >= INF:
            return None
        if "kong" in options:
            newm = melds + [("kong", discard, False)]
            ok = [pl for pl in plans if pl.allows_meld("kong", discard)]
            if ok:
                c[discard] -= 3
                s, _ = self._dist(ok, c, newm)
                c[discard] += 3
                if s <= cur:
                    return "kong"
        best, choice = cur, None
        for opt in options:
            if opt == "kong":
                continue
            if opt == "pung":
                mt, kd, take = "pung", discard, [discard, discard]
            else:
                low = opt[1]
                mt, kd = "chow", low
                take = [x for x in range(low, low + 3) if x != discard]
            ok = [pl for pl in plans if pl.allows_meld(mt, kd)]
            if not ok:
                continue
            for x in take:
                c[x] -= 1
            s = self._best_after_discard(ok, c, melds + [(mt, kd, False)])
            for x in take:
                c[x] += 1
            if s < best:
                best, choice = s, opt
        return choice

    def decide_kong(self, state, seat, options):
        if self.mode == "A":
            return None
        p = state.players[seat]
        c, melds = p.counts, p.melds
        plans = self.plans(state, seat)
        cur = self._best_after_discard(plans, c, melds)
        for (kind, t) in options:
            if kind == "concealed":
                c[t] -= 4
                s, _ = self._dist(plans, c, melds + [("kong", t, True)])
                c[t] += 4
            else:
                newm = [("kong", t, False) if m == ("pung", t, False) else m
                        for m in melds]
                c[t] -= 1
                s, _ = self._dist(plans, c, newm)
                c[t] += 1
            if s <= cur:
                return (kind, t)
        return None

    def decide_win(self, state, seat, score):
        return True
