"""Adaptive bot: pursues whichever target hand gives the best estimated chance
of winning the round, re-evaluated after every draw.

Decisions
  discard : for each candidate discard, score every target on the menu with
            the estimator; keep the discard whose best target has the highest
            win chance (ties: shorter distance, then higher fan). The current
            target gets a hysteresis bonus so the bot switches only when a new
            target is clearly better.
  safety  : if an opponent's public information suggests a high-fan hand and
            they look close, tiles that would feed it are withheld, even when
            that costs the bot its own best line.
  claims  : claim only if the best win chance after claiming beats passing.
  kongs   : declare if the win chance does not fall.
  win     : always take a legal win.

Logged per bot: target at the deal, target at the end, number of switches,
safety triggers and sacrifices, and (optionally) calibration records.
"""
from estimator import Estimator, TurnContext, stage_of
from hand import INF, full_menu
from safety import threats


class AdaptiveBot:
    tier = 4

    def __init__(self, rng, cfg, estimator=None, log_calibration=False):
        self.rng = rng
        self.cfg = cfg
        self.est = estimator or Estimator(cfg)
        ad = cfg["adaptive"]
        self.prune = ad["prune_distance"]
        self.m_rel = ad["switch_margin_rel"]
        self.m_abs = ad["switch_margin_abs"]
        self.seven_pairs = cfg["house_rules"]["seven_pairs"].get("enabled", True)
        self.target = None
        self.target_family = None
        self.target_at_deal = None
        self.switches = 0
        self.safety_triggers = 0
        self.sacrifices = 0
        self.sac_averted = 0         # diagnostics: withheld tile was a threat's winning tile
        self.sac_broke_tenpai = 0    # diagnostics: sacrifice gave up own tenpai
        self.last_estimate = None
        self.log_calibration = log_calibration
        self.calib = []          # (family, distance, raw_p, calibrated_p, stage, [progress record]) per discard
        self._prev_dist = None   # distance after this bot's previous discard (progress logging)

    # ----------------------------------------------------------- evaluation
    def _plans(self, state, seat, c, melds):
        return full_menu(c, melds, 27 + seat, state.prevailing, self.seven_pairs)

    def _evaluate(self, c, melds, plans, ctx, lo=None):
        """Best target for a 13-tile hand. Returns (score, p, dist, fan, plan)
        where score includes the hysteresis bonus for the current target.
        Targets more than prune steps beyond lo are skipped; lo defaults
        to this hand's closest target (see _floor for discards)."""
        dists = [(pl.shanten(c, melds), pl) for pl in plans]
        own = min((d for d, _ in dists), default=INF)
        if own >= INF:
            return (0.0, 0.0, INF, 0, None, 0.0)
        lo = own if lo is None else lo
        best = None
        total = 0.0
        for d, pl in dists:
            if d > lo + self.prune:
                continue
            p = self.est.estimate(pl, c, melds, ctx, d)
            total += p
            sc = p
            if pl.name == self.target:
                sc = p * (1 + self.m_rel) + self.m_abs
            key = (sc, -d, pl.fan)
            if best is None or key > best[0]:
                best = (key, p, d, pl, p)
        (sc, _, fan), p, d, pl, gain = best
        # backup: what the other targets in the window still offer. Only used
        # to break exact ties between discards (user's screenshot, hand 19).
        return (sc, p, d, fan, pl, total - gain)

    def _floor(self, c, melds, plans):
        """Closest any target gets after the best discard from a 14-tile hand.
        Every discard is judged against the same window of targets, the ones
        within prune steps of this (changed 2026-12-07). Before, each
        discard used its own closest target, so a discard that happened to
        bring a cheap hand nearer also pushed long shots out of the window:
        of three loose Characters, two were scored for a Pearl Dragon and the
        third for a full flush."""
        lo = INF
        for t in range(34):
            if c[t]:
                c[t] -= 1
                for pl in plans:
                    d = pl.shanten(c, melds)
                    if d < lo:
                        lo = d
                c[t] += 1
        return lo

    def _best_after_discard(self, c, melds, plans, ctx, lo=None):
        best = None
        if lo is None:
            lo = self._floor(c, melds, plans)
        for t in range(34):
            if c[t]:
                c[t] -= 1
                r = self._evaluate(c, melds, plans, ctx, lo)
                c[t] += 1
                if best is None or (r[0], -r[2]) > (best[0], -best[2]):
                    best = r
        return best

    def _set_target(self, plan, p):
        name = plan.name if plan else None
        if self.target is not None and name != self.target:
            self.switches += 1
        if self.target_at_deal is None:
            self.target_at_deal = plan.family if plan else None
        self.target = name
        self.target_family = plan.family if plan else None
        self.last_estimate = p

    # -------------------------------------------------------------- discard
    def decide_discard(self, state, seat):
        p = state.players[seat]
        c, melds = p.counts, p.melds
        ctx = TurnContext(state, seat)
        plans = self._plans(state, seat, c, melds)
        rows = []
        lo = self._floor(c, melds, plans)
        for d in range(34):
            if c[d]:
                c[d] -= 1
                r = self._evaluate(c, melds, plans, ctx, lo)
                c[d] += 1
                rows.append((d, r))
        # Exact ties go to the discard that keeps more backup targets alive
        # (2026-12-07: a dead Green tied with live value honours, hand 19).
        key = lambda row: (row[1][0], -row[1][2], row[1][3], round(row[1][5], 9))
        top = max(key(r) for r in rows)
        best_rows = [r for r in rows if key(r) == top]
        choice = best_rows[0] if len(best_rows) == 1 else self.rng.choice(best_rows)

        reads = threats(state, seat, self.cfg)
        if reads:
            danger = {}
            for rd in reads:
                for t in rd.danger:
                    danger[t] = danger.get(t, 0) + 1
            if danger.get(choice[0], 0):
                self.safety_triggers += 1
                least = min(danger.get(r[0], 0) for r in rows)
                pool = [r for r in rows if danger.get(r[0], 0) == least]
                ptop = max(key(r) for r in pool)
                pool = [r for r in pool if key(r) == ptop]
                safe = pool[0] if len(pool) == 1 else self.rng.choice(pool)
                if safe[0] != choice[0]:
                    if key(safe) < top:
                        self.sacrifices += 1
                        # Diagnostics only (engine truth, never used to decide):
                        # would the withheld tile have completed a threat's hand?
                        if any(choice[0] in state.players[rd.seat].waits for rd in reads):
                            self.sac_averted += 1
                        if choice[1][2] == 0 and safe[1][2] > 0:
                            self.sac_broke_tenpai += 1
                    choice = safe

        d, (sc, prob, dist, fan, plan, _backup) = choice
        self._set_target(plan, prob)
        if self.log_calibration and plan is not None:
            cc = self._after(c, d)
            raw = self.est.raw(plan, cc, melds, ctx, dist)
            prog = []
            if self._prev_dist is not None and dist < self._prev_dist:
                rec = self.est.progress_record(plan, cc, melds, ctx, dist)
                prog = [rec] if rec else []
            self.calib.append((plan.family, min(dist, 4), raw, prob, stage_of(ctx.turns), prog))
        self._prev_dist = dist
        return d

    @staticmethod
    def _after(c, d):
        cc = list(c)
        cc[d] -= 1
        return cc

    # ---------------------------------------------------------------- calls
    def _claim_margin(self):
        return self.m_abs

    def decide_call(self, state, seat, discard, options):
        p = state.players[seat]
        c, melds = p.counts, p.melds
        ctx = TurnContext(state, seat)
        plans = self._plans(state, seat, c, melds)
        cur = self._evaluate(c, melds, plans, ctx)
        # A claim cannot be undone, so it must beat passing by the same margin
        # a new target needs, relative and absolute (2026-12-07, user's
        # screenshot hand 17: a dead ready hand was broken for a chow that
        # looked 0.5, then after a refit 0.8 points better; replays: no gain).
        # Replays of hands 17, 20, 23 and 26 never favoured a marginal claim.
        best, choice = cur[0] + self._claim_margin(), None
        # A pung or chow takes the place of our next draw, so the hand after
        # it is judged without a draw of our own on the first turn (passing
        # draws next). Without this a claim that only swaps one complete set
        # for another looked free and was taken (2026-12-04). A kong gets a
        # replacement draw.
        #
        # Passing and claiming are judged over the same window of targets
        # (2026-12-07, user's screenshot hand 23): a chow that rebuilt a
        # 1-2-3 already held brought a half flush from 4 steps to 3, inside
        # the window, while passing left it just outside, so the claim was
        # compared with a pass that ignored the flush.
        own = min((pl.shanten(c, melds) for pl in plans), default=INF)
        margin = self._claim_margin()
        ctx_claim = ctx.after_claim()
        for opt in options:
            if opt == "kong":
                take, newm = [discard] * 3, melds + [("kong", discard, False)]
            elif opt == "pung":
                take, newm = [discard] * 2, melds + [("pung", discard, False)]
            else:
                low = opt[1]
                take = [x for x in range(low, low + 3) if x != discard]
                newm = melds + [("chow", low, False)]
            for x in take:
                c[x] -= 1
            mplans = [pl for pl in plans if not pl.concealed]
            bar = cur[0] * (1 + self.m_rel) + margin
            if not mplans:
                r = None
            elif opt == "kong":
                r = self._evaluate(c, newm, mplans, ctx)
            else:
                lo = max(own, self._floor(c, newm, mplans))
                r = self._best_after_discard(c, newm, mplans, ctx_claim, lo)
                if lo != own and own < INF:
                    for x in take:
                        c[x] += 1
                    bar = self._evaluate(c, melds, plans, ctx, lo)[0] * (1 + self.m_rel) + margin
                    for x in take:
                        c[x] -= 1
            for x in take:
                c[x] += 1
            if r is not None and r[0] > max(best, bar):
                best, choice = r[0], opt
        return choice

    def decide_kong(self, state, seat, options):
        p = state.players[seat]
        c, melds = p.counts, p.melds
        ctx = TurnContext(state, seat)
        plans = self._plans(state, seat, c, melds)
        cur = self._best_after_discard(c, melds, plans, ctx)
        for (kind, t) in options:
            if kind == "concealed":
                c[t] -= 4
                newm = melds + [("kong", t, True)]
            else:
                c[t] -= 1
                newm = [("kong", t, False) if m == ("pung", t, False) else m for m in melds]
            r = self._evaluate(c, newm, [pl for pl in plans if not pl.concealed], ctx)
            c[t] += 4 if kind == "concealed" else 1
            if r[0] >= cur[0]:
                return (kind, t)
        return None

    def decide_win(self, state, seat, score):
        return True
