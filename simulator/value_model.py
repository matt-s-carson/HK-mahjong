"""V: expected points collected if the hand is won pursuing a target.

At tenpai V is exact: every live winning tile is scored as a discard win and
as a self-draw, weighted by unseen copies and by the relative chance of each
route (a self-draw uses one draw per turn; a discard win can come from three
opponents, discounted by `discard_bias`; this gives the ~32% self-draw share
seen in play). Before tenpai V comes from a fitted table keyed by target
family, guaranteed fan and distance, falling back to priors: the baseline
run's points per win by family, or V0 from the guaranteed fan.
"""
import json
import os

from hand import is_complete, relevant_kinds
from payouts import base_points, winner_take
from scoring import Ctx, score

ORPHANS = {0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33}

# Baseline (win-maximising, 10,000 hands) points collected per win by family.
FAMILY_ANCHOR = {
    "cheap_concealed": 54, "all_chows_concealed": 54, "standard_concealed": 54,
    "standard_open": 54, "value_pungs": 65, "dragons_winds": 65,
    "half_flush": 98, "seven_pairs": 115, "all_pungs": 131, "full_flush": 302,
}


LOSS_SHRINK = 300          # decisions' worth of weight on the parent cell


def loss_key(family, turns):
    from estimator import stage_of
    return "%s|T%d" % (family, stage_of(turns))


class ValueModel:
    def __init__(self, cfg, table_path=None):
        self.cfg = cfg
        bias = cfg["adaptive"]["discard_bias"]
        self.w_ron = 3.0 * bias           # relative weight of discard wins per tile
        self.s = 1.0 / (1.0 + self.w_ron)  # self-draw share
        self.min_fan = cfg["table"]["min_fan"]
        self.table = {}
        self.L = None          # fitted payment per non-winner, if the table has one
        self.loss_tab = {}     # fitted loss per unit of P_opp by family and distance
        if table_path and os.path.exists(table_path):
            with open(table_path) as fh:
                data = json.load(fh)
            self.table = data.get("table", {})
            self.L = data.get("L")
            self.loss_tab = data.get("loss", {})
        self._ctx = None
        self._cache = {}

    # ------------------------------------------------------------ priors
    def v0(self, g):
        g = max(g, self.min_fan)
        return (1 - self.s) * winner_take(False, self.cfg) * base_points(g, self.cfg) + \
            self.s * winner_take(True, self.cfg) * base_points(g + 1, self.cfg)

    def guaranteed_fan(self, plan, ctx):
        return plan.fan + ctx.flower_fan

    def prior(self, plan, g):
        return max(FAMILY_ANCHOR.get(plan.family, 0), self.v0(g))

    # ------------------------------------------------------------- exact
    def exact(self, c, melds, ctx):
        """Exact V for a tenpai 13-tile hand, or None if no legal live wait."""
        # Hold the context itself, not its id(): a freed context's id can be
        # reused by the next one, which served stale values (found 2026-12-04).
        if self._ctx is not ctx:
            self._ctx, self._cache = ctx, {}
        key = (tuple(c), tuple(melds))
        if key in self._cache:
            return self._cache[key]
        k = len(melds)
        sp = self.cfg["house_rules"]["seven_pairs"].get("enabled", True)
        num = den = 0.0
        for t in relevant_kinds(c) | ORPHANS:
            u = ctx.unseen[t]
            if u <= 0 or c[t] >= 4:
                continue
            c[t] += 1
            if is_complete(c, k, sp):
                for self_draw, w in ((True, 1.0), (False, self.w_ron)):
                    s = score(c, melds, Ctx(t, self_draw, ctx.seat, ctx.prevailing,
                                            ctx.flowers), self.cfg)
                    if s is not None and s.fan >= self.min_fan:
                        pay = winner_take(self_draw, self.cfg) * base_points(s.fan, self.cfg)
                        num += u * w * pay
                        den += u * w
            c[t] -= 1
        v = num / den if den else None
        self._cache[key] = v
        return v

    # ------------------------------------------------------------ public
    def loss(self, plan, turns, fallback):
        """Points expected to be paid per unit of P_opp while pursuing this
        target, by family and stage of the hand (ev_sim.fit_loss, 2026-12-07).
        P_opp runs low, and what an opponent's win costs depends on the
        target. Keyed by stage (turns left), not distance: distance cells made
        late, near-ready decisions look costly, which rewarded staying further
        from ready. Cells shrink toward the family, the family toward all."""
        if not self.loss_tab:
            return fallback
        allc = self.loss_tab.get("ALL")
        base = fallback if allc is None else allc[0]
        fam = self.loss_tab.get("%s|*" % plan.family)
        if fam is not None:
            base = (fam[1] * fam[0] + LOSS_SHRINK * base) / (fam[1] + LOSS_SHRINK)
        cell = self.loss_tab.get(loss_key(plan.family, turns))
        if cell is None:
            return base
        return (cell[1] * cell[0] + LOSS_SHRINK * base) / (cell[1] + LOSS_SHRINK)

    def value(self, plan, c, melds, ctx, dist):
        if dist == 0:
            v = self.exact(c, melds, ctx)
            if v is not None:
                return v
        g = self.guaranteed_fan(plan, ctx)
        pr = self.prior(plan, g)
        if not self.table:
            return pr
        fam = self.table.get("%s|*" % plan.family)
        base = pr if fam is None else (fam[1] * fam[0] + 30 * pr) / (fam[1] + 30)
        cell = self.table.get("%s|%d|%d" % (plan.family, min(g, 7), min(dist, 6)))
        if cell is None:
            return base
        mean, n = cell
        return (n * mean + 30 * base) / (n + 30)
