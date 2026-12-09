/*
 * Parity suite: checks the JS engine against fixtures exported from the
 * Python simulator. Shared by the Node runner (run-tests.js) and test.html.
 * runParity(HKMJ, RULES, FIXTURES, log) -> [{name, pass, total, failures}]
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.HKMJ_PARITY = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function eqJSON(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function sortedItems(items) {
    if (!items) return items;
    var o = {};
    Object.keys(items).sort().forEach(function (k) { o[k] = items[k]; });
    return o;
  }

  function scoreView(s) {
    if (!s) return null;
    return { fan: s.fan, items: sortedItems(s.items), shape: s.shape,
      is_limit: s.isLimit !== undefined ? s.isLimit : s.is_limit };
  }

  function ctxFromPy(H, c) {
    return H.makeCtx(c.win_tile, { selfDraw: c.self_draw, seat: c.seat, prevailing: c.prevailing,
      flowers: c.flowers, lastTile: c.last_tile, kongChain: c.kong_chain,
      robbingKong: c.robbing_kong, heavenly: c.heavenly, earthly: c.earthly, human: c.human });
  }

  /** Deterministic bot mirrored in simulator/export_fixtures.py (ScriptBot). */
  function ScriptBot(style, H) { this.style = style; this.H = H; }
  ScriptBot.prototype.decideDiscard = function (g, seat) {
    var p = g.players[seat], tiles = [];
    if (this.style === 'shanten') {
      var best = 99, pick = null;
      for (var t = 0; t < 34; t++) {
        if (!p.counts[t]) continue;
        p.counts[t]--;
        var s = this.H.shanten(p.counts, p.melds.length);
        p.counts[t]++;
        if (s < best) { best = s; pick = t; }
      }
      return pick;
    }
    for (var k = 0; k < 34; k++) for (var i = 0; i < p.counts[k]; i++) tiles.push(k);
    return tiles[(g.turns * 7 + seat * 3 + p.discards.length) % tiles.length];
  };
  ScriptBot.prototype.decideCall = function (g, seat, d, opts) {
    if (this.style === 'shanten') return ShantenBot.prototype.decideCall.call(this, g, seat, d, opts);
    return this.style === 'greedy' ? opts[(g.turns + seat) % opts.length] : null;
  };
  ScriptBot.prototype.decideKong = function (g, seat, opts) {
    if (this.style === 'shanten') return opts[0];
    return this.style === 'greedy' ? opts[g.turns % opts.length] : null;
  };
  ScriptBot.prototype.decideWin = function () { return true; };
  /** Test-only bot: discards to minimise shanten, pungs/chows when that does
   *  not raise shanten, always wins. Used to exercise round progression. */
  function ShantenBot(rng, H) { this.rng = rng; this.H = H; }
  ShantenBot.prototype.decideDiscard = function (g, seat) {
    var p = g.players[seat], H = this.H, k = p.melds.length, best = 99, cands = [];
    for (var t = 0; t < 34; t++) {
      if (!p.counts[t]) continue;
      p.counts[t]--;
      var s = H.shanten(p.counts, k);
      p.counts[t]++;
      if (s < best) { best = s; cands = [t]; } else if (s === best) cands.push(t);
    }
    return this.rng.choice(cands);
  };
  ShantenBot.prototype.decideCall = function (g, seat, d, opts) {
    var p = g.players[seat], H = this.H, k = p.melds.length, base = H.shanten(p.counts, k);
    for (var i = 0; i < opts.length; i++) {
      var o = opts[i], c = p.counts.slice();
      if (o === 'kong') continue;
      if (o === 'pung') c[d] -= 2;
      else for (var x = o[1]; x < o[1] + 3; x++) if (x !== d) c[x]--;
      var best = 99;
      for (var t = 0; t < 34; t++) if (c[t]) { c[t]--; best = Math.min(best, H.shanten(c, k + 1)); c[t]++; }
      if (best < base) return o;
    }
    return null;
  };
  ShantenBot.prototype.decideKong = function () { return null; };
  ShantenBot.prototype.decideWin = function () { return true; };

  var STYLES = { greedy: ['greedy', 'greedy', 'greedy', 'greedy'],
    passive: ['passive', 'passive', 'passive', 'passive'],
    mixed: ['greedy', 'passive', 'greedy', 'passive'],
    shanten: ['shanten', 'shanten', 'shanten', 'shanten'] };

  function resultView(r, g) {
    return {
      outcome: r.outcome, winner: r.winner, loser: r.loser, self_draw: r.selfDraw,
      draws: r.draws, turns: r.turns, win_tile: r.winTile, score: scoreView(r.score),
      players: g.players.map(function (p) {
        return { counts: p.counts, melds: p.melds, flowers: p.flowers, discards: p.discards };
      }),
      wall: [g.wall.head, g.wall.tail]
    };
  }

  function pyResultView(r) {
    var o = JSON.parse(JSON.stringify(r));
    o.score = scoreView(o.score);
    return o;
  }

  function runParity(H, RULES, FX, log) {
    log = log || function () {};
    var RULES_NF = JSON.parse(JSON.stringify(RULES));
    RULES_NF.table.flower_table = false;
    var out = [];

    function suite(name, cases, fn) {
      var t0 = Date.now(), pass = 0, failures = [];
      cases.forEach(function (c, i) {
        var err;
        try { err = fn(c, i); } catch (e) { err = 'threw ' + (e && e.stack || e); }
        if (err) { if (failures.length < 10) failures.push('#' + i + ' ' + (c.test || '') + ': ' + err); }
        else pass++;
      });
      var res = { name: name, pass: pass, total: cases.length, failures: failures, ms: Date.now() - t0 };
      out.push(res);
      log(res);
      return res;
    }

    function scoreCase(c) {
      var rules = c.flower_table ? RULES : RULES_NF;
      if (c.kong_fan) {                          // kong house rule on for this call (2026-12-08)
        rules = JSON.parse(JSON.stringify(rules));
        rules.house_rules.kong_fan = { enabled: true, fan: c.kong_fan };
      }
      var s = H.score(c.counts, c.melds, ctxFromPy(H, c.ctx), rules);
      var got = scoreView(s), want = scoreView(c.expected);
      if (!eqJSON(got, want)) return 'got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want);
      if (H.isLegalWin(s, rules) !== c.legal) return 'legality differs';
      return null;
    }

    // ---- rules source
    suite('Rules match config.yaml (hash ' + FX.meta.config_sha256_12 + ')', [RULES], function (r) {
      return r._source && r._source.sha256_12 === FX.meta.config_sha256_12 ? null : 'rules.js and fixtures come from different config.yaml versions';
    });

    // ---- scoring
    var tests = {};
    FX.scoring_tests.calls.forEach(function (c) { (tests[c.test] = tests[c.test] || []).push(c); });
    var testNames = Object.keys(tests);
    suite('Scorer: the ' + FX.scoring_tests.tests + ' Python scoring tests (fan, items, legality)', testNames, function (name) {
      var calls = tests[name];
      for (var i = 0; i < calls.length; i++) {
        var e = scoreCase(calls[i]);
        if (e) return name + ': ' + e;
      }
      return null;
    });
    suite('Scorer: random complete and broken hands', FX.scoring_random, scoreCase);

    // ---- shanten
    suite('Shanten: random hands (standard, seven pairs, orphans, combined, restricted, waits, decompositions)', FX.shanten, function (c) {
      var k = c.k, cc = c.counts.slice();
      var got = { std: H.shantenStd(cc, k), seven_pairs: H.shantenSevenPairs(cc, k),
        orphans: H.shantenOrphans(cc, k), shanten: H.shanten(cc, k) };
      var want = { std: c.std, seven_pairs: c.seven_pairs, orphans: c.orphans, shanten: c.shanten };
      if (!eqJSON(got, want)) return 'got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want);
      var r = c.restricted;
      var rv = H.shantenStd(cc, k, r.mode, r.mask, r.forced);
      if (rv !== r.value) return 'restricted ' + JSON.stringify(r) + ' got ' + rv;
      if (c.waits && !eqJSON(H.waits(cc, k, true), c.waits)) return 'waits ' + JSON.stringify(H.waits(cc, k, true)) + ' want ' + JSON.stringify(c.waits);
      if (c.decompositions && !eqJSON(H.decompositions(cc), c.decompositions)) return 'decompositions differ';
      if (!eqJSON(cc, c.counts)) return 'counts mutated';
      return null;
    });

    // ---- payouts
    suite('Payouts: base points and settlement match payouts.py, zero-sum', FX.payouts, function (c) {
      var net;
      if (c.outcome === 'wall') net = H.settle('wall', null, null, 0, false, RULES);
      else {
        if (H.basePoints(c.fan, RULES) !== c.base) return 'base ' + H.basePoints(c.fan, RULES) + ' want ' + c.base;
        net = H.settle('win', c.winner, c.loser, c.fan, c.self_draw, RULES);
      }
      if (!eqJSON(net, c.net)) return 'net ' + JSON.stringify(net) + ' want ' + JSON.stringify(c.net);
      if (net.reduce(function (a, b) { return a + b; }, 0) !== 0) return 'not zero-sum';
      return null;
    });

    // ---- walls and deal
    suite('Walls: ' + FX.walls.length + ' exported walls deal the same hands and flowers', FX.walls, function (w) {
      var g = new H.Game(w.tiles, null, RULES);
      var r = g.deal();
      var got = g.players.map(function (p) { return { counts: p.counts, flowers: p.flowers }; });
      if (!eqJSON(got, w.deal)) return 'deal differs';
      if (g.wall.head !== w.head || g.wall.tail !== w.tail) return 'wall pointers differ';
      if ((r === null) !== (w.deal_result === null)) return 'deal result differs';
      if (g.conservation() !== 144) return 'conservation';
      return null;
    });

    // ---- engine traces
    var wallsBySeed = {};
    FX.walls.concat(FX.trace_walls || []).forEach(function (w) { wallsBySeed[w.seed] = w.tiles; });
    suite('Engine: ' + FX.engine_traces.length + ' hands with scripted bots end in the same state as Python', FX.engine_traces, function (t) {
      var tiles = t.tiles || wallsBySeed[t.seed];
      if (!tiles) return 'missing wall ' + t.seed;
      var bots = STYLES[t.style].map(function (s) { return new ScriptBot(s, H); });
      var g = new H.Game(tiles, bots, RULES, { prevailingWind: t.prevailing_wind, checkInvariants: true });
      var r = g.play();
      var got = resultView(r, g), want = pyResultView(t.result);
      if (!eqJSON(got, want)) {
        for (var key in want) if (!eqJSON(got[key], want[key])) return key + ': got ' + JSON.stringify(got[key]).slice(0, 300) + ' want ' + JSON.stringify(want[key]).slice(0, 300);
      }
      if (!eqJSON(H.settleResult(r, RULES), t.settle)) return 'settlement differs';
      if (g.conservation() !== 144) return 'conservation';
      return null;
    });

    // ---- matches
    function checkMatch(match, m) {
      var s = match.play();
      if (!s.finished) return 'did not finish';
      if (s.scores.reduce(function (a, b) { return a + b; }, 0) !== 0) return 'not zero-sum';
      for (var i = 0; i < match.hands.length; i++) {
        var h = match.hands[i];
        if (h.outcome === 'win' && h.fan < RULES.table.min_fan) return 'win below min fan';
      }
      if (m.mode === 'quick' && s.hands !== 1) return 'quick round played ' + s.hands + ' hands';
      if (s.endedBy === 'rounds') {
        if (m.mode === 'wind_round' && (s.hands < 4 || s.prevailing !== 1)) return 'wind round: ' + JSON.stringify(s);
        if (m.mode === 'full' && (s.hands < 16 || s.prevailing !== 4)) return 'full game: ' + JSON.stringify(s);
        // the deal passed after every hand (rules.deal_rotation every_hand), or
        // exactly on non-dealer wins (dealer_keeps)
        var every = (RULES.deal_rotation || 'dealer_keeps') === 'every_hand';
        var passes = every ? match.hands.length : match.hands.filter(function (h) { return h.outcome === 'win' && h.winner !== h.dealer; }).length;
        if (m.mode !== 'quick' && passes !== 4 * MODES_ROUNDS[m.mode]) return 'deal passed ' + passes + ' times';
        if (every && m.mode !== 'quick' && match.hands.some(function (h, i) { return h.dealer !== i % 4; })) return 'the deal did not pass after every hand';
      } else if (m.mustFinishRounds) return 'hit the hand cap: ' + JSON.stringify(s);
      return null;
    }
    var MODES_ROUNDS = { full: 4, wind_round: 1, quick: 1 };

    var rnd = [];
    ['full', 'wind_round', 'quick'].forEach(function (mode) {
      for (var i = 0; i < 4; i++) rnd.push({ mode: mode, seed: 'random-' + mode + '-' + i });
    });
    suite('Matches: four random bots play each mode to the end without errors (144 tiles checked every turn, zero-sum)', rnd, function (m) {
      return checkMatch(new H.Match({ rules: RULES, mode: m.mode, seed: m.seed, checkInvariants: true,
        players: ['random', 'random', 'random', 'random'] }), m);
    });

    var prog = [];
    ['full', 'wind_round', 'quick'].forEach(function (mode) {
      for (var i = 0; i < 10; i++) prog.push({ mode: mode, seed: 'prog-' + mode + '-' + i, mustFinishRounds: true });
    });
    suite('Matches: with a simple test bot that wins hands, the deal and wind rounds advance and every mode ends by its rounds', prog, function (m) {
      var bots = [0, 1, 2, 3].map(function (i) { return new ShantenBot(new H.Rng(m.seed + i), H); });
      return checkMatch(new H.Match({ rules: RULES, mode: m.mode, seed: m.seed, checkInvariants: true,
        players: bots, maxHands: 1000 }), m);
    });

    // ---- engine behaviour checks (from tests/test_game.py)
    suite('Engine: legality checks and illegal-action rejection', [0, 1, 2], function (i) {
      var rb = function (n) { return [0, 1, 2, 3].map(function (s) { return new H.RandomBot(new H.Rng(n + s)); }); };
      var g = new H.Game(FX.walls[0].tiles, rb(0), RULES);
      g.deal();
      if (i === 0) {
        var p = g.players[1];
        p.counts = H.countsOf(H.parse('123m456p789s234s5p'));
        p.flowers = [36];
        if (g.checkDeclaration(1, H.parse('5p')[0], false)) return '2-fan discard win accepted';
        g.anyCall = true;
        if (!g.checkDeclaration(1, H.parse('5p')[0], true)) return '3-fan self-draw rejected';
      } else if (i === 1) {
        g.players[2].counts = H.countsOf(H.parse('123m456p789s234s1z'));
        if (g.checkDeclaration(2, H.parse('5p')[0], true)) return 'incomplete hand accepted';
      } else {
        var bad = rb(1).map(function (b) {
          b.decideDiscard = function (gg, seat) { return gg.players[seat].counts.indexOf(0); };
          return b;
        });
        try { new H.Game(FX.walls[1].tiles, bad, RULES).play(); return 'bad discard not rejected'; }
        catch (e) { if (e.name !== 'IllegalAction') return 'wrong error ' + e; }
      }
      return null;
    });

    suite('Bots: seat specs (random built in; standard/EV/gambler come from engine/hkmj-bots.js)', ['random', 'standard', 'ev', 'gambler'], function (t) {
      try {
        var b = H.createBot({ type: t, difficulty: 2 }, new H.Rng(1), RULES);
        return b && typeof b.decideDiscard === 'function' ? null : 'bad bot for ' + t;
      } catch (e) {
        return t !== 'random' && /hkmj-bots\.js/.test(String(e)) ? null : t + ' failed: ' + e;
      }
    });

    return out;
  }

  return { runParity: runParity, ScriptBot: ScriptBot };
});
