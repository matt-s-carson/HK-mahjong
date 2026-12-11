/*
 * HK mahjong bots: a JavaScript port of the simulator's standard (adaptive)
 * bot and EV bot, plus the gambler setting and the human-like noise option.
 *
 *   simulator/hand.py          Plan, standard_plans, full_menu
 *   simulator/estimator.py     TurnContext, Estimator (win chance, P_opp, correction table)
 *   simulator/value_model.py   ValueModel (V: expected points if won)
 *   simulator/bots/adaptive_bot.py   'standard'
 *   simulator/bots/ev_bot.py         'ev'      EV = P x V - P_opp x L
 *                                    'gambler' EV = P x V^1.5 - P_opp x L
 *
 * Needs engine/hkmj-engine.js (HKMJ) and data/correction-tables.js
 * (HKMJ_TABLES). Loading this file registers 'standard', 'ev' and 'gambler'
 * with HKMJ.createBot, so Match seats accept {type, difficulty}.
 *
 * Difficulty is the noise setting (see DIFFICULTY). Noise multiplies each
 * target's P (and V for EV/gambler) by a lognormal factor exp(sigma * z),
 * drawn once per target per decision; a share of profitable claims is
 * passed up; wins are never declined. Difficulty 0 is the exact simulator bot.
 *
 * Defence (simulator/safety.py) is not ported: it is off by decision, and the
 * bots refuse rules that switch it on.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports)
    module.exports = factory(require('./hkmj-engine.js'), require('../data/correction-tables.js'));
  else root.HKMJ_BOTS = factory(root.HKMJ, root.HKMJ_TABLES);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, TABLES) {
  'use strict';

  var INF = H.INF, N_KINDS = H.N_KINDS;
  var MODE_STD = H.MODE_STD, MODE_PUNGS = H.MODE_PUNGS, MODE_CHOWS = H.MODE_CHOWS;
  var FULL_MASK = [true, true, true, true];
  var ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

  // =====================================================================
  // Plans (hand.py)
  // =====================================================================
  var FAMILY_PREFIXES = [
    ['seven_pairs', 'seven_pairs'], ['orphans', 'thirteen_orphans'],
    ['half_flush', 'half_flush'], ['full_flush', 'full_flush'],
    ['all_pungs', 'all_pungs'], ['mixed_terminals', 'mixed_terminals'],
    ['jade', 'jade_dragon'], ['void_conc_allchows', 'cheap_concealed'],
    ['void_conc_val', 'cheap_concealed'], ['conc_val', 'cheap_concealed'],
    ['val3', 'dragons_winds'], ['val2', 'value_pungs'],
    ['void_val', 'value_pungs'], ['val_', 'value_pungs']];

  function familyOf(name) {
    for (var i = 0; i < FAMILY_PREFIXES.length; i++)
      if (name.indexOf(FAMILY_PREFIXES[i][0]) === 0) return FAMILY_PREFIXES[i][1];
    return 'other';
  }

  /** A target shape with a guaranteed fan on any win that follows it.
   *  o: {mask, mode, forced, concealed, kind ('std'|'seven_pairs'|'orphans'), kinds, family} */
  function Plan(name, fan, o) {
    o = o || {};
    this.name = name;
    this.fan = fan;
    this.mask = o.mask || FULL_MASK;
    this.mode = o.mode || MODE_STD;
    this.forced = (o.forced || []).slice();
    this.kind = o.kind || 'std';
    this.concealed = !!o.concealed || this.kind === 'seven_pairs' || this.kind === 'orphans';
    this.kinds = o.kinds ? new Set(o.kinds) : null;
    this.family = o.family || familyOf(name);
  }
  Plan.prototype.allowsKind = function (t) {
    if (this.forced.indexOf(t) >= 0) return true;
    if (this.kinds !== null && !this.kinds.has(t)) return false;
    return this.mask[t < 27 ? Math.floor(t / 9) : 3];
  };
  Plan.prototype.allowsMeld = function (mtype, kind) {
    if (this.concealed) return false;
    if (mtype === 'chow') {
      if (this.mode === MODE_PUNGS) return false;
      return this.allowsKind(kind) && this.allowsKind(kind + 1) && this.allowsKind(kind + 2);
    }
    if (this.mode === MODE_CHOWS) return false;
    return this.allowsKind(kind);
  };
  Plan.prototype.shanten = function (c, melds) {
    if (this.kind === 'seven_pairs') return H.shantenSevenPairs(c, melds.length);
    if (this.kind === 'orphans') return H.shantenOrphans(c, melds.length);
    var forced = this.forced;
    for (var i = 0; i < melds.length; i++) {
      var mt = melds[i][0], kd = melds[i][1];
      if (this.concealed) return INF;           // any meld, incl. a concealed kong, breaks it
      if (mt === 'chow') {
        if (this.mode === MODE_PUNGS || !this.allowsKind(kd)) return INF;
      } else {
        if (this.mode === MODE_CHOWS || !this.allowsKind(kd)) return INF;
        if (forced.indexOf(kd) >= 0) forced = forced.filter(function (h) { return h !== kd; });
      }
    }
    if (this.kinds !== null) {
      var ks = this.kinds, cc = new Array(N_KINDS);
      for (var k = 0; k < N_KINDS; k++) cc[k] = ks.has(k) ? c[k] : 0;
      c = cc;
    }
    return H.shantenStd(c, melds.length, this.mode, this.mask, forced);
  };

  function voidMask(s) { var m = [true, true, true, true]; m[s] = false; return m; }
  function suitMask(s, honors) { var m = [false, false, false, honors]; m[s] = true; return m; }
  function range(a, b) { var r = []; for (var i = a; i < b; i++) r.push(i); return r; }

  var SEVEN_PAIRS_PLAN = new Plan('seven_pairs', 4, { kind: 'seven_pairs' });
  var STATIC_PLANS = [].concat(
    [0, 1, 2].map(function (s) { return new Plan('half_flush_' + s, 3, { mask: suitMask(s, true) }); }),
    [0, 1, 2].map(function (s) { return new Plan('full_flush_' + s, 7, { mask: suitMask(s, false) }); }),
    [new Plan('all_pungs', 3, { mode: MODE_PUNGS })],
    [0, 1, 2].map(function (s) {
      return new Plan('void_conc_allchows_' + s, 3, { mask: voidMask(s), mode: MODE_CHOWS, concealed: true });
    }));

  /** {honour kind: fan from its pung} for the given seat. */
  function valueHonors(seatWind, prevailing) {
    var v = { 31: 1, 32: 1, 33: 1 };
    v[seatWind] = (v[seatWind] || 0) + 1;
    v[prevailing] = (v[prevailing] || 0) + 1;
    return v;
  }

  function combinations(arr, r) {
    var out = [];
    (function rec(start, acc) {
      if (acc.length === r) { out.push(acc.slice()); return; }
      for (var i = start; i < arr.length; i++) { acc.push(arr[i]); rec(i + 1, acc); acc.pop(); }
    })(0, []);
    return out;
  }

  /** Plans whose wins are guaranteed >= 3 fan (excluding self-draw luck). */
  function standardPlans(c, melds, seatWind, prevailing) {
    var plans = STATIC_PLANS.slice();
    var vals = valueHonors(seatWind, prevailing);
    var melded = new Set();
    melds.forEach(function (m) { if (m[0] !== 'chow') melded.add(m[1]); });
    var live = Object.keys(vals).map(Number).sort(function (a, b) { return a - b; })
      .filter(function (h) { return c[h] >= 2 || melded.has(h); });
    live.forEach(function (h) {
      var f1 = vals[h];
      for (var s = 0; s < 3; s++) {
        plans.push(new Plan('void_conc_val_' + s + '_' + h, 2 + f1, { mask: voidMask(s), forced: [h], concealed: true }));
        if (1 + f1 >= 3) plans.push(new Plan('void_val_' + s + '_' + h, 1 + f1, { mask: voidMask(s), forced: [h] }));
      }
      if (1 + f1 >= 3) plans.push(new Plan('conc_val_' + h, 1 + f1, { forced: [h], concealed: true }));
      if (f1 >= 3) plans.push(new Plan('val_' + h, f1, { forced: [h] }));
    });
    combinations(live, 2).forEach(function (pr) {
      var h = pr[0], h2 = pr[1], f2 = vals[h] + vals[h2];
      if (f2 >= 3) plans.push(new Plan('val2_' + h + '_' + h2, f2, { forced: [h, h2] }));
      else {
        plans.push(new Plan('conc_val2_' + h + '_' + h2, f2 + 1, { forced: [h, h2], concealed: true }));
        for (var s = 0; s < 3; s++)
          plans.push(new Plan('void_val2_' + s + '_' + h + '_' + h2, f2 + 1, { mask: voidMask(s), forced: [h, h2] }));
      }
    });
    combinations(live, 3).forEach(function (t) {
      plans.push(new Plan('val3_' + t.join('_'), vals[t[0]] + vals[t[1]] + vals[t[2]], { forced: t }));
    });
    return plans;
  }

  var TERM_HONORS = [0, 8, 9, 17, 18, 26].concat(range(27, 34));
  var ORPHANS_PLAN = new Plan('orphans', 13, { kind: 'orphans' });
  var MIXED_TERMINALS_PLAN = new Plan('mixed_terminals', 4, { mode: MODE_PUNGS, kinds: TERM_HONORS });
  var JADE_PLANS = [['jade', 2, 32], ['ruby', 0, 31], ['pearl', 1, 33]].map(function (x) {
    var s = x[1], d = x[2];
    return new Plan('jade_' + x[0], 10, { mask: suitMask(s, false), forced: [d], kinds: range(s * 9, s * 9 + 9).concat([d]) });
  });
  var GENERIC_PLANS = [
    new Plan('std_any', 0, { family: 'standard_open' }),
    new Plan('conc_any', 1, { concealed: true, family: 'standard_concealed' }),
    new Plan('conc_allchows', 2, { mode: MODE_CHOWS, concealed: true, family: 'all_chows_concealed' })];

  /** standard plans + generic hands + seven pairs + orphans + mixed terminals + jade/ruby/pearl. */
  function fullMenu(c, melds, seatWind, prevailing, sevenPairs) {
    var plans = standardPlans(c, melds, seatWind, prevailing);
    plans = plans.concat(GENERIC_PLANS, [MIXED_TERMINALS_PLAN], JADE_PLANS);
    if (!melds.length) {
      if (sevenPairs !== false) plans.push(SEVEN_PAIRS_PLAN);
      plans.push(ORPHANS_PLAN);
    }
    return plans;
  }

  // =====================================================================
  // Turn context and estimator (estimator.py)
  // =====================================================================
  function meldsKey(melds) {
    var s = '';
    for (var i = 0; i < melds.length; i++) s += melds[i][0][0] + melds[i][1] + (melds[i][2] ? 'c' : '') + ';';
    return s;
  }

  /** Per-decision inputs shared by every plan evaluation. `state` is a Game
   *  (or any object with players, prevailing, wall.remaining(), wall.reserve, unseen()). */
  function TurnContext(state, seat, rules) {
    var ad = rules.adaptive;
    this.rules = rules;
    this.unseen = state.unseen(seat);
    var tot = 0;
    for (var k = 0; k < N_KINDS; k++) tot += this.unseen[k];
    this.total = Math.max(1, tot);
    var live = state.wall.remaining() - state.wall.reserve;
    this.turns = Math.max(0, Math.floor(live / 4));
    var mult = ad.opp_hazard_meld_mult, base = ad.opp_hazard_base, keep = 1.0;
    for (var o = 0; o < 4; o++) {
      if (o === seat) continue;
      var n = state.players[o].melds.length;
      keep *= 1.0 - Math.min(0.9, base * mult[Math.min(n, mult.length - 1)]);
    }
    this.hazard = 1.0 - keep;
    this.seat = seat;
    this.prevailing = state.prevailing;
    this.flowers = state.players[seat].flowers.slice();
    var fi = {};
    H.flowerItems(H.makeCtx(0, { seat: seat, flowers: this.flowers }), rules, fi);
    var ff = 0;
    for (var key in fi) ff += fi[key];
    this.flowerFan = ff;
    this.minFan = rules.table.min_fan;
    this.sevenPairs = rules.house_rules.seven_pairs.enabled !== false;
    this._waitCache = new Map();
    this.skipDraw = false;
    this.flowerOpen = flowerOpen(state, seat, rules);
    this.values = { 31: 1, 32: 1, 33: 1 };
    this.values[27 + seat] = (this.values[27 + seat] || 0) + 1;
    this.values[state.prevailing] = (this.values[state.prevailing] || 0) + 1;
  }

  /** Fan this seat could still gain from flowers (estimator.py flower_open). */
  function flowerOpen(state, seat, rules) {
    if (!rules.table.flower_table) return 0;
    var mine = state.players[seat].flowers || [];
    if (!mine.length) return 0;
    var shown = {};
    state.players.forEach(function (p) { (p.flowers || []).forEach(function (f) { shown[f] = 1; }); });
    return (shown[34 + seat] ? 0 : 1) + (shown[38 + seat] ? 0 : 1);
  }

  function candidates(c) {
    var cand = H.relevantKinds(c);
    ORPHANS.forEach(function (t) { cand.add(t); });
    return Array.from(cand).sort(function (a, b) { return a - b; });
  }

  /** [unseen tiles winning on self-draw, unseen tiles winning on a discard]
   *  for a tenpai 13-tile hand, counting only legal wins. */
  TurnContext.prototype._copy = function () {
    var o = Object.create(TurnContext.prototype);
    for (var k in this) if (Object.prototype.hasOwnProperty.call(this, k)) o[k] = this[k];
    return o;
  };
  /** A copy with a different number of turns left. */
  TurnContext.prototype.withTurns = function (turns) {
    var o = this._copy();
    o.turns = Math.max(0, turns);
    return o;
  };
  /** A copy for judging the hand after a pung or chow: the claim took the
   *  place of our next draw, so the first turn of the estimate has no draw of
   *  our own (opponents keep all their turns). estimator.py after_claim. */
  TurnContext.prototype.afterClaim = function () {
    var o = this._copy();
    o.skipDraw = true;
    return o;
  };

  TurnContext.prototype.legalWaits = function (c, melds) {
    var key = c.join(',') + '|' + meldsKey(melds);
    var r = this._waitCache.get(key);
    if (r) return r;
    var k = melds.length, tsumo = 0, ron = 0, rules = this.rules, self = this;
    candidates(c).forEach(function (t) {
      var u = self.unseen[t];
      if (u <= 0 || c[t] >= 4) return;
      c[t]++;
      if (H.isComplete(c, k, self.sevenPairs)) {
        var sRon = H.score(c, melds, H.makeCtx(t, { selfDraw: false, seat: self.seat, prevailing: self.prevailing, flowers: self.flowers }), rules);
        if (sRon !== null && sRon.fan >= self.minFan) { ron += u; tsumo += u; }
        else {
          var sTs = H.score(c, melds, H.makeCtx(t, { selfDraw: true, seat: self.seat, prevailing: self.prevailing, flowers: self.flowers }), rules);
          if (sTs !== null && sTs.fan >= self.minFan) tsumo += u;
        }
      }
      c[t]--;
    });
    r = [tsumo, ron];
    this._waitCache.set(key, r);
    return r;
  };

  /** [[unseen, fan on self-draw, fan on a discard]] for each completing tile;
   *  -1 where the shape does not score (estimator.py wait_fans). */
  TurnContext.prototype.waitFans = function (c, melds) {
    var key = 'f|' + c.join(',') + '|' + meldsKey(melds);
    var r = this._waitCache.get(key);
    if (r) return r;
    var k = melds.length, rules = this.rules, self = this, out = [];
    candidates(c).slice().sort(function (a, b) { return a - b; }).forEach(function (t) {
      var u = self.unseen[t];
      if (u <= 0 || c[t] >= 4) return;
      c[t]++;
      if (H.isComplete(c, k, self.sevenPairs)) {
        var f = [true, false].map(function (sd) {
          var s = H.score(c, melds, H.makeCtx(t, { selfDraw: sd, seat: self.seat, prevailing: self.prevailing, flowers: self.flowers }), rules);
          return s === null ? -1 : s.fan;
        });
        out.push([u, f[0], f[1]]);
      }
      c[t]--;
    });
    this._waitCache.set(key, out);
    return out;
  };

  /** Rule settings and bot policy a correction table depends on. */
  function rulesKey(rules, policy) {
    var key = { min_fan: rules.table.min_fan, flower_table: !!rules.table.flower_table,
      seven_pairs: !!rules.house_rules.seven_pairs.enabled,
      dead_wall_reserve: rules.wall.dead_wall_reserve, policy: policy || 'WIN' };
    // Kong house rule (2026-12-08): keyed only when on, so older tables still match.
    var kf = rules.house_rules.kong_fan;
    if (kf && kf.enabled) key.kong_fan = kf.fan || 1;
    return key;
  }

  function CalibrationMismatch(msg) {
    var e = new Error(msg);
    e.name = 'CalibrationMismatch';
    return e;
  }

  /** The rules-and-policy guard: a table fitted under other rules or for
   *  another bot policy is refused. Tables written before the policy field
   *  existed count as "WIN". */
  function checkTable(entry, rules, policy) {
    if (!entry || !entry.rules) return;
    var fitted = Object.assign({ policy: 'WIN' }, entry.rules), wanted = rulesKey(rules, policy);
    var keys = Object.keys(wanted);
    var same = Object.keys(fitted).length === keys.length && keys.every(function (k) { return fitted[k] === wanted[k]; });
    if (!same)
      throw CalibrationMismatch('correction table ' + entry.file + ' was fitted under ' + JSON.stringify(entry.rules) +
        ' but this bot needs ' + JSON.stringify(wanted) + '; refit it for these rules');
  }

  /** opts: {table: TABLES entry or null (identity), policy} */
  function Estimator(rules, opts) {
    opts = opts || {};
    var ad = rules.adaptive;
    this.bias = ad.discard_bias;
    var pdef = ad.progress_default;
    this.progDefault = [pdef.draw, pdef.pung, pdef.chow];
    this.firstStepPower = ad.first_step_power === undefined ? 1.0 : +ad.first_step_power;
    this.hardGaps = !!ad.hard_gaps;
    this.typical = ad.typical_wait;
    this.legalTsumo = ad.legal_share_self_draw;
    this.legalRon = ad.legal_share_discard;
    this.minFan = rules.table.min_fan;
    this.chowLeftOnly = rules.calls.chow_from_left_only !== false;
    this.policy = opts.policy || 'WIN';
    if (!opts.untuned) checkTable(opts.table, rules, this.policy);
    this.table = opts.table ? opts.table.table : {};
    this.progress = opts.table && opts.table.progress ? opts.table.progress : {};
    // multi-target fit (app/tools/blend-fit2.js), coefficients per stage; null = single target
    this.blend = opts.table && opts.table.blend ? opts.table.blend.coef : null;
  }

  /**
   * Chance of winning this hand with any target (added 2026-12-08, user's
   * screenshots hands 21-25). The per-target chance p1 is calibrated on
   * "won with any hand" for an average hand, so it already counts typical
   * backups; it undercounts hands whose other targets are unusually strong
   * (a backup 5+ pp likelier than the target: 15.6% predicted, 21.3% won on
   * held-out self-play) and slightly overcounts hands with none. Fitted per
   * stage, blended across stages like the correction curves:
   *   logit P = a0 + a1 logit(p1) + a2 U + a3 max(0, pmax - p1)
   * U: 1 - prod(1 - p) over the best target of each other family; pmax: the
   * best chance among the other targets. others: [[p, family], ...].
   */
  /** Group for the any-target blend: hands built on one suit (its half
   *  flush, full flush and dragon flush) share most of their tiles, so they
   *  count as one group, not as independent chances (2026-12-08: grouped by
   *  family, the blend over-credited Jade and full flush hands by 2-3 pp). */
  var SUIT_OF_DRAGON_FLUSH = { jade_jade: 2, jade_ruby: 0, jade_pearl: 1 };
  function blendGroup(name, family) {
    var m = /^(half_flush|full_flush)_(\d)$/.exec(name);
    if (m) return 'suit' + m[2];
    if (name in SUIT_OF_DRAGON_FLUSH) return 'suit' + SUIT_OF_DRAGON_FLUSH[name];
    return family;
  }

  /** others: [[p, group], ...]; fam1: the target's group (blendGroup). */
  Estimator.prototype.anyTarget = function (p1, fam1, others, turns) {
    if (!this.blend) return p1;
    var best = {}, pmax = 0, i, f;
    for (i = 0; i < others.length; i++) {
      var p = others[i][0];
      if (p > pmax) pmax = p;
      f = others[i][1];
      if (f === fam1) continue;
      if (!(f in best) || p > best[f]) best[f] = p;
    }
    var q = 1.0;
    for (f in best) q *= 1 - best[f];
    var pc = Math.min(0.995, Math.max(0.002, p1));
    var x = [1, Math.log(pc / (1 - pc)), 1 - q, Math.max(0, pmax - p1)];
    var sw = stageWeights(turns), z = 0.0;
    for (i = 0; i < sw.length; i++) {
      var a = this.blend[Math.min(sw[i][0], this.blend.length - 1)];
      z += sw[i][1] * (a[0] * x[0] + a[1] * x[1] + a[2] * x[2] + a[3] * x[3]);
    }
    return 1 / (1 + Math.exp(-z));
  };

  var PROGRESS_MAX_D = 6, PROGRESS_MIN_N = 50;

  /** [draw, pung, chow] useful fractions per turn at distance d on this plan's
   *  family (hands that have just arrived at that distance): the fitted row if
   *  it has enough records, else the pooled concealed or open row (CONC|d,
   *  OPEN|d), else the config default. Claims are 0 for concealed plans. */
  /** Steps the plan can only take with tiles of a few specific kinds (forced
   *  honour pungs; pung-only plans with no spare candidates): [[draw mass,
   *  claim mass]] in the order expected, the likeliest kind first, kinds
   *  growing in parallel (estimator.py hard_needs, 2026-12-10 chase study). */
  Estimator.hardNeeds = function (plan, c, melds, ctx) {
    var queues = [], melded = {}, i, k;
    if (plan.kind === 'orphans') {
      // thirteen orphans (2026-12-11; estimator.py hard_needs)
      var pair = false, once = 0;
      ORPHANS.forEach(function (t) {
        if (c[t] === 0) queues.push([[ctx.unseen[t], false]]);
        else if (c[t] >= 2) pair = true;
        else once += ctx.unseen[t];
      });
      if (!pair) queues.push([[once, false]]);
      return Estimator.parallel(queues);
    }
    if (plan.kind !== 'std') return [];
    melds.forEach(function (m) { if (m[0] !== 'chow') melded[m[1]] = true; });
    plan.forced.forEach(function (f) {
      if (melded[f]) return;
      var have = Math.min(c[f], 3), q = [];
      for (i = 0; i < 3 - have; i++) q.push([Math.max(0, ctx.unseen[f] - i), have + i === 2]);
      if (q.length) queues.push(q);
    });
    if (plan.mode === MODE_PUNGS) {
      var pairs = [], singles = [], sets = melds.length + plan.forced.length;
      for (k = 0; k < N_KINDS; k++) {
        if (!c[k] || plan.forced.indexOf(k) >= 0 || !plan.allowsKind(k)) continue;
        if (c[k] >= 3) sets++;
        else if (c[k] === 2) pairs.push(ctx.unseen[k]);
        else singles.push(ctx.unseen[k]);
      }
      var desc = function (a, b) { return b - a; };
      pairs.sort(desc); singles.sort(desc);
      var want = Math.max(0, 4 - sets);
      if (pairs.length) pairs.pop();            // the scarcest pair stays the eye
      else if (singles.length) queues.push([[singles.shift(), false]]);
      if (pairs.length + singles.length <= want) {
        pairs.forEach(function (u) { queues.push([[u, true]]); });
        singles.forEach(function (u) { queues.push([[u, false], [Math.max(0, u - 1), true]]); });
      }
    }
    return Estimator.parallel(queues);
  };

  /** Steps of kinds growing in parallel (see hardNeeds). */
  Estimator.parallel = function (queues) {
    var steps = [], i;
    while (queues.length) {
      var draw = 0, claim = 0, best = 0;
      for (i = 0; i < queues.length; i++) {
        var h = queues[i][0];
        draw += h[0];
        if (h[1]) claim += h[0];
        if (h[0] > queues[best][0][0]) best = i;
      }
      steps.push([draw, claim]);
      queues[best].shift();
      queues = queues.filter(function (q) { return q.length; });
    }
    return steps;
  };

  Estimator.prototype.typicalProgress = function (plan, d) {
    var k = Math.min(d, PROGRESS_MAX_D);
    var row = this.progress[plan.family + '|' + k];
    if (!row || row[3] < PROGRESS_MIN_N) row = this.progress[(plan.concealed ? 'CONC|' : 'OPEN|') + k];
    var pd, pp, pc;
    if (row) { pd = row[0]; pp = row[1]; pc = row[2]; }
    else {
      var i = Math.min(k, this.progDefault[0].length) - 1;
      pd = this.progDefault[0][i]; pp = this.progDefault[1][i]; pc = this.progDefault[2][i];
    }
    return plan.concealed ? [pd, 0.0, 0.0] : [pd, pp, pc];
  };

  /** [draw_mass, pung_mass, chow_mass]: unseen copies of tiles that advance
   *  the hand by drawing, by pung claim, by chow claim. */
  Estimator.prototype._useful = function (plan, c, melds, base, ctx) {
    var draw = 0, pung = 0, chow = 0, openPlan = !plan.concealed;
    var relSet = H.relevantKinds(c);
    if (!plan._allowedKinds) { plan._allowedKinds = []; for (var a = 0; a < N_KINDS; a++) if (plan.allowsKind(a)) plan._allowedKinds.push(a); }
    // restricted targets: any usable tile can help (estimator.py _useful, 2026-12-07)
    if (plan._allowedKinds.length < N_KINDS) plan._allowedKinds.forEach(function (a) { relSet.add(a); });
    // thirteen orphans: every missing orphan kind helps, held or not (2026-12-11)
    if (plan.kind === 'orphans') ORPHANS.forEach(function (t) { relSet.add(t); });
    var rel = Array.from(relSet).sort(function (a, b) { return a - b; });
    for (var i = 0; i < rel.length; i++) {
      var t = rel[i], u = ctx.unseen[t];
      if (u <= 0 || !plan.allowsKind(t)) continue;
      c[t]++;
      var better = plan.shanten(c, melds) < base;
      c[t]--;
      if (!better) continue;
      draw += u;
      if (!openPlan) continue;
      if (c[t] >= 2 && plan.allowsMeld('pung', t)) pung += u;
      else if (t < 27) {
        var r = t % 9;
        for (var low = t - 2; low <= t; low++) {
          var lr = r - (t - low);
          if (lr >= 0 && lr <= 6) {
            var ok = true;
            for (var x = low; x < low + 3; x++) if (x !== t && !c[x]) ok = false;
            if (ok && plan.allowsMeld('chow', low)) { chow += u; break; }
          }
        }
      }
    }
    return [draw, pung, chow];
  };

  var RARE_FAN_SHARE = 0.1;

  /** Fan beyond the plan's own the hand can still pick up, apart from a
   *  self-draw: unseen seat flowers and value honours the plan does not
   *  already count, melded or held with copies left (estimator.py fan_open). */
  Estimator.prototype.fanOpen = function (plan, c, melds, ctx) {
    var n = ctx.flowerOpen;
    if (plan.mode === MODE_CHOWS) return n;
    var melded = {};
    melds.forEach(function (m) { if (m[0] !== 'chow') melded[m[1]] = 1; });
    for (var key in ctx.values) {
      var h = +key;
      if (plan.forced.indexOf(h) >= 0 || !plan.allowsKind(h)) continue;
      if (melded[h] || (c[h] >= 1 && c[h] + ctx.unseen[h] >= 3)) n += ctx.values[key];
    }
    return n;
  };

  /** Chance of each extra fan the hand could still pick up (estimator.py gain_sources). */
  Estimator.prototype.gainSources = function (plan, c, melds, ctx, ready) {
    var total = ctx.total, turns = Math.max(1, ctx.turns), b = this.bias;
    function hit(m, claims) {
      var r = Math.min(1.0, m * (1.0 + 3.0 * b * claims) / total);
      return 1.0 - Math.pow(1.0 - r, turns);
    }
    var qs = [], j;
    for (j = 0; j < ctx.flowerOpen; j++) qs.push(hit(1, 0));
    if (ready || plan.mode === MODE_CHOWS) return qs;
    var melded = {};
    melds.forEach(function (m) { if (m[0] !== 'chow') melded[m[1]] = 1; });
    var claims = plan.concealed ? 0 : 1;
    Object.keys(ctx.values).map(Number).sort(function (a, b2) { return a - b2; }).forEach(function (h) {
      if (plan.forced.indexOf(h) >= 0 || !plan.allowsKind(h)) return;
      var u = ctx.unseen[h], q;
      if (melded[h]) q = 1.0;
      else if (c[h] >= 2 && u >= 1) q = hit(u, claims);
      else if (c[h] === 1 && u >= 2) q = hit(u, 0) * hit(u - 1, claims) * 0.5;
      else return;
      for (var f = 0; f < ctx.values[h]; f++) qs.push(q);
    });
    return qs;
  };

  /** P(at least k of the independent sources qs come in). */
  Estimator.prototype.atLeast = function (qs, k) {
    if (k <= 0) return 1.0;
    if (k > qs.length) return 0.0;
    var dist = [1.0];
    qs.forEach(function (q) {
      var nxt = new Array(dist.length + 1).fill(0.0);
      for (var j = 0; j < dist.length; j++) { nxt[j] += dist[j] * (1.0 - q); nxt[j + 1] += dist[j] * q; }
      dist = nxt;
    });
    var s = 0.0;
    for (var j = k; j < dist.length; j++) s += dist[j];
    return s;
  };

  Estimator.prototype._typicalWait = function (plan) {
    if (plan.kind === 'seven_pairs') return this.typical.seven_pairs;
    if (plan.kind === 'orphans') return this.typical.thirteen_orphans;
    return this.typical.standard;
  };

  /** [P(this bot wins), P(an opponent wins first)] pursuing `plan` from a 13-tile hand. */
  Estimator.prototype.rawFull = function (plan, c, melds, ctx, dist) {
    var s = dist === undefined || dist === null ? plan.shanten(c, melds) : dist;
    if (s >= INF || (ctx.turns <= 0 && s > 0))
      return [0.0, 1.0 - Math.pow(1.0 - ctx.hazard, Math.max(1, ctx.turns))];
    var total = ctx.total, b = this.bias, ts, rn;
    var mf = this.minFan;
    if (s === 0) {
      var lw = ctx.legalWaits(c, melds);
      ts = lw[0]; rn = lw[1];
      if (ctx.flowerOpen) {
        // A wait short of the minimum still wins if a seat flower comes first
        // (estimator.py, user's screenshot hand 18, 2026-12-07).
        var q0 = this.gainSources(plan, c, melds, ctx, true), self = this;
        ctx.waitFans(c, melds).forEach(function (x) {
          if (x[1] >= 0 && x[1] < mf) ts += x[0] * self.atLeast(q0, mf - x[1]);
          if (x[2] >= 0 && x[2] < mf) rn += x[0] * self.atLeast(q0, mf - x[2]);
        });
      }
    } else {
      var w = this._typicalWait(plan);
      var missing = Math.max(0, mf - plan.fan - ctx.flowerFan);
      var i = Math.min(missing, this.legalTsumo.length - 1);
      ts = w * this.legalTsumo[i];
      rn = w * this.legalRon[i];
      if (missing) {
        // Cap the typical share by the chance this hand's own sources supply
        // the missing fan, with a floor for rare luck (estimator.py, hands 16-18).
        var qs = this.gainSources(plan, c, melds, ctx, false);
        var lt = this.legalTsumo, lr = this.legalRon;
        ts = w * Math.min(lt[i], Math.max(this.atLeast(qs, missing - 1), lt[lt.length - 1] * RARE_FAN_SHARE));
        rn = w * Math.min(lr[i], Math.max(this.atLeast(qs, missing), lr[lr.length - 1] * RARE_FAN_SHARE));
      }
    }
    var hard = [];
    if (s > 0 && this.hardGaps) {
      // the scarcest specific tiles fill the last slots: the winning tile, then
      // the steps just before it (estimator.py)
      hard = Estimator.hardNeeds(plan, c, melds, ctx);
      hard = hard.slice(Math.max(0, hard.length - (s + 1)));
      if (hard.length) {
        var uw = hard[hard.length - 1][0], tw = this._typicalWait(plan);
        if (uw < tw) { ts *= uw / tw; rn *= uw / tw; }
      }
    }
    var pWin = 1.0 - (1.0 - ts / total) * Math.pow(1.0 - b * rn / total, 3);
    // After a pung or chow the first turn has no draw of our own.
    var pWinFirst = ctx.skipDraw ? 1.0 - Math.pow(1.0 - b * rn / total, 3) : pWin;
    var q = new Array(s + 1).fill(0.0), qFirst = new Array(s + 1).fill(0.0), d;
    if (s > 0) {
      // First step: this hand's own useful tiles. Later steps: the typical
      // rate for the plan family at that distance (see estimator.py).
      var u = this._useful(plan, c, melds, s, ctx);
      for (d = 1; d <= s; d++) {
        var pd, pp, pc;
        if (d === s) {
          pd = u[0] / total; pp = b * u[1] / total; pc = b * u[2] / total;
          // shrink the own draw rate toward the typical rate (estimator.py)
          var typ = this.typicalProgress(plan, d)[0];
          if (typ > 0 && pd > 0) pd = typ * Math.pow(pd / typ, this.firstStepPower);
        }
        else if (d < hard.length) {
          var hs = hard[hard.length - 1 - d];
          pd = hs[0] / total; pp = plan.concealed ? 0.0 : b * hs[1] / total; pc = 0.0;
        }
        else { var tp = this.typicalProgress(plan, d); pd = tp[0]; pp = b * tp[1]; pc = b * tp[2]; }
        var noClaim = Math.pow(1.0 - pp, 3) * (this.chowLeftOnly ? 1.0 - pc : Math.pow(1.0 - pc, 3));
        q[d] = 1.0 - (1.0 - pd) * noClaim;
        qFirst[d] = ctx.skipDraw ? 1.0 - noClaim : q[d];
      }
    }
    var v = new Array(s + 1).fill(0.0);
    v[s] = 1.0;
    var alive = 1.0, win = 0.0, opp = 0.0, notwon = 1.0;
    var keep = 1.0 - ctx.hazard, turns = Math.max(1, ctx.turns);
    for (var n = 0; n < turns; n++) {
      var pw = n === 0 ? pWinFirst : pWin, qq = n === 0 ? qFirst : q;
      var ww = v[0] * pw;
      win += alive * ww;
      v[0] -= ww;
      notwon -= ww;
      for (d = 1; d <= s; d++) {
        var m = v[d] * qq[d];
        v[d] -= m;
        v[d - 1] += m;
      }
      opp += alive * ctx.hazard * notwon;
      alive *= keep;
    }
    return [win, opp];
  };

  Estimator.prototype.raw = function (plan, c, melds, ctx, dist) { return this.rawFull(plan, c, melds, ctx, dist)[0]; };

  /** Piecewise-linear through (0, 0) and the (raw, observed) points; past the
   *  last point it rises one for one (capped below 1). */
  function interp(pts, p) {
    var x0 = 0.0, y0 = 0.0;
    for (var i = 0; i < pts.length; i++) {
      var x = pts[i][0], y = pts[i][1];
      if (p <= x) {
        if (x <= x0) return y;
        return y0 + (y - y0) * (p - x0) / (x - x0);
      }
      x0 = x; y0 = y;
    }
    return Math.min(0.999, y0 + (p - x0));
  }

  var STAGE_EDGES = [4, 8, 12];           // correction curves by turns left: 0-4, 5-8, 9-12, 13+
  function stageOf(turns) {
    for (var i = 0; i < STAGE_EDGES.length; i++) if (turns <= STAGE_EDGES[i]) return i;
    return STAGE_EDGES.length;
  }

  /** Correct a raw estimate with the curve for the stage of the hand (turns
   *  left), per family, blended with the pooled curve; tenpai hands have
   *  their own curves (estimator.py). */
  // Typical turns left in each stage; lookups blend the two neighbouring
  // stage curves between these points so the estimate does not jump when a
  // hand crosses into the next stage (estimator.py stage_weights).
  var STAGE_CENTRES = [2.0, 6.5, 10.5, 16.0];
  function stageWeights(turns) {
    var c = STAGE_CENTRES, n = c.length;
    if (turns <= c[0]) return [[0, 1.0]];
    if (turns >= c[n - 1]) return [[n - 1, 1.0]];
    for (var i = 0; i < n - 1; i++) {
      if (turns < c[i + 1]) {
        var w = (turns - c[i]) / (c[i + 1] - c[i]);
        return [[i, 1.0 - w], [i + 1, w]];
      }
    }
    return [[n - 1, 1.0]];
  }

  Estimator.prototype.calibrated = function (p, plan, turns, dist) {
    var sw = stageWeights(turns), out = 0.0;
    for (var j = 0; j < sw.length; j++)
      out += sw[j][1] * this._calibratedKey(p, plan, 'T' + sw[j][0] + (dist === 0 ? 'w' : ''));
    return out;
  };

  Estimator.prototype._calibratedKey = function (p, plan, k) {
    var pooled = this.table['ALL|' + k];
    var base = pooled && pooled.length ? interp(pooled, p) : p;
    var fam = this.table[plan.family + '|' + k];
    if (!fam || !fam.length) return base;
    var n = 0;
    for (var i = 0; i < fam.length; i++) n += fam[i][2];
    var w = n / (n + 500.0);              // thin family data leans on the pooled curve
    return w * interp(fam, p) + (1 - w) * base;
  };

  Estimator.prototype.estimate = function (plan, c, melds, ctx, dist) {
    var s = dist === undefined || dist === null ? plan.shanten(c, melds) : dist;
    if (s >= INF) return 0.0;
    return this.calibrated(this.raw(plan, c, melds, ctx, s), plan, ctx.turns, s);
  };

  // =====================================================================
  // Value model (value_model.py)
  // =====================================================================
  var FAMILY_ANCHOR = {
    cheap_concealed: 54, all_chows_concealed: 54, standard_concealed: 54,
    standard_open: 54, value_pungs: 65, dragons_winds: 65,
    half_flush: 98, seven_pairs: 115, all_pungs: 131, full_flush: 302 };

  /** opts: {table: TABLES entry or null, policy} */
  function ValueModel(rules, opts) {
    opts = opts || {};
    this.rules = rules;
    var bias = rules.adaptive.discard_bias;
    this.wRon = 3.0 * bias;               // relative weight of discard wins per tile
    this.s = 1.0 / (1.0 + this.wRon);     // self-draw share
    this.minFan = rules.table.min_fan;
    if (!opts.untuned) checkTable(opts.table, rules, opts.policy || 'WIN');
    this.table = opts.table ? opts.table.table : {};
    this.L = opts.table && opts.table.L ? opts.table.L : null;   // fitted payment per non-winner
    this.lossTab = opts.table && opts.table.loss ? opts.table.loss : {};   // loss per unit of P_opp (ev_sim.fit_loss)
    this._ctx = null;
    this._cache = null;
  }
  ValueModel.prototype.v0 = function (g) {
    g = Math.max(g, this.minFan);
    return (1 - this.s) * H.winnerTake(false, this.rules) * H.basePoints(g, this.rules) +
      this.s * H.winnerTake(true, this.rules) * H.basePoints(g + 1, this.rules);
  };
  ValueModel.prototype.guaranteedFan = function (plan, ctx) { return plan.fan + ctx.flowerFan; };
  ValueModel.prototype.prior = function (plan, g) {
    var a = FAMILY_ANCHOR[plan.family] || 0;
    return Math.max(a, this.v0(g));
  };
  /** Exact V for a tenpai 13-tile hand, or null if no legal live wait. */
  ValueModel.prototype.exact = function (c, melds, ctx) {
    if (this._ctx !== ctx) { this._ctx = ctx; this._cache = new Map(); }
    var key = c.join(',') + '|' + meldsKey(melds);
    if (this._cache.has(key)) return this._cache.get(key);
    var k = melds.length, rules = this.rules, sp = rules.house_rules.seven_pairs.enabled !== false;
    var num = 0.0, den = 0.0, self = this;
    var routes = [[true, 1.0], [false, this.wRon]];
    candidates(c).forEach(function (t) {
      var u = ctx.unseen[t];
      if (u <= 0 || c[t] >= 4) return;
      c[t]++;
      if (H.isComplete(c, k, sp)) {
        for (var i = 0; i < 2; i++) {
          var selfDraw = routes[i][0], w = routes[i][1];
          var s = H.score(c, melds, H.makeCtx(t, { selfDraw: selfDraw, seat: ctx.seat, prevailing: ctx.prevailing, flowers: ctx.flowers }), rules);
          if (s !== null && s.fan >= self.minFan) {
            var pay = H.winnerTake(selfDraw, rules) * H.basePoints(s.fan, rules);
            num += u * w * pay;
            den += u * w;
          }
        }
      }
      c[t]--;
    });
    var v = den ? num / den : null;
    this._cache.set(key, v);
    return v;
  };
  var LOSS_SHRINK = 300;
  /** Points expected to be paid per unit of P_opp on this target, by family and
   *  stage (turns left); value_model.py loss. */
  ValueModel.prototype.loss = function (plan, turns, fallback) {
    var t = this.lossTab;
    if (!Object.keys(t).length) return fallback;
    var base = t.ALL === undefined ? fallback : t.ALL[0];
    var fam = t[plan.family + '|*'];
    if (fam !== undefined) base = (fam[1] * fam[0] + LOSS_SHRINK * base) / (fam[1] + LOSS_SHRINK);
    var cell = t[plan.family + '|T' + stageOf(turns)];
    if (cell === undefined) return base;
    return (cell[1] * cell[0] + LOSS_SHRINK * base) / (cell[1] + LOSS_SHRINK);
  };
  ValueModel.prototype.value = function (plan, c, melds, ctx, dist) {
    if (dist === 0) {
      var v = this.exact(c, melds, ctx);
      if (v !== null) return v;
    }
    var g = this.guaranteedFan(plan, ctx);
    var pr = this.prior(plan, g);
    if (!Object.keys(this.table).length) return pr;
    var fam = this.table[plan.family + '|*'];
    var base = fam === undefined ? pr : (fam[1] * fam[0] + 30 * pr) / (fam[1] + 30);
    var cell = this.table[plan.family + '|' + Math.min(g, 7) + '|' + Math.min(dist, 6)];   // distances 1-6, non-increasing (ev_sim.fit_v)
    if (cell === undefined) return base;
    return (cell[1] * cell[0] + 30 * base) / (cell[1] + 30);
  };

  // =====================================================================
  // Human-like noise
  // =====================================================================
  /** Difficulty levels: the judgement-noise sigma and the share of profitable
   *  claims passed up. Level 2 is the agreed main setting. */
  var DIFFICULTY = [
    { level: 0, name: 'Exact', sigma: 0, missClaims: 0 },
    { level: 1, name: 'Sharp', sigma: 0.15, missClaims: 0.03 },
    { level: 2, name: 'Normal', sigma: 0.25, missClaims: 0.03 },
    { level: 3, name: 'Loose', sigma: 0.30, missClaims: 0.03 }];
  var DEFAULT_DIFFICULTY = 2;

  /** difficulty: level 0..3, or {sigma, missClaims}. */
  function noiseSettings(difficulty) {
    if (difficulty === undefined || difficulty === null) difficulty = DEFAULT_DIFFICULTY;
    if (typeof difficulty === 'object')
      return { sigma: +difficulty.sigma || 0, missClaims: difficulty.missClaims === undefined ? (difficulty.sigma > 0 ? 0.03 : 0) : +difficulty.missClaims };
    var d = DIFFICULTY[difficulty];
    if (!d) throw new Error('unknown difficulty ' + difficulty + ' (use 0-3 or {sigma, missClaims})');
    return { sigma: d.sigma, missClaims: d.missClaims };
  }

  function gauss(rng) {
    var u = 0;
    while (u === 0) u = rng.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * rng.random());
  }

  // =====================================================================
  // Standard bot (adaptive_bot.py)
  // =====================================================================
  function cmpKey(a, b) {                 // lexicographic compare of numeric tuples
    for (var i = 0; i < a.length; i++) { if (a[i] > b[i]) return 1; if (a[i] < b[i]) return -1; }
    return 0;
  }

  /** o: {rules, rng, estimator, difficulty} */
  function StandardBot(o) {
    this.type = 'standard';
    this.rules = o.rules;
    this.rng = o.rng;
    this.est = o.estimator;
    var ad = o.rules.adaptive;
    if (ad.safety && ad.safety.enabled) throw new Error('defence (adaptive.safety.enabled) is not ported; it is off by decision');
    this.prune = ad.prune_distance;
    this.mRel = ad.switch_margin_rel;
    this.mAbs = ad.switch_margin_abs;
    this.sevenPairs = o.rules.house_rules.seven_pairs.enabled !== false;
    var ns = noiseSettings(o.difficulty);
    this.sigma = ns.sigma;
    this.missClaims = ns.missClaims;
    this._noise = null;
    this.target = null;
    this.targetFamily = null;
    this.targetAtDeal = null;
    this.switches = 0;
    this.lastEstimate = null;
    this.missedClaims = 0;
    this.claimsMade = 0;
    this.multiTarget = !!o.multiTarget;   // score backups too (chunk 2a option, off by default)
  }

  /** Start a decision: fresh noise multipliers (drawn lazily, once per target). */
  StandardBot.prototype._begin = function () { this._noise = this.sigma > 0 ? {} : null; };
  StandardBot.prototype._mult = function (name, which) {
    if (!this._noise) return 1;
    var key = which + ':' + name, m = this._noise[key];
    if (m === undefined) m = this._noise[key] = Math.exp(this.sigma * gauss(this.rng));
    return m;
  };

  StandardBot.prototype._plans = function (state, seat, c, melds) {
    return fullMenu(c, melds, 27 + seat, state.prevailing, this.sevenPairs);
  };
  StandardBot.prototype._ctx = function (state, seat) { return new TurnContext(state, seat, this.rules); };

  /** Score one plan at distance d (higher is better, before hysteresis). */
  StandardBot.prototype._utility = function (pl, c, melds, ctx, d) {
    var p = this.est.estimate(pl, c, melds, ctx, d);
    if (this._noise) p = Math.min(1, p * this._mult(pl.name, 'P'));
    return [p, p, p];
  };
  StandardBot.prototype._bonus = function (u) { return u * (1 + this.mRel) + this.mAbs; };

  /** Best target for a 13-tile hand: [score, p, dist, fan, plan]; the score
   *  includes the hysteresis bonus for the current target. */
  /** lo: prune reference (targets more than prune steps beyond it are
   *  skipped); defaults to this hand's closest target. See _floor. */
  StandardBot.prototype._evaluate = function (c, melds, plans, ctx, loRef) {
    var dists = new Array(plans.length), lo = INF, i;
    for (i = 0; i < plans.length; i++) { dists[i] = plans[i].shanten(c, melds); if (dists[i] < lo) lo = dists[i]; }
    if (lo >= INF) return [0.0, 0.0, INF, 0, null, 0.0];
    if (loRef !== undefined) lo = loRef;
    var best = null, total = 0.0, seen = this.multiTarget ? [] : null;
    for (i = 0; i < plans.length; i++) {
      var d = dists[i], pl = plans[i];
      if (d > lo + this.prune) continue;
      var up = this._utility(pl, c, melds, ctx, d), sc = up[0];
      total += up[2];
      if (seen) seen.push([up[1], blendGroup(pl.name, pl.family), up[2], pl]);
      if (pl.name === this.target) sc = this._bonus(sc);
      var key = [sc, -d, pl.fan];
      if (best === null || cmpKey(key, best.key) > 0) best = { key: key, p: up[1], d: d, pl: pl, g: up[2] };
    }
    var score = best.key[0];
    if (seen) {
      // Multi-target option (2026-12-08, off by default; chunk 2a): add the
      // extra win chance the backups give (Estimator.anyTarget minus the
      // target's own), valued at the backups' win-weighted average payout.
      var others = [], sp = 0.0, sg = 0.0;
      for (i = 0; i < seen.length; i++) {
        if (seen[i][3] === best.pl) continue;
        others.push(seen[i]); sp += seen[i][0]; sg += seen[i][2];
      }
      var pAny = this.est.anyTarget(best.p, blendGroup(best.pl.name, best.pl.family), others, ctx.turns);
      score += (pAny - best.p) * (sp > 0 ? sg / sp : 0.0);
    }
    // last: backup, what the other targets still offer; breaks exact ties between discards (hand 19)
    return [score, best.p, best.d, best.key[2], best.pl, total - best.g];
  };

  /** Closest any target gets after the best discard from a 14-tile hand. All
   *  discards share the prune window this sets (adaptive_bot.py _floor,
   *  2026-12-07): otherwise a discard that brought a cheap hand nearer also
   *  dropped long shots, and near-identical discards got different targets. */
  StandardBot.prototype._floor = function (c, melds, plans) {
    var lo = INF;
    for (var t = 0; t < N_KINDS; t++) {
      if (!c[t]) continue;
      c[t]--;
      for (var i = 0; i < plans.length; i++) { var d = plans[i].shanten(c, melds); if (d < lo) lo = d; }
      c[t]++;
    }
    return lo;
  };

  /** Chance of winning with any target for a 13-tile hand whose EV-best
   *  target is `best` (a plan), over the same window as _evaluate. */
  StandardBot.prototype.anyTargetChance = function (c, melds, plans, ctx, lo, best, p1) {
    var others = [];
    for (var i = 0; i < plans.length; i++) {
      var pl = plans[i];
      if (pl === best) continue;
      var d = pl.shanten(c, melds);
      if (d >= INF || d > lo + this.prune) continue;
      others.push([this._utility(pl, c, melds, ctx, d)[1], blendGroup(pl.name, pl.family)]);
    }
    return this.est.anyTarget(p1, blendGroup(best.name, best.family), others, ctx.turns);
  };

  StandardBot.prototype._bestAfterDiscard = function (c, melds, plans, ctx, loRef) {
    var best = null, lo = loRef === undefined ? this._floor(c, melds, plans) : loRef;
    for (var t = 0; t < N_KINDS; t++) {
      if (!c[t]) continue;
      c[t]--;
      var r = this._evaluate(c, melds, plans, ctx, lo);
      c[t]++;
      if (best === null || r[0] > best[0] || (r[0] === best[0] && -r[2] > -best[2])) best = r;
    }
    return best;
  };

  StandardBot.prototype._setTarget = function (plan, p) {
    var name = plan ? plan.name : null;
    if (this.target !== null && name !== this.target) this.switches++;
    if (this.targetAtDeal === null) this.targetAtDeal = plan ? plan.family : null;
    this.target = name;
    this.targetFamily = plan ? plan.family : null;
    this.lastEstimate = p;
  };

  /** Rows [tile, [score, p, dist, fan, plan]] for every candidate discard. */
  StandardBot.prototype.discardRows = function (state, seat) {
    var pl = state.players[seat], c = pl.counts, melds = pl.melds;
    var ctx = this._ctx(state, seat), plans = this._plans(state, seat, c, melds), rows = [];
    var lo = this._floor(c, melds, plans);
    for (var d = 0; d < N_KINDS; d++) {
      if (!c[d]) continue;
      c[d]--;
      var r = this._evaluate(c, melds, plans, ctx, lo);
      c[d]++;
      rows.push([d, r]);
    }
    return rows;
  };

  function rowKey(row) { return [row[1][0], -row[1][2], row[1][3], Math.round(row[1][5] * 1e9) / 1e9]; }

  StandardBot.prototype.decideDiscard = function (state, seat) {
    this._begin();
    var rows = this.discardRows(state, seat);
    var top = rowKey(rows[0]), i;
    for (i = 1; i < rows.length; i++) if (cmpKey(rowKey(rows[i]), top) > 0) top = rowKey(rows[i]);
    var bestRows = rows.filter(function (r) { return cmpKey(rowKey(r), top) === 0; });
    var choice = bestRows.length === 1 ? bestRows[0] : this.rng.choice(bestRows);
    this._setTarget(choice[1][4], choice[1][1]);
    return choice[0];
  };

  StandardBot.prototype._claimMargin = function () { return this.mAbs; };
  StandardBot.prototype.decideCall = function (state, seat, discard, options) {
    this._begin();
    var pl = state.players[seat], c = pl.counts, melds = pl.melds;
    var ctx = this._ctx(state, seat), plans = this._plans(state, seat, c, melds);
    var cur = this._evaluate(c, melds, plans, ctx);
    // A claim cannot be undone: it must beat passing by the target-switch margin (adaptive_bot.py, hand 17)
    var best = cur[0] + this._claimMargin(), choice = null;
    var mplans = plans.filter(function (p) { return !p.concealed; });
    // A pung or chow takes the place of our next draw, so the hand after it
    // is judged without a draw of our own on the first turn; a kong gets a
    // replacement draw (adaptive_bot.py decide_call).
    var ctxClaim = ctx.afterClaim();
    // Passing and claiming are judged over the same window of targets
    // (adaptive_bot.py, user's screenshot hand 23).
    var own = INF, margin = this._claimMargin(), j;
    for (j = 0; j < plans.length; j++) own = Math.min(own, plans[j].shanten(c, melds));
    for (var i = 0; i < options.length; i++) {
      var opt = options[i], take, newm, x;
      if (opt === 'kong') { take = [discard, discard, discard]; newm = melds.concat([['kong', discard, false]]); }
      else if (opt === 'pung') { take = [discard, discard]; newm = melds.concat([['pung', discard, false]]); }
      else {
        var low = opt[1];
        take = [];
        for (x = low; x < low + 3; x++) if (x !== discard) take.push(x);
        newm = melds.concat([['chow', low, false]]);
      }
      take.forEach(function (t) { c[t]--; });
      var r = null, bar = cur[0] * (1 + this.mRel) + margin;
      if (!mplans.length) r = null;
      else if (opt === 'kong') r = this._evaluate(c, newm, mplans, ctx);
      else {
        var lo = Math.max(own, this._floor(c, newm, mplans));
        r = this._bestAfterDiscard(c, newm, mplans, ctxClaim, lo);
        if (lo !== own && own < INF) {
          take.forEach(function (t) { c[t]++; });
          bar = this._evaluate(c, melds, plans, ctx, lo)[0] * (1 + this.mRel) + margin;
          take.forEach(function (t) { c[t]--; });
        }
      }
      take.forEach(function (t) { c[t]++; });
      if (r !== null && r[0] > Math.max(best, bar)) { best = r[0]; choice = opt; }
    }
    if (choice !== null && this.missClaims > 0 && this.rng.random() < this.missClaims) {
      this.missedClaims++;
      return null;
    }
    if (choice !== null) this.claimsMade++;
    return choice;
  };

  StandardBot.prototype.decideKong = function (state, seat, options) {
    this._begin();
    var pl = state.players[seat], c = pl.counts, melds = pl.melds;
    var ctx = this._ctx(state, seat), plans = this._plans(state, seat, c, melds);
    var cur = this._bestAfterDiscard(c, melds, plans, ctx);
    var mplans = plans.filter(function (p) { return !p.concealed; });
    for (var i = 0; i < options.length; i++) {
      var kind = options[i][0], t = options[i][1], newm;
      if (kind === 'concealed') { c[t] -= 4; newm = melds.concat([['kong', t, true]]); }
      else {
        c[t] -= 1;
        newm = melds.map(function (m) { return m[0] === 'pung' && m[1] === t && !m[2] ? ['kong', t, false] : m; });
      }
      var r = this._evaluate(c, newm, mplans, ctx);
      c[t] += kind === 'concealed' ? 4 : 1;
      if (r[0] >= cur[0]) return options[i];
    }
    return null;
  };

  /** Always takes a legal win (noise never declines one). */
  StandardBot.prototype.decideWin = function () { return true; };

  StandardBot.prototype.stats = function () {
    return { type: this.type, target: this.target, targetAtDeal: this.targetAtDeal, switches: this.switches,
      claimsMade: this.claimsMade, missedClaims: this.missedClaims };
  };

  // =====================================================================
  // EV bot and gambler (ev_bot.py): EV = P x V^alpha - P_opp x L
  // =====================================================================
  /** o: {rules, rng, estimator, valueModel, difficulty, alpha (1 = EV, 1.5 = gambler)} */
  function EVBot(o) {
    StandardBot.call(this, o);
    var ev = o.rules.ev;
    this.type = o.alpha && o.alpha !== 1 ? 'gambler' : 'ev';
    this.vm = o.valueModel;
    // fitted with the V table (ev_bot.py); config ev.L only as a fallback
    this.L = o.valueModel && o.valueModel.L ? o.valueModel.L : ev.L;
    this.alpha = o.alpha || 1.0;
    if (ev.prune_distance !== undefined) this.prune = ev.prune_distance;
    if (ev.switch_margin_rel !== undefined) this.mRel = ev.switch_margin_rel;
    this.mAbsPts = ev.switch_margin_points === undefined ? 0.5 : ev.switch_margin_points;
    this.upgrades = 0;
    this.downgrades = 0;
    this._plan = null;
  }
  EVBot.prototype = Object.create(StandardBot.prototype);
  EVBot.prototype.constructor = EVBot;

  EVBot.prototype._utility = function (pl, c, melds, ctx, d) {
    var rf = this.est.rawFull(pl, c, melds, ctx, d);
    var p = this.est.calibrated(rf[0], pl, ctx.turns, d);
    var v = this.vm.value(pl, c, melds, ctx, d);
    if (this._noise) {
      p = Math.min(1, p * this._mult(pl.name, 'P'));
      v = v * this._mult(pl.name, 'V');
    }
    var vv = this.alpha === 1.0 ? v : Math.pow(v, this.alpha);
    return [p * vv - rf[1] * this.vm.loss(pl, ctx.turns, this.L) + this.L, p, p * vv];      // shifted by L so it stays non-negative; last: win part (backups)
  };
  EVBot.prototype._claimMargin = function () { return this.mAbsPts; };
  EVBot.prototype._bonus = function (u) { return u * (1 + this.mRel) + this.mAbsPts; };

  EVBot.prototype._setTarget = function (plan, p) {
    var old = this._plan;
    StandardBot.prototype._setTarget.call(this, plan, p);
    if (old !== null && plan !== null && plan.name !== old.name) {
      var vo = this.vm.prior(old, old.fan), vn = this.vm.prior(plan, plan.fan);
      if (vn > vo * 1.05) this.upgrades++;
      else if (vn < vo / 1.05) this.downgrades++;
    }
    this._plan = plan;
  };

  EVBot.prototype.stats = function () {
    var s = StandardBot.prototype.stats.call(this);
    s.upgrades = this.upgrades;
    s.downgrades = this.downgrades;
    return s;
  };

  // =====================================================================
  // Shared estimators and registration
  // =====================================================================
  var POLICY = { standard: 'WIN', ev: 'EV-A', gambler: 'EV-A' };   // gambler reuses the EV-A tables
  var shared = new WeakMap();

  /** Estimators and value models are shared per rules object (they hold
   *  only the tables and settings, no per-player state). */
  function modelsFor(rules) {
    var m = shared.get(rules);
    if (!m) {
      var set = pickTables(rules);
      var build = function (untuned) {
        return {
          win: new Estimator(rules, { table: set.tables.standard_P, policy: 'WIN', untuned: untuned }),
          ev: new Estimator(rules, { table: set.tables.ev_P, policy: 'EV-A', untuned: untuned }),
          vm: new ValueModel(rules, { table: set.tables.ev_V, policy: 'EV-A', untuned: untuned }),
          untuned: untuned, tableSet: set.name
        };
      };
      // House rules without their own fitted tables (2026-12-08) play with the
      // closest fitted set, and the interface says so (m.untuned).
      try { m = build(!set.exact); }
      catch (e) { if (e.name !== 'CalibrationMismatch') throw e; m = build(true); }
      shared.set(rules, m);
    }
    return m;
  }

  /** The fitted table set for these rules (2026-12-08): the standard tables,
   *  or a house-rule set from TABLES.variants. Exact match first; otherwise
   *  the set with the fewest differing rule settings (ties go to the
   *  standard tables), with exact false. */
  function pickTables(rules) {
    var sets = [{ name: 'standard', tables: TABLES || {} }];
    ((TABLES && TABLES.variants) || []).forEach(function (v) { sets.push({ name: v.name, tables: v }); });
    var want = rulesKey(rules, 'WIN'), best = null;
    sets.forEach(function (s) {
      var e = s.tables.standard_P;
      if (!e || !e.rules) return;
      var have = Object.assign({ policy: 'WIN' }, e.rules), d = 0;
      Object.keys(want).concat(Object.keys(have)).forEach(function (k, i, all) {
        if (all.indexOf(k) === i && have[k] !== want[k]) d++;
      });
      if (!best || d < best.d) best = { name: s.name, tables: s.tables, d: d };
    });
    if (!best) return { name: 'none', tables: TABLES || {}, exact: true };   // identity tables: nothing to mismatch
    return { name: best.name, tables: best.tables, exact: best.d === 0 };
  }

  /** spec: {type: 'standard'|'ev'|'gambler', difficulty: 0..3 or {sigma, missClaims}} */
  function makeBot(spec, rng, rules) {
    var m = modelsFor(rules), o = { rules: rules, rng: rng, difficulty: spec.difficulty,
      multiTarget: spec.multiTarget || spec.type === 'ev_multi' };
    if (spec.type === 'standard') { o.estimator = m.win; return new StandardBot(o); }
    o.estimator = m.ev;
    o.valueModel = m.vm;
    o.alpha = spec.type === 'gambler' ? (spec.alpha || 1.5) : 1.0;
    return new EVBot(o);
  }

  ['standard', 'ev', 'gambler'].forEach(function (t) { H.registerBot(t, makeBot); });
  H.registerBot('ev_multi', makeBot);     // EV bot with the multi-target option on (testing)

  return {
    Plan: Plan, familyOf: familyOf, standardPlans: standardPlans, fullMenu: fullMenu,
    valueHonors: valueHonors, SEVEN_PAIRS_PLAN: SEVEN_PAIRS_PLAN,
    TurnContext: TurnContext, Estimator: Estimator, ValueModel: ValueModel,
    rulesKey: rulesKey, checkTable: checkTable, interp: interp,
    StandardBot: StandardBot, EVBot: EVBot, makeBot: makeBot, modelsFor: modelsFor, pickTables: pickTables, blendGroup: blendGroup,
    DIFFICULTY: DIFFICULTY, DEFAULT_DIFFICULTY: DEFAULT_DIFFICULTY, noiseSettings: noiseSettings,
    POLICY: POLICY, TABLES: TABLES
  };
});
