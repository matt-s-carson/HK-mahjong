"""Estimated chance of winning the round with a given target (plan).

For a 13-tile hand and a plan, the estimate combines:
  - distance: plan shanten (0 = one tile from complete)
  - useful tiles: unseen tiles that move the hand closer under the plan
  - claims: open plans can also advance on opponents' discards
    (pung from anyone, chow from the left player)
  - the final tile: own draw, or any opponent's discard, restricted at tenpai
    to waits that give a legal (>= min_fan) win
  - turns left before the wall reaches the reserve
  - opponents' pace: a per-turn chance that someone else wins first

These are chained turn by turn (a small Markov chain over distance). The
first step's pace comes from this hand's own useful tiles; every later step
uses the typical pace for the plan family at that distance (the progress
table, fitted by calibration from the hands bots actually kept). Before
2026-12-04 the later steps reused this hand's useful-tile count (shrunk by a
fixed 0.85 per step), which made scattered hands far from ready look better
than tidy hands one step closer.

A calibration table, built by calibrate.py from a pilot run, can map the raw
estimate to observed win rates; without it the raw estimate is used.
"""
import json
import math
import os
import re

from hand import INF, MODE_CHOWS, MODE_PUNGS, relevant_kinds, is_complete, value_honors

ORPHAN_KINDS = (0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33)
from scoring import Ctx, score, _flower_items

# Share of the typical legal-win rate kept when a hand that is not ready yet
# has too few open fan sources to reach the minimum (2026-12-07, user's
# screenshots, hands 16 and 17): what is left is rare luck such as the last
# tile, a kong replacement or a reshaped hand. Mirrored in hkmj-bots.js.
RARE_FAN_SHARE = 0.1


STAGE_EDGES = (4, 8, 12)  # correction curves by turns left: 0-4, 5-8, 9-12, 13+


def stage_of(turns):
    for i, edge in enumerate(STAGE_EDGES):
        if turns <= edge:
            return i
    return len(STAGE_EDGES)


def curve_key(turns, dist):
    """Correction-curve key: T<stage>, with a "w" suffix for tenpai hands."""
    return "T%d%s" % (stage_of(turns), "w" if dist == 0 else "")


# Typical turns left in each stage. Lookups blend the two neighbouring stage
# curves linearly between these points, so the corrected estimate does not
# jump when one turn moves a hand into the next stage (before 2026-12-04 a
# hand two steps from ready read 12.0% with 12 turns left and 20.2% with 13).
STAGE_CENTRES = (2.0, 6.5, 10.5, 16.0)

_SUIT_OF_DRAGON_FLUSH = {"jade_jade": 2, "jade_ruby": 0, "jade_pearl": 1}   # any-target groups


def stage_weights(turns):
    """[(stage, weight), ...] for the curves used at this many turns left."""
    c = STAGE_CENTRES
    if turns <= c[0]:
        return [(0, 1.0)]
    if turns >= c[-1]:
        return [(len(c) - 1, 1.0)]
    for i in range(len(c) - 1):
        if turns < c[i + 1]:
            w = (turns - c[i]) / (c[i + 1] - c[i])
            return [(i, 1.0 - w), (i + 1, w)]
    return [(len(c) - 1, 1.0)]


PROGRESS_MAX_D = 6       # progress rows are kept per distance 1..6
PROGRESS_MIN_N = 50      # a family row needs this many records, else the pooled row


def build_progress(records):
    """Mean useful fractions per family|distance, plus pooled CONC|distance
    (concealed targets) and OPEN|distance rows, from progress records
    (family, d, draw, pung, chow, open). Claim fractions are averaged over
    open-plan records only."""
    acc = {}
    for fam, d, pd, pp, pc, is_open in records:
        for key in ("%s|%d" % (fam, d), "%s|%d" % ("OPEN" if is_open else "CONC", d)):
            a = acc.setdefault(key, [0.0, 0.0, 0.0, 0, 0])
            a[0] += pd
            a[3] += 1
            if is_open:
                a[1] += pp
                a[2] += pc
                a[4] += 1
    out = {}
    for key, (sd, sp, sc, n, nc) in sorted(acc.items()):
        out[key] = [round(sd / n, 5), round(sp / max(1, nc), 5), round(sc / max(1, nc), 5), n]
    return out


def flower_open(state, seat, cfg):
    """Fan this seat could still gain from flowers: one per set (flowers,
    seasons) whose seat-numbered tile nobody has shown yet. Zero while the
    seat holds no flowers, since its first flower only replaces the
    no-flowers fan. Flowers drawn later are not foreseen beyond this."""
    if not cfg["table"].get("flower_table"):
        return 0
    mine = state.players[seat].flowers
    if not mine:
        return 0
    shown = set()
    for p in state.players:
        shown.update(p.flowers)
    return sum(1 for base in (34, 38) if base + seat not in shown)


class TurnContext:
    """Per-decision inputs shared by every plan evaluation."""
    __slots__ = ("unseen", "total", "turns", "hazard", "seat", "prevailing",
                 "flowers", "flower_fan", "min_fan", "cfg", "_wait_cache", "skip_draw",
                 "flower_open", "values")

    def __init__(self, state, seat):
        cfg = state.cfg
        ad = cfg["adaptive"]
        self.cfg = cfg
        self.unseen = state.unseen(seat)
        self.total = max(1, sum(self.unseen))
        live = state.wall.remaining() - state.wall.reserve
        self.turns = max(0, live // 4)
        mult = ad["opp_hazard_meld_mult"]
        base = ad["opp_hazard_base"]
        keep = 1.0
        for o in range(4):
            if o != seat:
                n = len(state.players[o].melds)
                keep *= 1.0 - min(0.9, base * mult[min(n, len(mult) - 1)])
        self.hazard = 1.0 - keep
        self.seat = seat
        self.prevailing = state.prevailing
        self.flowers = tuple(state.players[seat].flowers)
        fi = {}
        _flower_items(Ctx(0, seat=seat, flowers=self.flowers), cfg, fi)
        self.flower_fan = sum(fi.values())
        self.min_fan = cfg["table"]["min_fan"]
        self._wait_cache = {}
        self.skip_draw = False
        self.flower_open = flower_open(state, seat, cfg)
        self.values = value_honors(27 + seat, state.prevailing)

    def _copy(self):
        o = TurnContext.__new__(TurnContext)
        for k in TurnContext.__slots__:
            setattr(o, k, getattr(self, k))
        return o

    def with_turns(self, turns):
        """A copy with a different number of turns left."""
        o = self._copy()
        o.turns = max(0, turns)
        return o

    def after_claim(self):
        """A copy for judging the hand after a pung or chow: the claim took
        the place of our next draw, so the first turn of the estimate has no
        draw of our own (opponents keep all their turns)."""
        o = self._copy()
        o.skip_draw = True
        return o

    def legal_waits(self, c, melds):
        """(unseen tiles winning on self-draw, unseen tiles winning on a
        discard) for a tenpai 13-tile hand, counting only legal wins."""
        key = (tuple(c), tuple(melds))
        r = self._wait_cache.get(key)
        if r is not None:
            return r
        k = len(melds)
        sp = self.cfg["house_rules"]["seven_pairs"].get("enabled", True)
        tsumo = ron = 0
        cand = relevant_kinds(c) | {0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33}
        for t in cand:
            u = self.unseen[t]
            if u <= 0 or c[t] >= 4:
                continue
            c[t] += 1
            if is_complete(c, k, sp):
                s_ron = score(c, melds, Ctx(t, False, self.seat, self.prevailing,
                                            self.flowers), self.cfg)
                if s_ron is not None and s_ron.fan >= self.min_fan:
                    ron += u
                    tsumo += u           # self-draw only adds fan
                else:
                    s_ts = score(c, melds, Ctx(t, True, self.seat, self.prevailing,
                                               self.flowers), self.cfg)
                    if s_ts is not None and s_ts.fan >= self.min_fan:
                        tsumo += u
            c[t] -= 1
        r = (tsumo, ron)
        self._wait_cache[key] = r
        return r

    def wait_fans(self, c, melds):
        """[(unseen copies, fan on self-draw, fan on a discard)] for each tile
        that completes the 13-tile hand c; -1 where the shape does not score."""
        key = ("fans", tuple(c), tuple(melds))
        r = self._wait_cache.get(key)
        if r is not None:
            return r
        k = len(melds)
        sp = self.cfg["house_rules"]["seven_pairs"].get("enabled", True)
        out = []
        cand = relevant_kinds(c) | {0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33}
        for t in sorted(cand):
            u = self.unseen[t]
            if u <= 0 or c[t] >= 4:
                continue
            c[t] += 1
            if is_complete(c, k, sp):
                f = []
                for sd in (True, False):
                    s = score(c, melds, Ctx(t, sd, self.seat, self.prevailing, self.flowers), self.cfg)
                    f.append(-1 if s is None else s.fan)
                out.append((u, f[0], f[1]))
            c[t] -= 1
        self._wait_cache[key] = out
        return out


_ALLOWED = {}      # plan name -> kinds the plan may hold


def rules_key(cfg, policy="WIN"):
    """Rule settings and bot policy a calibration table depends on. "WIN" is
    the win-maximising bot; tables written before the policy field existed
    are treated as "WIN"."""
    key = {"min_fan": cfg["table"]["min_fan"],
           "flower_table": bool(cfg["table"].get("flower_table")),
           "seven_pairs": bool(cfg["house_rules"]["seven_pairs"].get("enabled")),
           "dead_wall_reserve": cfg["wall"]["dead_wall_reserve"],
           "policy": policy}
    # The kong house rule (2026-12-08) changes values, so its tables are keyed
    # by it; the key is left out when the rule is off, so older tables match.
    kf = cfg["house_rules"].get("kong_fan") or {}
    if kf.get("enabled"):
        key["kong_fan"] = kf.get("fan", 1)
    return key


def _same_rules(fitted, wanted):
    f = dict(fitted)
    f.setdefault("policy", "WIN")
    return f == wanted


class CalibrationMismatch(ValueError):
    pass


class Estimator:
    def __init__(self, cfg, calibration=None, policy="WIN"):
        ad = cfg["adaptive"]
        self.bias = ad["discard_bias"]
        pdef = ad["progress_default"]
        self.prog_default = [pdef["draw"], pdef["pung"], pdef["chow"]]
        self.first_step_power = float(ad.get("first_step_power", 1.0))
        self.hard_gaps = bool(ad.get("hard_gaps", False))
        self.typical = ad["typical_wait"]
        self.legal_tsumo = ad["legal_share_self_draw"]
        self.legal_ron = ad["legal_share_discard"]
        self.min_fan = cfg["table"]["min_fan"]
        self.chow_left_only = cfg["calls"].get("chow_from_left_only", True)
        self.table = {}
        self.progress = {}
        path = calibration
        if path is None:
            path = ad.get("calibration_file")
            if path and not os.path.isabs(path):
                path = os.path.join(os.path.dirname(os.path.abspath(__file__)), path)
        if path and os.path.exists(path):
            with open(path) as fh:
                data = json.load(fh)
            fitted = data.get("rules")
            if fitted is not None and not _same_rules(fitted, rules_key(cfg, policy)):
                raise CalibrationMismatch(
                    "calibration table %s was fitted under %s but this run needs %s; "
                    "rerun calibration for these rules" % (path, fitted, rules_key(cfg, policy)))
            self.table = data.get("table", {})
            self.progress = data.get("progress", {})
        # Multi-target fit (app/tools/blend-fit2.js, 2026-12-08): blend_A.json
        # beside the EV tables; refit it after every refit of those tables.
        self.blend = None
        if path and str(policy).startswith("EV"):
            bpath = os.path.join(os.path.dirname(os.path.abspath(path)), "blend_A.json")
            if os.path.exists(bpath):
                with open(bpath) as fh:
                    self.blend = json.load(fh)["coef"]

    @staticmethod
    def blend_group(name, family):
        """Group for the any-target blend (hkmj-bots.js blendGroup): hands on
        one suit (its half flush, full flush and dragon flush) share most of
        their tiles, so they count as one group."""
        m = re.match(r"^(half_flush|full_flush)_(\d)$", name)
        if m:
            return "suit" + m.group(2)
        if name in _SUIT_OF_DRAGON_FLUSH:
            return "suit%d" % _SUIT_OF_DRAGON_FLUSH[name]
        return family

    def any_target(self, p1, fam1, others, turns):
        """Chance of winning with any target (hkmj-bots.js Estimator.anyTarget,
        user's screenshots hands 21-25). p1: the EV-best target's calibrated
        chance; others: [(p, family), ...] for the other targets in the window.
            logit P = a0 + a1 logit(p1) + a2 U + a3 max(0, pmax - p1)
        U: 1 - prod(1 - p) over the best target of each other family. Without a
        fit it returns p1."""
        if not self.blend:
            return p1
        best, pmax = {}, 0.0
        for p, f in others:
            pmax = max(pmax, p)
            if f == fam1:
                continue
            if f not in best or p > best[f]:
                best[f] = p
        q = 1.0
        for p in best.values():
            q *= 1 - p
        pc = min(0.995, max(0.002, p1))
        x = (1.0, math.log(pc / (1 - pc)), 1 - q, max(0.0, pmax - p1))
        z = 0.0
        for stage, w in stage_weights(turns):
            a = self.blend[min(stage, len(self.blend) - 1)]
            z += w * sum(ai * xi for ai, xi in zip(a, x))
        return 1 / (1 + math.exp(-z))

    # ------------------------------------------------------------ pieces
    def _useful(self, plan, c, melds, base, ctx):
        """Returns (draw_mass, pung_mass, chow_mass): unseen copies of tiles
        that advance the hand by drawing, by pung claim, by chow claim."""
        draw = pung = chow = 0
        open_plan = not plan.concealed
        cand = relevant_kinds(c)
        allowed = _ALLOWED.get(plan.name)
        if allowed is None:
            allowed = _ALLOWED[plan.name] = frozenset(t for t in range(34) if plan.allows_kind(t))
        if plan.kind == "orphans":
            # every missing orphan kind helps, held or not (2026-12-11: the
            # neighbours of tiles held left out honours not yet held)
            cand = cand | set(ORPHAN_KINDS)
        if len(allowed) < 34:
            # A restricted target (flush, jade...) is often limited by how many
            # usable tiles the hand holds (hand.shanten_std), and then any
            # usable tile helps, not only neighbours of tiles held (2026-12-07).
            cand = cand | allowed
        for t in sorted(cand):
            u = ctx.unseen[t]
            if u <= 0 or not plan.allows_kind(t):
                continue
            c[t] += 1
            better = plan.shanten(c, melds) < base
            c[t] -= 1
            if not better:
                continue
            draw += u
            if not open_plan:
                continue
            if c[t] >= 2 and plan.allows_meld("pung", t):
                pung += u
            elif t < 27:
                r = t % 9
                for low in (t - 2, t - 1, t):
                    if 0 <= r - (t - low) <= 6:
                        others = [x for x in range(low, low + 3) if x != t]
                        if all(c[x] for x in others) and plan.allows_meld("chow", low):
                            chow += u
                            break
        return draw, pung, chow

    @staticmethod
    def hard_needs(plan, c, melds, ctx):
        """Steps the plan can only take with tiles of a few specific kinds
        (2026-12-10, chase study: a jade hand with 0 greens almost never
        completes, whatever its distance). Covers the plan's forced honour
        pungs and, for pung-only plans with no spare candidates, the pairs
        and singles that must grow into pungs (the pair kept as the eye needs
        nothing).

        Returns [(draw mass, claim mass)] in the order the steps are expected
        to happen: several kinds can grow in parallel, so a step's mass is
        the live copies of every kind still short (the next tile of each);
        claim mass counts kinds whose next tile turns a held pair into a
        pung. The likeliest kind is taken first each time, so later steps
        are the scarce ones."""
        if plan.kind == "orphans":
            # Thirteen orphans (2026-12-11): every missing kind needs one of its
            # own live copies, and without a pair one more copy of a kind held
            # once. A kind whose copies are all seen makes the hand dead.
            queues = [[(ctx.unseen[t], False)] for t in ORPHAN_KINDS if c[t] == 0]
            if not any(c[t] >= 2 for t in ORPHAN_KINDS):
                queues.append([(sum(ctx.unseen[t] for t in ORPHAN_KINDS if c[t] == 1), False)])
            return Estimator._parallel(queues)
        if plan.kind != "std":
            return []
        queues = []                       # per kind: [(live copies, makes pung)]
        melded = {kd for (mt, kd, _) in melds if mt != "chow"}
        for f in plan.forced:
            if f in melded:
                continue
            have = min(c[f], 3)
            q = [(max(0, ctx.unseen[f] - i), have + i == 2) for i in range(3 - have)]
            if q:
                queues.append(q)
        if plan.mode == MODE_PUNGS:
            forced = set(plan.forced)
            ks = [k for k in range(34) if c[k] and k not in forced and plan.allows_kind(k)]
            sets = len(melds) + len(forced) + sum(1 for k in ks if c[k] >= 3)
            pairs = sorted((ctx.unseen[k] for k in ks if c[k] == 2), reverse=True)
            singles = sorted((ctx.unseen[k] for k in ks if c[k] == 1), reverse=True)
            want = max(0, 4 - sets)
            if pairs:
                pairs.pop()                       # the scarcest pair stays the eye
            elif singles:
                queues.append([(singles.pop(0), False)])
            if len(pairs) + len(singles) <= want:
                # No spare candidates: each must grow (with spares, whichever
                # grows first will do, so no kind is a bottleneck).
                queues += [[(u, True)] for u in pairs]
                queues += [[(u, False), (max(0, u - 1), True)] for u in singles]
        return Estimator._parallel(queues)

    @staticmethod
    def _parallel(queues):
        """Steps of kinds growing in parallel (see hard_needs)."""
        steps = []
        while queues:
            draw = sum(q[0][0] for q in queues)
            claim = sum(q[0][0] for q in queues if q[0][1])
            steps.append((draw, claim))
            best = max(queues, key=lambda q: q[0][0])
            best.pop(0)
            queues = [q for q in queues if q]
        return steps

    def typical_progress(self, plan, d):
        """(draw, pung, chow) useful fractions per turn for a hand at distance
        d on this plan's family: the fitted table if it has enough records
        there, else the pooled concealed or open row (CONC|d, OPEN|d), else
        the config default. Claim fractions are 0 for concealed plans."""
        k = min(d, PROGRESS_MAX_D)
        row = self.progress.get("%s|%d" % (plan.family, k))
        if not row or row[3] < PROGRESS_MIN_N:
            row = self.progress.get("%s|%d" % ("CONC" if plan.concealed else "OPEN", k))
        if row:
            pd, pp, pc = row[0], row[1], row[2]
        else:
            i = min(k, len(self.prog_default[0])) - 1
            pd, pp, pc = self.prog_default[0][i], self.prog_default[1][i], self.prog_default[2][i]
        if plan.concealed:
            return pd, 0.0, 0.0
        return pd, pp, pc

    def progress_record(self, plan, c, melds, ctx, dist):
        """Progress record (family, distance, draw, pung, chow, open) for a
        hand that has just moved one step closer on its target; None at
        tenpai. The bot logs it only on the turn its distance falls, so the
        table describes hands that have just arrived at a distance, which is
        where every later step of the chain starts."""
        if dist <= 0 or dist >= INF:
            return None
        draw, pung, chow = self._useful(plan, c, melds, dist, ctx)
        t = float(ctx.total)
        return (plan.family, min(dist, PROGRESS_MAX_D), draw / t, pung / t, chow / t,
                int(not plan.concealed))

    @staticmethod
    def fan_open(plan, c, melds, ctx):
        """Fan beyond the plan's own that this hand can still pick up, apart
        from a self-draw: unseen seat flowers (TurnContext.flower_open) and
        value honours the plan does not already count, either melded or held
        with enough copies left for a pung."""
        n = ctx.flower_open
        if plan.mode == MODE_CHOWS:
            return n
        melded = {kd for (mt, kd, _c) in melds if mt != "chow"}
        for h, f in ctx.values.items():
            if h in plan.forced or not plan.allows_kind(h):
                continue
            if h in melded or (c[h] >= 1 and c[h] + ctx.unseen[h] >= 3):
                n += f
        return n

    def gain_sources(self, plan, c, melds, ctx, ready):
        """Chance of each extra fan this hand could still pick up before the
        wall runs out, one entry per fan: an unseen seat flower (own draw of
        one tile), a value honour the plan does not already count (melded:
        certain; a pair: one more copy by draw or pung; a single: two more).
        A ready hand keeps its shape, so only flowers count there."""
        total, turns = float(ctx.total), max(1, ctx.turns)

        def hit(m, claims):
            r = min(1.0, m * (1.0 + 3.0 * self.bias * claims) / total)
            return 1.0 - (1.0 - r) ** turns

        qs = [hit(1, 0)] * ctx.flower_open
        if ready or plan.mode == MODE_CHOWS:
            return qs
        melded = {kd for (mt, kd, _c) in melds if mt != "chow"}
        claims = 0 if plan.concealed else 1
        for h, f in sorted(ctx.values.items()):
            if h in plan.forced or not plan.allows_kind(h):
                continue
            u = ctx.unseen[h]
            if h in melded:
                q = 1.0
            elif c[h] >= 2 and u >= 1:
                q = hit(u, claims)
            elif c[h] == 1 and u >= 2:
                q = hit(u, 0) * hit(u - 1, claims) * 0.5
            else:
                continue
            qs += [q] * f
        return qs

    @staticmethod
    def at_least(qs, k):
        """P(at least k of the independent sources qs come in)."""
        if k <= 0:
            return 1.0
        if k > len(qs):
            return 0.0
        dist = [1.0]
        for q in qs:
            nxt = [0.0] * (len(dist) + 1)
            for j, p in enumerate(dist):
                nxt[j] += p * (1.0 - q)
                nxt[j + 1] += p * q
            dist = nxt
        return sum(dist[k:])

    def _typical_wait(self, plan):
        if plan.kind == "seven_pairs":
            return self.typical["seven_pairs"]
        if plan.kind == "orphans":
            return self.typical["thirteen_orphans"]
        return self.typical["standard"]

    # ------------------------------------------------------------- public
    def raw(self, plan, c, melds, ctx, dist=None):
        """Raw estimate of P(win the round) pursuing `plan` from 13-tile hand c."""
        return self.raw_full(plan, c, melds, ctx, dist)[0]

    def raw_full(self, plan, c, melds, ctx, dist=None):
        """(P(this bot wins), P(an opponent wins first)) pursuing `plan`."""
        s = plan.shanten(c, melds) if dist is None else dist
        if s >= INF or ctx.turns <= 0 and s > 0:
            return 0.0, 1.0 - (1.0 - ctx.hazard) ** max(1, ctx.turns)
        total = float(ctx.total)
        b = self.bias
        if s == 0:
            ts, rn = ctx.legal_waits(c, melds)
            if ctx.flower_open:
                # A wait short of the minimum can still win if a seat flower
                # comes first (user's screenshot, hand 18, 2026-12-07).
                qs = self.gain_sources(plan, c, melds, ctx, True)
                for u, f_ts, f_rn in ctx.wait_fans(c, melds):
                    if 0 <= f_ts < self.min_fan:
                        ts += u * self.at_least(qs, self.min_fan - f_ts)
                    if 0 <= f_rn < self.min_fan:
                        rn += u * self.at_least(qs, self.min_fan - f_rn)
        else:
            w = self._typical_wait(plan)
            missing = max(0, self.min_fan - plan.fan - ctx.flower_fan)
            i = min(missing, len(self.legal_tsumo) - 1)
            ts = w * self.legal_tsumo[i]
            rn = w * self.legal_ron[i]
            if missing:
                # The typical share assumes the missing fan turns up somewhere.
                # Cap it by the chance this hand's own sources supply it (a
                # self-draw adds one), with a floor for rare luck such as the
                # last tile or a kong replacement (2026-12-07, hands 16-18).
                qs = self.gain_sources(plan, c, melds, ctx, False)
                ts = w * min(self.legal_tsumo[i], max(self.at_least(qs, missing - 1),
                                                     self.legal_tsumo[-1] * RARE_FAN_SHARE))
                rn = w * min(self.legal_ron[i], max(self.at_least(qs, missing),
                                                   self.legal_ron[-1] * RARE_FAN_SHARE))
        hard = []
        if s > 0 and self.hard_gaps:
            # The scarcest specific tiles fill the last slots: the winning
            # tile first, then the steps just before it (see hard_needs).
            hard = self.hard_needs(plan, c, melds, ctx)[-(s + 1):]
            if hard:
                u = hard[-1][0]                   # the winning tile's live copies
                w = self._typical_wait(plan)
                if u < w:
                    ts *= u / w
                    rn *= u / w
        p_win = 1.0 - (1.0 - ts / total) * (1.0 - b * rn / total) ** 3
        # After a pung or chow the next turn has no draw of our own (the claim
        # took its place): only opponents' discards can move or finish the
        # hand that turn. Opponents keep all their turns.
        p_win_first = 1.0 - (1.0 - b * rn / total) ** 3 if ctx.skip_draw else p_win
        q = [0.0] * (s + 1)
        q_first = [0.0] * (s + 1)
        if s > 0:
            # The first step uses this hand's own useful tiles. Later steps use
            # the typical rate for the plan family at that distance: a scattered
            # hand has many tiles that help once, but the hand it reaches is no
            # better placed than any other hand at that distance.
            draw, pung, chow = self._useful(plan, c, melds, s, ctx)
            for d in range(1, s + 1):
                if d == s:
                    pd, pp, pc = draw / total, b * pung / total, b * chow / total
                    # Shrink this hand's own draw rate toward the typical rate
                    # at this distance: rate = typ * (own / typ) ** power. A
                    # scattered hand has many tiles that help once, but the
                    # hand they lead to is usually slow (see DESIGN.md).
                    typ = self.typical_progress(plan, d)[0]
                    if typ > 0 and pd > 0:
                        pd = typ * (pd / typ) ** self.first_step_power
                elif d < len(hard):
                    hu, hclaim = hard[-1 - d]
                    pd = hu / total
                    pp = 0.0 if plan.concealed else b * hclaim / total
                    pc = 0.0
                else:
                    pd, pp, pc = self.typical_progress(plan, d)
                    pp, pc = b * pp, b * pc
                no_claim = (1.0 - pp) ** 3 * (1.0 - pc if self.chow_left_only else (1.0 - pc) ** 3)
                q[d] = 1.0 - (1.0 - pd) * no_claim
                q_first[d] = 1.0 - no_claim if ctx.skip_draw else q[d]
        v = [0.0] * (s + 1)
        v[s] = 1.0
        alive, win, opp, notwon = 1.0, 0.0, 0.0, 1.0
        keep = 1.0 - ctx.hazard
        turns = max(1, ctx.turns)
        for n in range(turns):
            pw, qq = (p_win_first, q_first) if n == 0 else (p_win, q)
            w = v[0] * pw
            win += alive * w
            v[0] -= w
            notwon -= w
            for d in range(1, s + 1):
                m = v[d] * qq[d]
                v[d] -= m
                v[d - 1] += m
            opp += alive * ctx.hazard * notwon
            alive *= keep
        return win, opp

    @staticmethod
    def _interp(pts, p):
        """Piecewise-linear through (0, 0) and the (raw, observed) points;
        past the last point it rises one for one (capped below 1), so the
        correction never flattens different hands into the same value."""
        x0, y0 = 0.0, 0.0
        for x, y, _ in pts:
            if p <= x:
                if x <= x0:
                    return y
                return y0 + (y - y0) * (p - x0) / (x - x0)
            x0, y0 = x, y
        return min(0.999, y0 + (p - x0))

    def calibrated(self, p, plan, turns, dist):
        """Correct a raw estimate with the curve for the stage of the hand
        (turns left), per family, blended with the pooled curve. Tenpai hands
        get their own curves, since their raw estimate counts the actual
        waits. Every option at one decision shares the stage, so within a
        family the correction keeps the raw estimate's order among hands
        that are not yet tenpai (curves for each distance did not: they
        re-ranked near and far hands, see DESIGN.md). Between stage centres
        the two neighbouring curves are blended (stage_weights)."""
        out = 0.0
        for stage, w in stage_weights(turns):
            out += w * self._calibrated_key(p, plan, "T%d%s" % (stage, "w" if dist == 0 else ""))
        return out

    def _calibrated_key(self, p, plan, k):
        pooled = self.table.get("ALL|" + k)
        base = self._interp(pooled, p) if pooled else p
        fam = self.table.get("%s|%s" % (plan.family, k))
        if not fam:
            return base
        n = sum(x[2] for x in fam)
        w = n / (n + 500.0)                 # thin family data leans on the pooled curve
        return w * self._interp(fam, p) + (1 - w) * base

    def estimate(self, plan, c, melds, ctx, dist=None):
        s = plan.shanten(c, melds) if dist is None else dist
        if s >= INF:
            return 0.0
        return self.calibrated(self.raw(plan, c, melds, ctx, s), plan, ctx.turns, s)
