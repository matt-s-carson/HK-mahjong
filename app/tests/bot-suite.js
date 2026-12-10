/*
 * Bot parity suite (milestone 2): checks the JS standard, EV and gambler bots
 * against fixtures exported by simulator/export_bot_fixtures.py, plus the
 * noise option, the correction-table guard and full matches with bots.
 * Shared by the Node runner (run-tests.js) and test.html.
 * runBotParity(HKMJ, HKMJ_BOTS, RULES, BOT_FIXTURES, log) -> [{name, pass, total, failures, ms}]
 * BOT_FIXTURES may be missing: the Python-parity suites then report as failed.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.HKMJ_BOT_PARITY = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var REL_TOL = 1e-9;

  function eqJSON(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function close(a, b) {
    if (a === b) return true;
    return Math.abs(a - b) <= REL_TOL * Math.max(1, Math.abs(a), Math.abs(b));
  }
  function keyClose(a, b) { return close(a[0], b[0]) && a[1] === b[1] && a[2] === b[2]; }

  /** Breaks every tie by taking the first option (mirrors FirstRng in the exporter). */
  function FirstRng() {}
  FirstRng.prototype.choice = function (a) { return a[0]; };
  FirstRng.prototype.random = function () { throw new Error('FirstRng.random() called: noise must be off'); };

  /** A game-state stand-in rebuilt from an exported snapshot. */
  function stateFrom(s) {
    return {
      prevailing: s.prevailing,
      visible: s.visible,
      players: s.players.map(function (p) {
        return { counts: p.counts.slice(), melds: p.melds.map(function (m) { return m.slice(); }),
          flowers: p.flowers.slice(), discards: p.discards.slice() };
      }),
      wall: { reserve: s.reserve, remaining: function () { return s.remaining; } },
      unseen: function (seat) {
        var c = this.players[seat].counts, out = [];
        for (var k = 0; k < 34; k++) out.push(4 - this.visible[k] - c[k]);
        return out;
      }
    };
  }

  function sortedItems(items) {
    if (!items) return items;
    var o = {};
    Object.keys(items).sort().forEach(function (k) { o[k] = items[k]; });
    return o;
  }
  function scoreView(s) {
    if (!s) return null;
    return { fan: s.fan, items: sortedItems(s.items), shape: s.shape, is_limit: s.isLimit !== undefined ? s.isLimit : s.is_limit };
  }
  function resultView(r, g) {
    return { outcome: r.outcome, winner: r.winner, loser: r.loser, self_draw: r.selfDraw,
      draws: r.draws, turns: r.turns, win_tile: r.winTile, score: scoreView(r.score),
      players: g.players.map(function (p) { return { counts: p.counts, melds: p.melds, flowers: p.flowers, discards: p.discards }; }),
      wall: [g.wall.head, g.wall.tail] };
  }

  function runBotParity(H, B, RULES, BFX, log) {
    log = log || function () {};
    var out = [];
    function suite(name, cases, fn) {
      var t0 = Date.now(), pass = 0, failures = [];
      cases.forEach(function (c, i) {
        var err;
        try { err = fn(c, i); } catch (e) { err = 'threw ' + (e && e.stack || e); }
        if (err) { if (failures.length < 10) failures.push('#' + i + ': ' + err); }
        else pass++;
      });
      var res = { name: name, pass: pass, total: cases.length, failures: failures, ms: Date.now() - t0 };
      out.push(res);
      log(res);
      return res;
    }
    function exactBot(kind) { return B.makeBot({ type: kind, difficulty: 0 }, new FirstRng(), RULES); }

    // ---- correction tables and the guard
    var T = B.TABLES;
    suite('Tables: the app carries the same correction tables the Python fixtures were exported with (sha256 of each file)', ['standard_P', 'ev_P', 'ev_V'], function (k) {
      if (!T || !T[k]) return 'missing table ' + k;
      if (!BFX) return 'bot fixtures missing: run simulator/export_bot_fixtures.py';
      if (T[k].sha256_12 !== BFX.meta.tables[k]) return k + ' sha ' + T[k].sha256_12 + ' but fixtures were exported with ' + BFX.meta.tables[k] + ': rerun app/tools/build-tables.js and simulator/export_bot_fixtures.py';
      if (k !== 'ev_V' && !(T[k].progress && Object.keys(T[k].progress).length)) return k + ' has no progress table';
      return null;
    });

    suite('Tables: the rules-and-policy guard refuses a table fitted for other rules or another bot', [0, 1, 2, 3, 4], function (i) {
      var other = JSON.parse(JSON.stringify(RULES));
      function throws(f) { try { f(); return false; } catch (e) { return e.name === 'CalibrationMismatch'; } }
      if (i === 0) { other.table.min_fan = 0; return throws(function () { new B.Estimator(other, { table: T.standard_P, policy: 'WIN' }); }) ? null : '0-fan rules accepted a 3-fan table'; }
      if (i === 1) return throws(function () { new B.Estimator(RULES, { table: T.ev_P, policy: 'WIN' }); }) ? null : 'WIN bot accepted the EV-A table';
      if (i === 2) return throws(function () { new B.Estimator(RULES, { table: T.standard_P, policy: 'EV-A' }); }) ? null : 'EV bot accepted the WIN table';
      if (i === 3) { other.table.flower_table = false; return throws(function () { new B.ValueModel(other, { table: T.ev_V, policy: 'EV-A' }); }) ? null : 'V table accepted no-flower rules'; }
      // a legacy table without a policy field counts as WIN
      var legacy = JSON.parse(JSON.stringify(T.standard_P));
      delete legacy.rules.policy;
      new B.Estimator(RULES, { table: legacy, policy: 'WIN' });
      return throws(function () { new B.Estimator(RULES, { table: legacy, policy: 'EV-A' }); }) ? null : 'EV bot accepted a legacy (WIN) table';
    });

    // ---- decisions made by the Python bots in real hands
    var D = BFX ? BFX.decisions : [];
    var MISSING = { missing: true };
    function decisionsOf(type) {
      if (!BFX) return [MISSING];
      return D.filter(function (r) { return r.type === type; });
    }
    function needFx(fn) {
      return function (c, i) { return c === MISSING ? 'bot fixtures missing: run simulator/export_bot_fixtures.py' : fn(c, i); };
    }

    suite('Decisions: discard scores for every candidate tile match Python (standard, EV, gambler), and Python\'s choice is a top row',
      decisionsOf('discard'), needFx(function (r) {
        var bot = exactBot(r.bot), st = stateFrom(r.state);
        bot.target = r.target;
        var rows = bot.discardRows(st, r.state.seat);
        if (rows.length !== r.rows.length) return 'row count ' + rows.length + ' want ' + r.rows.length;
        var top = null;
        for (var i = 0; i < rows.length; i++) {
          var g = rows[i], w = r.rows[i], gr = g[1];
          var got = [g[0], gr[0], gr[1], gr[2], gr[3], gr[4] ? gr[4].name : null];
          if (got[0] !== w[0] || !close(got[1], w[1]) || !close(got[2], w[2]) || got[3] !== w[3] || got[4] !== w[4] || got[5] !== w[5])
            return r.bot + ' tile ' + w[0] + ': got ' + JSON.stringify(got) + ' want ' + JSON.stringify(w);
          var k = [gr[0], -gr[2], gr[3]];
          if (top === null || k[0] > top[0] || (k[0] === top[0] && (k[1] > top[1] || (k[1] === top[1] && k[2] > top[2])))) top = k;
        }
        var pr = r.rows.filter(function (w) { return w[0] === r.choice; })[0];
        if (!keyClose([pr[1], -pr[3], pr[4]], top)) return r.bot + ' python chose ' + r.choice + ' which is not a top row in JS';
        return null;
      }));

    function claimCase(r) {
      var bot = exactBot(r.bot), st = stateFrom(r.state);
      bot.target = r.target;
      var ch = r.type === 'call' ? bot.decideCall(st, r.state.seat, r.discard, r.options) : bot.decideKong(st, r.state.seat, r.options);
      if (!eqJSON(ch, r.choice)) return r.bot + ' ' + r.type + ' ' + JSON.stringify(r.options) + ': got ' + JSON.stringify(ch) + ' want ' + JSON.stringify(r.choice);
      if (!eqJSON(st.players[r.state.seat].counts, r.state.players[r.state.seat].counts)) return 'hand mutated';
      return null;
    }
    suite('Decisions: pung, chow and kong claims match Python', decisionsOf('call'), needFx(claimCase));
    suite('Decisions: concealed and added kong declarations match Python', decisionsOf('kong'), needFx(claimCase));

    // ---- whole hands, ties broken by the first option
    var TR = BFX ? BFX.traces : [MISSING];
    suite('Traces: whole hands with standard, EV and gambler bots (ties to the first option) end in the same state as Python, with the same targets',
      TR, needFx(function (t) {
        var bots = BFX.meta.mixes[t.mix].map(exactBot);
        var g = new H.Game(t.tiles, bots, RULES, { prevailingWind: t.prevailing_wind, checkInvariants: true });
        var r = g.play();
        var got = resultView(r, g), want = JSON.parse(JSON.stringify(t.result));
        want.score = scoreView(want.score);
        if (!eqJSON(got, want)) {
          for (var key in want) if (!eqJSON(got[key], want[key])) return t.mix + ' seed ' + t.seed + ' ' + key + ': got ' + JSON.stringify(got[key]).slice(0, 300) + ' want ' + JSON.stringify(want[key]).slice(0, 300);
        }
        var bs = bots.map(function (b) { return { target: b.target, switches: b.switches, target_at_deal: b.targetAtDeal }; });
        if (!eqJSON(bs, t.bots)) return t.mix + ' seed ' + t.seed + ' bot state ' + JSON.stringify(bs) + ' want ' + JSON.stringify(t.bots);
        return null;
      }));

    // ---- noise
    var calls = D.filter(function (r) { return r.type === 'call' && r.choice !== null; });
    suite('Noise: difficulty 0 is the exact bot (same discard rows on 200 Python states, no RNG used)', decisionsOf('discard').slice(0, 200), needFx(function (r) {
      var a = exactBot(r.bot), b = B.makeBot({ type: r.bot, difficulty: { sigma: 0, missClaims: 0 } }, new FirstRng(), RULES);
      a.target = b.target = r.target;
      var st = stateFrom(r.state);
      return eqJSON(a.discardRows(st, r.state.seat).map(function (x) { return x[1].slice(0, 4); }),
        b.discardRows(st, r.state.seat).map(function (x) { return x[1].slice(0, 4); })) ? null : 'rows differ';
    }));

    suite('Noise: judgement factors are lognormal with the set sigma (0.15, 0.25, 0.30), one per target per decision', [1, 2, 3], function (lvl) {
      var bot = B.makeBot({ type: 'ev', difficulty: lvl }, new H.Rng('noise-' + lvl), RULES), sig = B.DIFFICULTY[lvl].sigma;
      var n = 20000, s1 = 0, s2 = 0;
      bot._begin();
      for (var i = 0; i < n; i++) { var x = Math.log(bot._mult('plan' + i, 'P')); s1 += x; s2 += x * x; }
      if (bot._mult('plan7', 'P') !== bot._mult('plan7', 'P')) return 'factor redrawn within a decision';
      var mean = s1 / n, sd = Math.sqrt(s2 / n - mean * mean);
      if (Math.abs(mean) > 0.01 || Math.abs(sd - sig) > 0.01) return 'log mean ' + mean.toFixed(4) + ' sd ' + sd.toFixed(4) + ' want 0, ' + sig;
      return null;
    });

    suite('Noise: about 3% of profitable claims are passed up (Python claims replayed 40 times each at difficulty 2, P and V noise off)', [0], function () {
      if (!calls.length) return 'no claim fixtures: run simulator/export_bot_fixtures.py';
      var miss = 0, n = 0;
      for (var rep = 0; rep < 40; rep++) {
        calls.forEach(function (r, i) {
          var bot = B.makeBot({ type: r.bot, difficulty: { sigma: 0, missClaims: B.DIFFICULTY[2].missClaims } }, new H.Rng('miss-' + rep + '-' + i), RULES);
          bot.target = r.target;
          var ch = bot.decideCall(stateFrom(r.state), r.state.seat, r.discard, r.options);
          n++;
          if (ch === null) miss++; else if (!eqJSON(ch, r.choice)) throw new Error('claim changed');
        });
      }
      var rate = miss / n, se = Math.sqrt(0.03 * 0.97 / n);
      return Math.abs(rate - 0.03) <= 4 * se ? null : 'missed ' + (100 * rate).toFixed(2) + '% of ' + n + ' (want 3%)';
    });

    suite('Noise: wins are never declined at any difficulty', [0, 1, 2, 3], function (lvl) {
      var ok = ['standard', 'ev', 'gambler'].every(function (t) {
        var bot = B.makeBot({ type: t, difficulty: lvl }, new H.Rng('w' + lvl), RULES);
        for (var i = 0; i < 100; i++) if (bot.decideWin(null, 0, { fan: 3 }) !== true) return false;
        return true;
      });
      return ok ? null : 'a win was declined';
    });

    // ---- matches with bots, each seat picked separately
    var M = [
      { mode: 'quick', players: [{ type: 'standard', difficulty: 2 }, { type: 'ev', difficulty: 2 }, { type: 'gambler', difficulty: 2 }, { type: 'ev', difficulty: 0 }] },
      { mode: 'quick', players: [{ type: 'gambler', difficulty: 3 }, { type: 'standard', difficulty: 1 }, { type: 'ev', difficulty: 0 }, { type: 'standard', difficulty: 2 }] },
      { mode: 'wind_round', players: [{ type: 'ev', difficulty: 2 }, { type: 'ev', difficulty: 2 }, { type: 'standard', difficulty: 2 }, { type: 'gambler', difficulty: 2 }] },
      { mode: 'full', players: [{ type: 'ev', difficulty: 2 }, { type: 'gambler', difficulty: 1 }, { type: 'standard', difficulty: 3 }, { type: 'ev', difficulty: 0 }] }];
    suite('Matches: per-seat bots and difficulties play a quick round, a wind round and a full game to the end (144 tiles checked every turn, zero-sum)', M, function (m, i) {
      var match = new H.Match({ rules: RULES, mode: m.mode, seed: 'bots-' + i, checkInvariants: true, players: m.players });
      var s = match.play();
      if (!s.finished) return 'did not finish';
      if (s.endedBy !== 'rounds') return 'ended by ' + s.endedBy + ' after ' + s.hands + ' hands';
      if (s.scores.reduce(function (a, b) { return a + b; }, 0) !== 0) return 'not zero-sum';
      if (m.mode === 'quick' && s.hands !== 1) return 'quick round played ' + s.hands;
      if (m.mode === 'wind_round' && (s.hands < 4 || s.prevailing !== 1)) return JSON.stringify(s);
      if (m.mode === 'full' && (s.hands < 16 || s.prevailing !== 4)) return JSON.stringify(s);
      var bad = match.hands.filter(function (h) { return h.outcome === 'win' && h.fan < RULES.table.min_fan; });
      return bad.length ? 'win below min fan' : null;
    });

    // The hand that ends on a robbed kong moves whenever bot values change
    // (438 -> 84 -> 9 -> 1787 -> 660 -> 783 -> 862 through 2026-12-07), so
    // since 2026-12-08 the test searches for one: the last known seed first,
    // then tie-gambler-0, 1, 2, ...
    // Robbed kongs are rare (about 2 in 1000 gambler hands under the old
    // tables), and with the tables refitted for single self-draw payments none
    // turned up in 4000 hands at the 3-fan minimum (2026-12-09). At a 1-fan
    // minimum more robs are legal wins (3 in 1500 hands), so the search plays
    // there (seed 58 since the scarce-tile refit of 2026-12-10). The minimum
    // fan does not affect tile accounting.
    var RULES_ROB = JSON.parse(JSON.stringify(RULES));
    RULES_ROB.table.min_fan = 1;
    suite('Engine: a win by robbing a kong keeps all 144 tiles accounted for (gambler hands at a 1-fan minimum, first seed that robs a kong)', [58], function (known) {
      var order = [known];
      for (var i = 0; i < 4000; i++) if (i !== known) order.push(i);
      for (var j = 0; j < order.length; j++) {
        var m = new H.Match({ rules: RULES_ROB, mode: 'quick', seed: 'tie-gambler-' + order[j], checkInvariants: true,
          players: [0, 1, 2, 3].map(function () { return { type: 'gambler', difficulty: 0 }; }) });
        m.play();
        var h = m.hands[0];
        if (!(h.items && h.items.robbing_kong)) continue;
        if (order[j] !== known && typeof console !== 'undefined') console.log('      robbed kong found at seed tie-gambler-' + order[j] + ' (update the known seed)');
        return m.game.conservation() === 144 ? null : 'seed tie-gambler-' + order[j] + ': conservation ' + m.game.conservation();
      }
      return 'no robbed kong in 4000 gambler hands';
    });

    suite('Bots: seat specs create every bot type (random, standard, EV, gambler) at every difficulty', ['random', 'standard', 'ev', 'gambler'], function (t) {
      for (var lvl = 0; lvl < 4; lvl++) {
        var b = H.createBot({ type: t, difficulty: lvl }, new H.Rng(1), RULES);
        if (!b || typeof b.decideDiscard !== 'function') return 'could not create ' + t;
        if (t !== 'random' && b.type !== t) return 'created ' + b.type + ' for ' + t;
        if (t !== 'random' && b.sigma !== B.DIFFICULTY[lvl].sigma) return 'difficulty ' + lvl + ' gave sigma ' + b.sigma;
      }
      return null;
    });

    return out;
  }

  /** Smoke test: wall-game ("tie") rate for four bots of one type over n hands
   *  on JS walls. Bands from the handoff: standard 18-22%, EV 22-25%. */
  function tieRate(H, RULES, type, n, difficulty, seedPrefix) {
    var walls = 0, wins = 0, pts = 0;
    for (var i = 0; i < n; i++) {
      var m = new H.Match({ rules: RULES, mode: 'quick', seed: (seedPrefix || 'tie-') + type + '-' + i,
        players: [0, 1, 2, 3].map(function () { return { type: type, difficulty: difficulty || 0 }; }) });
      m.play();
      var h = m.hands[0];
      if (h.outcome === 'wall') walls++;
      else { wins++; pts += Math.max.apply(null, h.net); }
    }
    return { type: type, hands: n, tieRate: walls / n, pointsPerWin: wins ? pts / wins : 0 };
  }

  return { runBotParity: runBotParity, tieRate: tieRate, FirstRng: FirstRng, stateFrom: stateFrom };
});
