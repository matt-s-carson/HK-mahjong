"""EV-maximising bot: scores each target by expected net points for the hand,

    EV = P_win x V - P_opp x L

P_win: calibrated chance this bot wins pursuing the target (estimator plus an
       EV-specific correction table).
V:     expected points collected if it wins on that target (value_model.py).
P_opp: chance an opponent wins first (estimator's turn-by-turn chain).
L:     loss per unit of P_opp, by target family and distance (value_model.loss,
       fitted as ev_sim.fit_loss since 2026-12-07; slow flushes pay more).
       Before that one L for all targets: expected payment per non-winner when an opponent wins. Fitted with the
       V table from the calibration passes (about 59 points since bigger hands
       became common); config ev.L (22.9, from the old baseline run) is only the
       fallback when the table has none. Until 2026-12-07 the stale 22.9 was
       used, which undercounted losses about 2.5 times and made slow long shots
       look better than they are.

Everything else is the adaptive bot: same menu, re-scored after every draw,
same claim/kong/discard loops, always takes a legal win, no defence. The
hysteresis bonus applies to EV + L (shifted so it is non-negative).

alpha != 1 gives the gambler setting, EV = P_win x V^alpha - P_opp x L (alpha
1.5 by decision); it reuses the EV-A correction tables.
"""
from bots.adaptive_bot import AdaptiveBot
from estimator import TurnContext
from hand import INF


class EVBot(AdaptiveBot):
    tier = 5

    def __init__(self, rng, cfg, estimator, value_model, log_calibration=False, alpha=1.0):
        super().__init__(rng, cfg, estimator, log_calibration)
        ev = cfg["ev"]
        self.vm = value_model
        self.L = value_model.L if getattr(value_model, "L", None) else ev["L"]
        self.alpha = alpha           # 1.0 = EV bot; 1.5 = gambler (P x V^1.5 - P_opp x L)
        self.prune = ev.get("prune_distance", self.prune)
        self.m_rel = ev.get("switch_margin_rel", self.m_rel)
        self.m_abs_pts = ev.get("switch_margin_points", 0.5)
        self.multi_target = bool(ev.get("multi_target", False))   # score backups too (off by default)
        self.upgrades = 0
        self.downgrades = 0
        self._plan = None
        self.vlog = []           # (family, g bucket, distance, predicted V, P_opp) per discard

    def _evaluate(self, c, melds, plans, ctx, lo=None):
        dists = [(pl.shanten(c, melds), pl) for pl in plans]
        own = min((d for d, _ in dists), default=INF)
        if own >= INF:
            return (0.0, 0.0, INF, 0, None, 0.0)
        lo = own if lo is None else lo
        best = None
        total = 0.0
        seen = [] if self.multi_target else None
        for d, pl in dists:
            if d > lo + self.prune:
                continue
            raw, p_opp = self.est.raw_full(pl, c, melds, ctx, d)
            p = self.est.calibrated(raw, pl, ctx.turns, d)
            v = self.vm.value(pl, c, melds, ctx, d)
            vv = v if self.alpha == 1.0 else v ** self.alpha
            total += p * vv
            if seen is not None:
                seen.append((p, self.est.blend_group(pl.name, pl.family), p * vv, pl))
            u = p * vv - p_opp * self.vm.loss(pl, ctx.turns, self.L) + self.L   # +L: shift only
            sc = u * (1 + self.m_rel) + self.m_abs_pts if pl.name == self.target else u
            key = (sc, -d, pl.fan)
            if best is None or key > best[0]:
                best = (key, p, d, pl, p * vv)
        (sc, _, fan), p, d, pl, gain = best
        if seen is not None:
            # Multi-target option (2026-12-08, hkmj-bots.js): add the extra win
            # chance the backups give, valued at their win-weighted mean payout
            # (weight 1 fits self-play best: app/tools/blend-value-fit.js).
            others = [x for x in seen if x[3] is not pl]
            sp = sum(x[0] for x in others)
            sg = sum(x[2] for x in others)
            p_any = self.est.any_target(p, self.est.blend_group(pl.name, pl.family), [(x[0], x[1]) for x in others], ctx.turns)
            sc += (p_any - p) * (sg / sp if sp > 0 else 0.0)
        return (sc, p, d, fan, pl, total - gain)      # last: backup (tie-break only)

    def _claim_margin(self):
        return self.m_abs_pts

    def _set_target(self, plan, p):
        old = self._plan
        super()._set_target(plan, p)
        if old is not None and plan is not None and plan.name != old.name:
            vo, vn = self.vm.prior(old, old.fan), self.vm.prior(plan, plan.fan)
            if vn > vo * 1.05:
                self.upgrades += 1
            elif vn < vo / 1.05:
                self.downgrades += 1
        self._plan = plan

    def decide_discard(self, state, seat):
        d = super().decide_discard(state, seat)
        if self.log_calibration and self._plan is not None:
            p = state.players[seat]
            cc = list(p.counts)
            cc[d] -= 1
            ctx = TurnContext(state, seat)
            dist = self._plan.shanten(cc, p.melds)
            g = self.vm.guaranteed_fan(self._plan, ctx)
            v = self.vm.value(self._plan, cc, p.melds, ctx, dist)
            p_opp = self.est.raw_full(self._plan, cc, p.melds, ctx, dist)[1] if dist < INF else 1.0
            self.vlog.append((self._plan.family, min(g, 7), min(dist, 6), v, p_opp))
        return d
