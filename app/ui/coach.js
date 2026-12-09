/*
 * Coach (milestone 4): what the EV bot's estimator thinks of each discard.
 *
 * For every distinct tile you could discard, the coach evaluates the 13-tile
 * hand that is left exactly as an exact (noise-free) EV bot would:
 *   p     calibrated chance of winning the hand, pursuing the best target
 *   v     expected payout if that target wins (exact once you are ready)
 *   pOpp  chance an opponent wins first
 *   ev    p x v - pOpp x L, the EV bot's own score (L from the rules)
 *   danger  a display-only estimate of the chance the discard deals in (see dealInRisk)
 * It sees only what you can see (your hand, the discards and exposed sets).
 *
 * Works as a classic <script> (window.HKMJ_COACH) and as a Node module.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports)
    module.exports = factory(require('../engine/hkmj-engine.js'), require('../engine/hkmj-bots.js'));
  else root.HKMJ_COACH = factory(root.HKMJ, root.HKMJ_BOTS);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, B) {
  'use strict';

  var SUIT = ['Characters', 'Dots', 'Bamboo'];
  var HONOUR = { 27: 'East', 28: 'South', 29: 'West', 30: 'North', 31: 'Red dragon', 32: 'Green dragon', 33: 'White dragon' };
  function honour(h) { h = +h; return HONOUR[h] + (h < 31 ? ' wind' : ''); }
  function list(hs) {
    var n = hs.map(honour);
    return n.length === 1 ? n[0] + ' pung' : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] + ' pungs';
  }

  /** A readable name for a target plan, e.g. 'Half flush (Dots)'. */
  function planName(name) {
    var p = name.split('_'), m;
    if ((m = /^half_flush_(\d)$/.exec(name))) return 'Half flush (' + SUIT[+m[1]] + ')';
    if ((m = /^full_flush_(\d)$/.exec(name))) return 'Full flush (' + SUIT[+m[1]] + ')';
    if (name === 'all_pungs') return 'All pungs';
    if ((m = /^void_conc_allchows_(\d)$/.exec(name))) return 'Concealed all chows, missing suit (no ' + SUIT[+m[1]] + ')';
    if ((m = /^void_conc_val_(\d)_(\d+)$/.exec(name))) return 'Concealed, missing suit (no ' + SUIT[+m[1]] + '), ' + list([m[2]]);
    if ((m = /^void_val_(\d)_(\d+)$/.exec(name))) return 'Missing suit (no ' + SUIT[+m[1]] + '), ' + list([m[2]]);
    if ((m = /^conc_val_(\d+)$/.exec(name))) return 'Concealed, ' + list([m[1]]);
    if ((m = /^val_(\d+)$/.exec(name))) return list([m[1]]);
    if ((m = /^conc_val2_(\d+)_(\d+)$/.exec(name))) return 'Concealed, ' + list([m[1], m[2]]);
    if ((m = /^void_val2_(\d)_(\d+)_(\d+)$/.exec(name))) return 'Missing suit (no ' + SUIT[+m[1]] + '), ' + list([m[2], m[3]]);
    if ((m = /^val2_(\d+)_(\d+)$/.exec(name))) return list([m[1], m[2]]);
    if (/^val3_/.test(name)) return list(p.slice(1));
    if (name === 'std_any') return 'Any hand (fan from extras)';
    if (name === 'conc_any') return 'Any concealed hand';
    if (name === 'conc_allchows') return 'Concealed all chows';
    if (name === 'mixed_terminals') return 'Mixed terminals';
    if (name === 'seven_pairs') return 'Seven pairs';
    if (name === 'orphans') return 'Thirteen orphans';
    if (name === 'jade_jade') return 'Jade dragon';
    if (name === 'jade_ruby') return 'Ruby dragon';
    if (name === 'jade_pearl') return 'Pearl dragon';
    return name.replace(/_/g, ' ');
  }

  var coaches = new WeakMap();
  /** One noise-free EV bot per rules object; only its evaluator is used. */
  function coachBot(rules) {
    var b = coaches.get(rules);
    if (!b) { b = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('coach'), rules); coaches.set(rules, b); }
    b.target = null;                       // no hysteresis: judge every target afresh
    b._noise = null;
    return b;
  }

  /**
   * Which target a row shows (added 2026-12-07). The EV bot keeps the target
   * with the best EV, but two targets often tie within a fraction of a point:
   * a likely cheap hand and an unlikely big one. Showing whichever edged
   * ahead made the win % jump between neighbouring tiles (user's screenshot:
   * dropping a near-dead East read 7% for a full flush, while the half flush
   * it equally supports was 11.7%, the same as dropping a stray Dot). Among
   * the targets within TIE_POINTS of the best EV, the row shows the one most
   * likely to win. The row's EV, and so the ranking, are unchanged.
   * Returns [plan, p, dist].
   */
  var TIE_POINTS = 0.5;
  function shownTarget(bot, c, melds, plans, ctx, r, lo) {
    var best = [r[4], r[1], r[2]];
    for (var i = 0; i < plans.length; i++) {
      var pl = plans[i], d = pl.shanten(c, melds);
      if (d >= 99 || d > lo + bot.prune) continue;
      var up = bot._utility(pl, c, melds, ctx, d);
      if (up[0] >= r[0] - TIE_POINTS && (up[1] > best[1] + 1e-9 || (Math.abs(up[1] - best[1]) <= 1e-9 && d < best[2]))) best = [pl, up[1], d];
    }
    return best;
  }

  /**
   * Rows for every distinct tile in the hand of `seat` (which must hold 14
   * tiles' worth: 3n + 2), best first:
   *   {tile, p, v, pOpp, ev, dist, fan, plan, target, best}
   * dist is the shanten distance to the target after the discard (0 = ready).
   */
  /**
   * Why a ready hand shows a 0% (or self-draw-only) chance, or null:
   *   {short, text}  short fits under a tile, text goes in the table and tooltip.
   * A ready hand can show 0% because its winning tiles are all out, or because
   * no win would reach the minimum fan (user's screenshot, hand 16).
   */
  var WAIT_NAMES = ['East', 'South', 'West', 'North', 'Red', 'Green', 'White'];
  function waitName(k) { return k < 27 ? (k % 9 + 1) + ' ' + SUIT[Math.floor(k / 9)] : WAIT_NAMES[k - 27]; }
  function readyNote(c, melds, ctx) {
    var live = 0, any = false, waits = [];
    for (var t = 0; t < 34; t++) {
      if (c[t] >= 4) continue;
      c[t]++;
      if (H.isComplete(c, melds.length, ctx.sevenPairs)) { any = true; waits.push(t); live += Math.max(0, ctx.unseen[t]); }
      c[t]--;
    }
    if (!any) return null;
    var lw = ctx.legalWaits(c, melds), mf = ctx.minFan;
    // Name the waits: the note sits under the tile you would throw, and
    // "tiles gone" there was read as "no more of this tile" (user's
    // screenshot hand 27: the note under East meant the Red wait left after
    // throwing East, all four Reds out, while one East was still unseen).
    var names = waits.map(waitName).join(', ');
    var shortNames = waits.map(function (k) { return k < 27 ? (k % 9 + 1) + 'CDB'[Math.floor(k / 9)] : WAIT_NAMES[k - 27]; }).join('/');
    if (live === 0) return { short: shortNames + ' all out', text: 'Throwing this leaves you ready, waiting on ' + names + ', but every one is already out (your hand, discards and sets).' };
    if (lw[0] === 0) {
      var fl = ctx.flowerOpen || 0, wf = ctx.waitFans(c, melds);
      var viaTs = wf.some(function (x) { return x[0] > 0 && x[1] >= 0 && x[1] + fl >= mf; });
      var viaRn = wf.some(function (x) { return x[0] > 0 && x[2] >= 0 && x[2] + fl >= mf; });
      if (fl && viaTs)
        return { short: 'needs your flower', text: 'Ready, but under the ' + mf + '-fan minimum: it can win only if you draw your seat flower first, then ' + (viaRn ? 'win' : 'win by self-draw') };
      return { short: 'ready, under ' + mf + ' fan', text: 'Ready, but no win here reaches the ' + mf + '-fan minimum, so it cannot win as it stands' };
    }
    if (lw[1] === 0) return { short: 'self-draw only', text: 'Ready, but only a self-draw reaches the ' + mf + '-fan minimum' };
    return null;
  }

  /**
   * For a target worth less than the minimum by itself (e.g. 'Any concealed
   * hand', 1 fan): how many fan are missing and which sources are still open.
   * Display only; the estimate itself uses a typical share of such hands that
   * pick up the missing fan (config legal_share_*), not this list.
   */
  function fanGap(est, plan, c, melds, ctx, game, seat) {
    var need = ctx.minFan - plan.fan - (ctx.flowerFan || 0);
    if (need <= 0) return null;
    var src = [], open = 0;
    src.push('self-draw'); open++;
    var seen = {};
    game.players.forEach(function (p) { (p.flowers || []).forEach(function (f) { seen[f] = 1; }); });
    [34 + seat, 38 + seat].forEach(function (f) { if (!seen[f]) { open++; if (src.indexOf('your flower or season') < 0) src.push('your flower or season'); } });
    var vals = [31, 32, 33, 27 + seat];
    if (vals.indexOf(game.prevailing) < 0) vals.push(game.prevailing);
    var melded = melds.some.bind(melds);
    var hon = vals.filter(function (h) {
      if (plan.forced.indexOf(h) >= 0) return false;
      return melded(function (m) { return m[0] !== 'chow' && m[1] === h; }) || (c[h] >= 1 && c[h] + Math.max(0, ctx.unseen[h]) >= 3);
    });
    if (hon.length) { src.push(hon.map(function (h) { return HONOUR[h]; }).join('/') + ' pung'); open += hon.length; }
    var text = plan.fan + ' fan by itself; needs ' + need + ' more from extras. Still open: ' + src.join(', ') + '.';
    var short = est.fanOpen(plan, c, melds, ctx) + 1 < need;
    if (short) text += ' That is not enough, so the win chance counts only rare luck (last tile, a kong replacement, a reshaped hand).';
    return { need: need, short: short ? 'fan short' : null, text: text };
  }

  function analyse(game, seat, rules) {
    var bot = coachBot(rules), est = bot.est, vm = bot.vm, L = bot.L;
    var pl = game.players[seat], c = pl.counts, melds = pl.melds;
    var ctx = new B.TurnContext(game, seat, rules);
    var plans = B.fullMenu(c, melds, 27 + seat, game.prevailing, bot.sevenPairs);
    var rows = [], lo = bot._floor(c, melds, plans);
    for (var t = 0; t < c.length; t++) {
      if (!c[t]) continue;
      c[t]--;
      try {
        var r = bot._evaluate(c, melds, plans, ctx, lo), plan = r[4], row, backup = r[5] || 0;
        // win chance with any target, from the EV-best target and its backups (hands 21-25)
        var pAny = plan ? bot.anyTargetChance(c, melds, plans, ctx, lo, plan, r[1]) : 0;
        if (plan) { var alt = shownTarget(bot, c, melds, plans, ctx, r, lo); plan = alt[0]; r = [r[0], alt[1], alt[2], plan.fan, plan]; }
        // A ready hand scores what it is, whichever target found it: name the
        // biggest target it already satisfies (user's screenshot hand 28: an
        // all-Dots hand ready on 3 Dots was labelled Half flush; its payout,
        // scored exactly, was already the full flush's).
        if (plan && r[2] === 0) {
          for (var q = 0; q < plans.length; q++) if (plans[q].fan > plan.fan && plans[q].shanten(c, melds) === 0) plan = plans[q];
          r[4] = plan; r[3] = plan.fan;
        }
        if (!plan) row = { tile: t, p: 0, pAny: 0, v: 0, pOpp: null, ev: -Infinity, dist: Infinity, fan: 0, plan: null, target: 'No legal target' };
        else {
          var rf = est.rawFull(plan, c, melds, ctx, r[2]);
          var v = vm.value(plan, c, melds, ctx, r[2]);
          // EV is the best target's (r[0] is the bot's score, shifted by L; no hysteresis in the coach's fresh bot)
          row = { tile: t, p: r[1], pAny: pAny, v: v, pOpp: rf[1], ev: r[0] - L, dist: r[2], fan: plan.fan,
            plan: plan.name, target: planName(plan.name), backup: backup };
          if (r[2] === 0) { var why = readyNote(c, melds, ctx); if (why) { row.why = why.short; row.whyText = why.text; } }
          else { var gap = fanGap(est, plan, c, melds, ctx, game, seat); if (gap) { row.whyText = gap.text; if (gap.short) row.why = gap.short; } }
        }
        rows.push(row);
      } finally { c[t]++; }
    }
    var danger = dangerMap(game, seat);
    rows.forEach(function (r) { r.danger = danger[r.tile]; });
    // EV first; among equal EVs the discard that keeps more backup targets
    // (what the other targets still offer, like the bots), then the safer one
    rows.sort(function (a, b) { return b.ev - a.ev || (b.backup || 0) - (a.backup || 0) || a.danger - b.danger || a.dist - b.dist || a.tile - b.tile; });
    rows.forEach(function (r, i) {
      r.best = i === 0 || (r.ev === rows[0].ev && r.backup === rows[0].backup && r.danger === rows[0].danger);
      if (i > 0 && r.ev === rows[0].ev && r.backup < rows[0].backup && !r.whyText)
        r.whyText = 'Same EV as the top row, but it gives up more backup targets';
    });
    return rows;
  }

  // ---------------------------------------------------------------- danger (deal-in risk)
  /*
   * A display-only estimate of the chance that discarding a tile right now
   * hands someone a win. The bots do not use it (defence stays off). It uses
   * only what you can see:
   *
   *   per opponent:  P(ready) x P(this tile is one of their winning tiles | ready)
   *   combined:      1 - product over the three opponents of (1 - that)
   *
   * P(ready) grows with exposed sets and with discards made (how late it is).
   * The winning-tile part scores the wait shapes the tile could complete,
   * weighted by how many copies of the other tiles are still unseen:
   *   - pair or pung waits need copies of the tile itself still unseen: the
   *     last copy (all others visible or in your hand) can never complete one;
   *   - chow waits (suit tiles only) need the neighbours: (t-2, t-1), (t-1, t+1)
   *     and (t+1, t+2), each scaled by the unseen copies of both tiles.
   * Then reads of the opponent's sets and discards adjust it: a tile they have
   * already discarded is less likely (HK has no furiten, so not zero); an open
   * flush makes its suit dangerous and the other suits safe; an all-pungs
   * hand rarely waits on a chow; two dragon pungs make the third dragon
   * dangerous, three wind pungs the fourth wind.
   */
  var READY_BY_SETS = [0.02, 0.12, 0.30, 0.55, 0.85];
  var SHAPE_SCALE = 0.05;      // P(win tile | ready) per unit of shape score

  function readiness(o) {
    var m = Math.min(o.melds.length, 4);
    return Math.min(0.95, READY_BY_SETS[m] + 0.025 * o.discards.length);
  }

  /** Reads of one opponent's public information: {flush, flushStrength, allPungs, danger: Set}. */
  function readOpponent(o) {
    var r = { flush: null, flushStrength: 0, allPungs: false, danger: new Set() };
    var pungs = o.melds.filter(function (m) { return m[0] !== 'chow'; }).map(function (m) { return m[1]; });
    var chows = o.melds.some(function (m) { return m[0] === 'chow'; });
    var per = [0, 1, 2].map(function (s) { return o.discards.filter(function (t) { return t < 27 && Math.floor(t / 9) === s; }).length; });
    var suits = new Set(o.melds.filter(function (m) { return m[1] < 27; }).map(function (m) { return Math.floor(m[1] / 9); }));
    if (o.melds.length >= 2 && suits.size === 1) {
      var s = suits.values().next().value;
      if (per[s] <= 1) { r.flush = s; r.flushStrength = 1; }
    } else if (o.discards.length >= 9 && suits.size <= 1) {
      for (var s2 = 0; s2 < 3; s2++) {
        if (per[s2] === 0 && [0, 1, 2].every(function (x) { return x === s2 || per[x] >= 2; }) && (!suits.size || suits.has(s2))) {
          r.flush = s2; r.flushStrength = 0.6; break;
        }
      }
    }
    r.allPungs = pungs.length >= 2 && !chows;
    var dragons = [31, 32, 33].filter(function (d) { return pungs.indexOf(d) >= 0; });
    if (dragons.length >= 2) [31, 32, 33].forEach(function (d) { if (dragons.indexOf(d) < 0) r.danger.add(d); });
    var winds = [27, 28, 29, 30].filter(function (w) { return pungs.indexOf(w) >= 0; });
    if (winds.length >= 3) [27, 28, 29, 30].forEach(function (w) { if (winds.indexOf(w) < 0) r.danger.add(w); });
    return r;
  }

  /** How many ways the tile could complete a wait, from the unseen counts. */
  function shapeScore(t, unseen) {
    var u = unseen[t];
    var pair = u >= 2 ? 0.5 : u === 1 ? 0.25 : 0;
    var chow = 0;
    if (t < 27) {
      var r = t % 9;
      [[-2, -1], [-1, 1], [1, 2]].forEach(function (d) {
        var a = r + d[0], b = r + d[1];
        if (a < 0 || b > 8) return;
        chow += (Math.min(unseen[t + d[0]], 4) / 4) * (Math.min(unseen[t + d[1]], 4) / 4);
      });
      chow *= 0.45;
    }
    return { pair: pair, chow: chow };
  }

  /**
   * Deal-in risk for discarding tile t. unseen: copies not visible to you
   * (34 counts); opps: [{melds, discards}] for the three opponents.
   * Returns {risk, perOpp: [risk from each opponent]}.
   */
  function dealInRisk(t, unseen, opps) {
    var keep = 1, perOpp = [];
    var sh = shapeScore(t, unseen);
    opps.forEach(function (o) {
      var rd = readOpponent(o), pair = sh.pair, chow = sh.chow, mult = 1;
      if (rd.allPungs) { chow *= 0.2; pair *= 1.5; }
      if (rd.flush !== null) {
        if (t < 27 && Math.floor(t / 9) === rd.flush) mult *= 1 + 0.8 * rd.flushStrength;
        else if (t < 27) mult *= 1 - 0.85 * rd.flushStrength;
      }
      if (rd.danger.has(t)) mult *= 3;
      if (o.discards.indexOf(t) >= 0) mult *= 0.3;
      var hit = Math.min(0.6, (pair + chow) * SHAPE_SCALE * mult);
      var p = readiness(o) * hit;
      perOpp.push(p);
      keep *= 1 - p;
    });
    return { risk: calibrateRisk(1 - keep), raw: 1 - keep, perOpp: perOpp };
  }

  /*
   * The raw score ranks tiles well but its scale was off: in 6,282 discards
   * by an EV bot against three EV bots (quick hands, seeds 'cal-0'..'cal-399',
   * 2026-12-03) raw 1.5% dealt in 0.2% of the time, raw 5% about 2.7% and raw
   * 8% about 10%. This maps raw to observed (piecewise linear, flat beyond).
   */
  var RISK_CAL = [[0, 0], [0.0051, 0.0003], [0.0149, 0.0018], [0.0286, 0.0072], [0.0513, 0.0274], [0.0824, 0.1034], [0.117, 0.2]];
  function calibrateRisk(x) {
    for (var i = 1; i < RISK_CAL.length; i++) {
      var a = RISK_CAL[i - 1], b = RISK_CAL[i];
      if (x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
    return Math.min(0.35, RISK_CAL[RISK_CAL.length - 1][1] + (x - RISK_CAL[RISK_CAL.length - 1][0]) * 1.5);
  }

  /** dealInRisk for every tile kind, from `seat`'s point of view in a live game. */
  function dangerMap(game, seat) {
    var unseen = game.unseen(seat), opps = [], out = {};
    for (var s = 0; s < 4; s++) if (s !== seat) opps.push({ melds: game.players[s].melds, discards: game.players[s].discards });
    var c = game.players[seat].counts;
    for (var t = 0; t < c.length; t++) if (c[t]) out[t] = dealInRisk(t, unseen, opps).risk;
    return out;
  }

  /** What the noise-free EV bot would do with a claim: null (pass) or an option. */
  function adviseCall(game, seat, tile, options, rules) {
    return coachBot(rules).decideCall(game, seat, tile, options);
  }
  /** What it would do with a kong offer on its own turn: null or an option. */
  function adviseKong(game, seat, options, rules) {
    return coachBot(rules).decideKong(game, seat, options);
  }

  return { analyse: analyse, adviseCall: adviseCall, adviseKong: adviseKong, planName: planName,
    dealInRisk: dealInRisk, dangerMap: dangerMap, readOpponent: readOpponent };
});
