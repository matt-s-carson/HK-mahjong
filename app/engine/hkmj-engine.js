/*
 * HK mahjong engine and scorer: a JavaScript port of the Python simulator
 * (simulator/tiles.py, hand.py, scoring.py, payouts.py, game.py, game_sim.py).
 *
 * Rules come from app/fixtures/rules.js, generated from simulator/config.yaml,
 * so the app and the simulator share one rules source.
 *
 * Works as a classic <script> (sets window.HKMJ) and as a Node module.
 *
 * Tile kinds 0..33 as in tiles.py:
 *   0-8 characters (m), 9-17 dots (p), 18-26 bamboo (s),
 *   27-30 winds E S W N, 31-33 dragons Red Green White,
 *   34-37 flowers 1-4, 38-41 seasons 1-4.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.HKMJ = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // =====================================================================
  // Tiles
  // =====================================================================
  var N_KINDS = 34;
  var SUITS = ['m', 'p', 's'];
  var SUIT_NAMES = { characters: 0, dots: 1, bamboo: 2 };
  var EAST = 27, SOUTH = 28, WEST = 29, NORTH = 30;
  var RED = 31, GREEN = 32, WHITE = 33;
  var DRAGONS = [RED, GREEN, WHITE];
  var WINDS = [EAST, SOUTH, WEST, NORTH];
  var DRAGON_NAMES = { red: RED, green: GREEN, white: WHITE };
  var FLOWER_MIN = 34;
  var HONOR_NAMES = ['E', 'S', 'W', 'N', 'Rd', 'Gd', 'Wd'];

  function isHonor(k) { return k >= 27 && k < 34; }
  function isTerminal(k) { return k < 27 && (k % 9 === 0 || k % 9 === 8); }
  function isFlower(k) { return k >= FLOWER_MIN; }
  function flowerNumber(k) { return (k - FLOWER_MIN) % 4 + 1; }
  function flowerSet(k) { return k < 38 ? 0 : 1; }

  function tileName(k) {
    if (k < 27) return (k % 9 + 1) + SUITS[Math.floor(k / 9)];
    if (k < 34) return HONOR_NAMES[k - 27];
    return (k < 38 ? 'F' : 'S') + flowerNumber(k);
  }

  /** Parse '123m 456p 11z' notation (z: 1-4 winds, 5 Red, 6 Green, 7 White;
   *  f flowers, x seasons) into a list of kinds. */
  function parse(text) {
    var out = [], digits = [];
    var s = text.replace(/ /g, '');
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch >= '0' && ch <= '9') digits.push(+ch);
      else if ('mps'.indexOf(ch) >= 0) {
        var base = 'mps'.indexOf(ch) * 9;
        digits.forEach(function (d) { out.push(base + d - 1); });
        digits = [];
      } else if (ch === 'z' || ch === 'f' || ch === 'x') {
        var off = ch === 'z' ? 26 : ch === 'f' ? 33 : 37;
        digits.forEach(function (d) { out.push(off + d); });
        digits = [];
      } else throw new Error('bad tile notation: ' + text);
    }
    if (digits.length) throw new Error('dangling digits in: ' + text);
    return out;
  }

  function countsOf(kinds) {
    var c = new Array(N_KINDS).fill(0);
    kinds.forEach(function (k) { c[k]++; });
    return c;
  }

  function tilesOf(counts) {
    var out = [];
    for (var k = 0; k < N_KINDS; k++) for (var i = 0; i < counts[k]; i++) out.push(k);
    return out;
  }

  function fullSet() {
    var w = [];
    for (var k = 0; k < N_KINDS; k++) for (var i = 0; i < 4; i++) w.push(k);
    for (var f = 34; f < 42; f++) w.push(f);
    return w;
  }

  // ---- seeded RNG (sfc32 seeded by a string hash). Seeds are not meant to
  // match Python's Mersenne Twister; parity tests use exported walls.
  function hashSeed(str) {
    str = String(str);
    var h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (var i = 0; i < str.length; i++) {
      var k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }

  function Rng(seed) {
    var s = hashSeed(seed);
    this.a = s[0]; this.b = s[1]; this.c = s[2]; this.d = s[3];
    for (var i = 0; i < 12; i++) this.random();
  }
  Rng.prototype.random = function () {
    var a = this.a >>> 0, b = this.b >>> 0, c = this.c >>> 0, d = this.d >>> 0;
    var t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    this.a = a; this.b = b; this.c = c; this.d = d;
    return (t >>> 0) / 4294967296;
  };
  Rng.prototype.randrange = function (n) { return Math.floor(this.random() * n); };
  Rng.prototype.choice = function (arr) { return arr[this.randrange(arr.length)]; };
  Rng.prototype.shuffle = function (arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = this.randrange(i + 1);
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };

  /** Seeded shuffle of the 144-tile set (JS RNG; differs from Python's). */
  function buildWall(seed) { return new Rng('wall:' + seed).shuffle(fullSet()); }

  /** Draws from the front; kong and flower replacements from the back. A
   *  normal draw is refused once only `reserve` tiles remain (wall game). */
  function Wall(tiles, reserve) {
    this.tiles = tiles;
    this.head = 0;
    this.tail = tiles.length;
    this.reserve = reserve === undefined ? 14 : reserve;
    this.draws = 0;
  }
  Wall.prototype.remaining = function () { return this.tail - this.head; };
  Wall.prototype.canDraw = function () { return this.remaining() > this.reserve; };
  Wall.prototype.deal = function () { return this.tiles[this.head++]; };
  Wall.prototype.draw = function () { this.draws++; return this.tiles[this.head++]; };
  Wall.prototype.drawBack = function () {
    if (this.tail <= this.head) throw new Error('wall exhausted on replacement draw');
    this.tail--;
    this.draws++;
    return this.tiles[this.tail];
  };

  // =====================================================================
  // Hand: shanten, waits, decompositions (hand.py)
  // =====================================================================
  var INF = 99;
  var MODE_STD = 0, MODE_PUNGS = 1, MODE_CHOWS = 2;
  var FULL_MASK = [true, true, true, true];

  // Option sets are Pareto sets of [m, t, p] (sets, partial sets, eye pair).
  function optKey(opts) { return opts.map(function (o) { return o.join(','); }).join(';'); }
  function mkOpts(list) { list.key = optKey(list); return list; }
  var EMPTY = mkOpts([[0, 0, 0]]);

  function pareto(opts) {
    var seen = {}, uniq = [];
    opts.forEach(function (o) {
      var k = o.join(',');
      if (!seen[k]) { seen[k] = 1; uniq.push(o); }
    });
    var keep = uniq.filter(function (a) {
      for (var i = 0; i < uniq.length; i++) {
        var b = uniq[i];
        if (b !== a && b[0] >= a[0] && b[1] >= a[1] && b[2] >= a[2]) return false;
      }
      return true;
    });
    keep.sort(function (x, y) { return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });
    return mkOpts(keep);
  }

  var suitMemo = [new Map(), new Map(), new Map()];

  function suitOpts(tup, mode) {
    var key = tup.join('');
    var memo = suitMemo[mode];
    var r = memo.get(key);
    if (r) return r;
    var i = 0;
    while (i < 9 && tup[i] === 0) i++;
    if (i === 9) { memo.set(key, EMPTY); return EMPTY; }
    var c = tup, out = [];
    function sub(idx, dm, dt, dp) {
      var cc = c.slice();
      for (var j = 0; j < idx.length; j++) cc[idx[j]]--;
      var so = suitOpts(cc, mode);
      for (var q = 0; q < so.length; q++) {
        var o = so[q];
        if (o[2] + dp <= 1) out.push([o[0] + dm, o[1] + dt, o[2] + dp]);
      }
    }
    var ci = c[i];
    if (mode !== MODE_CHOWS) {
      if (ci >= 3) sub([i, i, i], 1, 0, 0);
      if (ci >= 2) sub([i, i], 0, 1, 0);
    }
    if (ci >= 2) sub([i, i], 0, 0, 1);
    if (mode !== MODE_PUNGS) {
      if (i <= 6 && c[i + 1] && c[i + 2]) sub([i, i + 1, i + 2], 1, 0, 0);
      if (i <= 7 && c[i + 1]) sub([i, i + 1], 0, 1, 0);
      if (i <= 6 && c[i + 2]) sub([i, i + 2], 0, 1, 0);
    }
    sub([i], 0, 0, 0);
    r = pareto(out);
    memo.set(key, r);
    return r;
  }

  function honorOpts(c, mode, skip) {
    var m = 0, q = 0;
    for (var k = 27; k < 34; k++) {
      if (skip.indexOf(k) >= 0) continue;
      var x = c[k];
      if (x >= 3) { if (mode === MODE_CHOWS) q++; else m++; }
      else if (x === 2) q++;
    }
    if (mode === MODE_CHOWS) return q ? mkOpts([[0, 0, 1]]) : EMPTY;
    if (q) return mkOpts([[m, q, 0], [m, q - 1, 1]]);
    return mkOpts([[m, 0, 0]]);
  }

  var mergeMemo = new Map();
  function merge(a, b) {
    var key = a.key + '|' + b.key;
    var r = mergeMemo.get(key);
    if (r) return r;
    var out = [];
    a.forEach(function (x) {
      b.forEach(function (y) {
        if (x[2] + y[2] <= 1) out.push([x[0] + y[0], x[1] + y[1], x[2] + y[2]]);
      });
    });
    r = out.length > 1 ? pareto(out) : mkOpts(out);
    mergeMemo.set(key, r);
    return r;
  }

  /** Standard (four sets + pair) shanten, optionally restricted.
   *  mask: [suit0, suit1, suit2, honors] allowed flags. forced: honour kinds
   *  that must end as a pung. -1 complete, 0 tenpai. */
  function shantenStd(c, k, mode, mask, forced) {
    k = k || 0; mode = mode || MODE_STD; mask = mask || FULL_MASK; forced = forced || [];
    var slots = 4 - k - forced.length;
    var base = 8 - 2 * k;
    forced.forEach(function (h) {
      var x = c[h];
      base -= x >= 3 ? 2 : x === 2 ? 1 : x === 1 ? 0 : -1;
    });
    var acc = EMPTY;
    for (var s = 0; s < 3; s++) {
      if (!mask[s]) continue;
      var o = s * 9, tup = c.slice(o, o + 9), any = false;
      for (var j = 0; j < 9; j++) if (tup[j]) { any = true; break; }
      if (any) acc = merge(acc, suitOpts(tup, mode));
    }
    if (mask[3]) acc = merge(acc, honorOpts(c, mode, forced));
    var best = -1;
    for (var i = 0; i < acc.length; i++) {
      var m = acc[i][0], t = acc[i][1], p = acc[i][2];
      var mm = m < slots ? m : slots;
      var free = slots - mm;
      var v = 2 * mm + (t < free ? t : free) + p;
      if (v > best) best = v;
    }
    var sh = base - best;
    if (!(mask[0] && mask[1] && mask[2] && mask[3])) {
      // every concealed tile must be usable at tenpai: at least 13 - 3k usable
      // tiles (hand.py shanten_std, 2026-12-07)
      var valid = 0, q;
      for (s = 0; s < 3; s++) if (mask[s]) for (q = 0; q < 9; q++) valid += c[s * 9 + q];
      for (q = 27; q < 34; q++) if (mask[3] || forced.indexOf(q) >= 0) valid += c[q];
      if (13 - 3 * k - valid > sh) sh = 13 - 3 * k - valid;
    }
    return sh;
  }

  function shantenSevenPairs(c, k) {
    if (k) return INF;
    var pairs = 0, kinds = 0;
    for (var i = 0; i < N_KINDS; i++) {
      if (c[i]) { kinds++; if (c[i] >= 2) pairs++; }
    }
    return 6 - pairs + (kinds < 7 ? 7 - kinds : 0);
  }

  var ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  function shantenOrphans(c, k) {
    if (k) return INF;
    var distinct = 0, pair = 0;
    ORPHANS.forEach(function (t) {
      if (c[t]) { distinct++; if (c[t] >= 2) pair = 1; }
    });
    return 13 - distinct - pair;
  }

  /** Best of standard, seven pairs and thirteen orphans. */
  function shanten(c, k) {
    k = k || 0;
    var s = shantenStd(c, k);
    if (k === 0) s = Math.min(s, shantenSevenPairs(c), shantenOrphans(c));
    return s;
  }

  function isComplete(c, k, sevenPairs) {
    k = k || 0;
    if (sevenPairs === undefined) sevenPairs = true;
    if (shantenStd(c, k) === -1) return true;
    if (k === 0) {
      if (sevenPairs && shantenSevenPairs(c) === -1) return true;
      if (shantenOrphans(c) === -1) return true;
    }
    return false;
  }

  var NEIGHBORS = [];
  (function () {
    for (var k = 0; k < N_KINDS; k++) {
      if (k >= 27) { NEIGHBORS.push([k]); continue; }
      var s = Math.floor(k / 9), r = k % 9, n = [];
      for (var x = Math.max(0, r - 2); x <= Math.min(8, r + 2); x++) n.push(s * 9 + x);
      NEIGHBORS.push(n);
    }
  })();

  function relevantKinds(c) {
    var rel = new Set();
    for (var k = 0; k < N_KINDS; k++) if (c[k]) NEIGHBORS[k].forEach(function (x) { rel.add(x); });
    return rel;
  }

  /** Kinds that complete a 13-tile (3n+1) hand. Ignores availability. */
  function waits(c, k, sevenPairs) {
    k = k || 0;
    if (sevenPairs === undefined) sevenPairs = true;
    var cand = relevantKinds(c);
    if (k === 0) ORPHANS.forEach(function (t) { cand.add(t); });
    var out = [];
    cand.forEach(function (t) {
      if (c[t] >= 4) return;
      c[t]++;
      if (isComplete(c, k, sevenPairs)) out.push(t);
      c[t]--;
    });
    return out.sort(function (a, b) { return a - b; });
  }

  /** All splits of concealed counts (3n+2 tiles) into sets and one pair:
   *  [[pairKind, [['pung'|'chow', kind], ...]], ...] in the simulator's order. */
  function decompositions(c) {
    var out = [], cc = c.slice(), sets = [];
    function rec(pair) {
      var i = 0;
      while (i < N_KINDS && cc[i] === 0) i++;
      if (i === N_KINDS) {
        if (pair !== null) out.push([pair, sets.map(function (s) { return s.slice(); })]);
        return;
      }
      if (pair === null && cc[i] >= 2) { cc[i] -= 2; rec(i); cc[i] += 2; }
      if (cc[i] >= 3) {
        cc[i] -= 3; sets.push(['pung', i]); rec(pair); sets.pop(); cc[i] += 3;
      }
      if (i < 27 && i % 9 <= 6 && cc[i + 1] && cc[i + 2]) {
        cc[i]--; cc[i + 1]--; cc[i + 2]--;
        sets.push(['chow', i]); rec(pair); sets.pop();
        cc[i]++; cc[i + 1]++; cc[i + 2]++;
      }
    }
    rec(null);
    return out;
  }

  // =====================================================================
  // Scoring (scoring.py). Melds are [type, kind, concealed]; a chow's kind is
  // its lowest tile. `c` is the concealed counts INCLUDING the winning tile.
  // =====================================================================
  function makeCtx(winTile, o) {
    o = o || {};
    var seat = o.seat || 0;
    return {
      winTile: winTile,
      selfDraw: !!o.selfDraw,
      seat: seat,
      seatWind: 27 + seat,
      prevailing: o.prevailing === undefined ? 27 : o.prevailing,
      flowers: (o.flowers || []).slice(),
      lastTile: !!o.lastTile,
      kongChain: o.kongChain || 0,
      robbingKong: !!o.robbingKong,
      heavenly: !!o.heavenly,
      earthly: !!o.earthly,
      human: !!o.human
    };
  }

  function Score(fan, items, shape, isLimit) {
    this.fan = fan; this.items = items; this.shape = shape; this.isLimit = !!isLimit;
  }

  function sumItems(items) {
    var t = 0;
    for (var k in items) t += items[k];
    return t;
  }

  function situational(ctx, std, items) {
    if (ctx.selfDraw) {
      if (ctx.kongChain >= 2) items.double_kong_win = std.double_kong_win;
      else if (ctx.kongChain === 1) items.win_on_kong = std.win_on_kong;
      else items.self_draw = std.self_draw;
    }
    if (ctx.robbingKong) items.robbing_kong = std.robbing_kong;
    if (ctx.lastTile) items.last_tile = std.last_tile;
  }

  function flowerItems(ctx, rules, items) {
    if (!rules.table.flower_table) return;
    var std = rules.standard_items;
    if (!ctx.flowers.length) { items.no_flowers = std.no_flowers; return; }
    var seatno = ctx.seat + 1;
    [0, 1].forEach(function (st) {
      var mine = ctx.flowers.filter(function (f) { return flowerSet(f) === st; });
      if (mine.length === 4) items['full_flower_set_' + st] = std.full_flower_set;
      else if (mine.some(function (f) { return flowerNumber(f) === seatno; }))
        items['seat_flower_' + st] = std.seat_flower;
    });
  }

  function suitProfile(allC) {
    var suits = new Set(), honors = false;
    for (var k = 0; k < 34; k++) {
      if (allC[k]) { if (k >= 27) honors = true; else suits.add(Math.floor(k / 9)); }
    }
    return { suits: suits, honors: honors };
  }

  function flushItems(prof, rules, items, skipHalf) {
    var std = rules.standard_items, vs = rules.house_rules.voided_suit;
    if (prof.suits.size === 1) {
      if (prof.honors) { if (!skipHalf) items.half_flush = std.half_flush; }
      else items.full_flush = std.full_flush;
    } else if (prof.suits.size === 2 && vs.enabled) {
      items.voided_suit = vs.fan;
    }
  }

  function limitsTileLevel(allC, melds, c, ctx, rules) {
    var lim = rules.limit_items, out = {};
    var kinds = [];
    for (var k = 0; k < 34; k++) if (allC[k]) kinds.push(k);
    if (kinds.length && kinds.every(function (x) { return x >= 27; })) out.all_honours = lim.all_honours;
    if (kinds.length && kinds.every(isTerminal)) out.pure_terminals = lim.pure_terminals;
    if (melds.filter(function (m) { return m[0] === 'kong'; }).length === 4) out.all_kongs = lim.all_kongs;
    if (!melds.length) {
      if (shantenOrphans(c) === -1) out.thirteen_orphans = lim.thirteen_orphans;
      var suits = new Set(kinds.filter(function (x) { return x < 27; }).map(function (x) { return Math.floor(x / 9); }));
      if (suits.size === 1 && !kinds.some(function (x) { return x >= 27; })) {
        var s = suits.values().next().value * 9;
        var pat = [3, 1, 1, 1, 1, 1, 1, 1, 3], ok = true;
        for (var i = 0; i < 9; i++) if (c[s + i] < pat[i]) ok = false;
        if (ok) out.nine_gates = lim.nine_gates;
      }
    }
    if (ctx.heavenly) out.heavenly_hand = lim.heavenly_hand;
    if (ctx.earthly) out.earthly_hand = lim.earthly_hand;
    if (ctx.human) out.human_hand = lim.human_hand;
    var jd = rules.house_rules.jade_dragons;
    if (jd.enabled) {
      jd.pairings.forEach(function (p) {
        var su = SUIT_NAMES[p.suit], d = DRAGON_NAMES[p.dragon];
        var good = kinds.every(function (x) { return (x < 27 && Math.floor(x / 9) === su) || x === d; });
        if (good && allC[d] >= 3) out[p.name + '_dragon'] = jd.fan;
      });
    }
    return out;
  }

  function stdFan(pair, sets, melds, ctx, rules, prof) {
    var std = rules.standard_items, interp = rules.interpretations || {};
    var items = {}, lim = {};
    // [type, kind, declaredMeld, concealed]
    var allsets = sets.map(function (s) { return [s[0], s[1], false, true]; })
      .concat(melds.map(function (m) { return [m[0], m[1], true, !!m[2]]; }));
    var chows = allsets.filter(function (s) { return s[0] === 'chow'; });
    var pungs = allsets.filter(function (s) { return s[0] !== 'chow'; });
    var pungKinds = pungs.map(function (s) { return s[1]; });
    var get = function (key, dflt) { return interp[key] === undefined ? dflt : interp[key]; };

    if (!melds.length) items.concealed_hand = std.concealed_hand;
    if (chows.length === 4) items.all_chows = std.all_chows;

    var dp = pungKinds.filter(function (k) { return DRAGONS.indexOf(k) >= 0; }).length;
    if (dp === 3) items.great_three_dragons = std.great_three_dragons;
    else if (dp === 2 && DRAGONS.indexOf(pair) >= 0) items.small_three_dragons = std.small_three_dragons;
    else if (dp) items.dragon_pung = std.dragon_pung * dp;

    var wp = pungKinds.filter(function (k) { return WINDS.indexOf(k) >= 0; }).length;
    var sfw = false;
    if (wp === 4) lim.great_four_winds = rules.limit_items.great_four_winds;
    if (wp === 3 && WINDS.indexOf(pair) >= 0) {
      sfw = true;
      items.small_four_winds = std.small_four_winds;
    }
    if (wp && (!sfw || get('small_four_winds_adds_wind_pungs', true))) {
      if (pungKinds.indexOf(ctx.seatWind) >= 0) items.seat_wind_pung = std.seat_wind_pung;
      if (pungKinds.indexOf(ctx.prevailing) >= 0) items.prevailing_wind_pung = std.prevailing_wind_pung;
    }

    if (pungs.length === 4) {
      var th = pungKinds.concat([pair]).every(function (k) { return isHonor(k) || isTerminal(k); });
      if (th && prof.honors && prof.suits.size) items.mixed_terminals = std.mixed_terminals;
      else if (!sfw || get('small_four_winds_adds_all_pungs', true)) items.all_pungs = std.all_pungs;
      // All concealed pungs: no claimed sets; a pung completed by a discard
      // counts as claimed unless the winning tile completes the pair.
      var claimed = pungs.some(function (s) { return s[2] && !s[3]; });
      if (!ctx.selfDraw && ctx.winTile !== pair) claimed = true;
      if (!claimed) {
        items.all_concealed_pungs = std.all_concealed_pungs;
        delete items.all_pungs;
        delete items.concealed_hand;
        if ('mixed_terminals' in items) items.mixed_terminals = std.mixed_terminals - std.all_pungs;
      }
    }

    var skipHalf = sfw && get('small_four_winds_includes_half_flush', true);
    flushItems(prof, rules, items, skipHalf);
    situational(ctx, std, items);
    flowerItems(ctx, rules, items);
    // House rule (user's choice 2026-12-08): a flat bonus per kong on top of
    // normal scoring (scoring.py). Off unless house_rules.kong_fan is enabled.
    var kf = rules.house_rules.kong_fan;
    if (kf && kf.enabled) {
      var nk = melds.filter(function (m) { return m[0] === 'kong'; }).length;
      if (nk) items.kongs = (kf.fan || 1) * nk;
    }
    return { items: items, lim: lim };
  }

  function meldTiles(allC, melds) {
    melds.forEach(function (m) {
      if (m[0] === 'chow') { allC[m[1]]++; allC[m[1] + 1]++; allC[m[1] + 2]++; }
      else allC[m[1]] += m[0] === 'kong' ? 4 : 3;
    });
    return allC;
  }

  /** Best-scoring interpretation of a complete hand, or null if incomplete.
   *  No fan cap; min_fan legality is isLegalWin(). */
  function score(c, melds, ctx, rules) {
    var k = melds.length;
    var allC = meldTiles(c.slice(), melds);
    var prof = suitProfile(allC);
    var hr = rules.house_rules, interp = rules.interpretations || {};
    var candidates = [];
    var decs = shantenStd(c, k) === -1 ? decompositions(c) : [];
    decs.forEach(function (d) {
      var r = stdFan(d[0], d[1], melds, ctx, rules, prof);
      candidates.push(new Score(sumItems(r.items), r.items, 'standard'));
      for (var name in r.lim) {
        var o = {}; o[name] = r.lim[name];
        candidates.push(new Score(r.lim[name], o, 'limit:' + name, true));
      }
    });
    if (!melds.length && hr.seven_pairs.enabled && shantenSevenPairs(c) === -1) {
      var items = { seven_pairs: hr.seven_pairs.fan };
      if (interp.seven_pairs_adds_concealed) items.concealed_hand = rules.standard_items.concealed_hand;
      flushItems(prof, rules, items, false);
      situational(ctx, rules.standard_items, items);
      flowerItems(ctx, rules, items);
      candidates.push(new Score(sumItems(items), items, 'seven_pairs'));
    }
    var complete = decs.length > 0 || candidates.length > 0 || (!melds.length && shantenOrphans(c) === -1);
    if (!complete) return null;
    var lims = limitsTileLevel(allC, melds, c, ctx, rules);
    for (var name2 in lims) {
      if (/_dragon$/.test(name2) && interp.jade_dragons_is_limit === false) continue;
      var o2 = {}; o2[name2] = lims[name2];
      candidates.push(new Score(lims[name2], o2, 'limit:' + name2, true));
    }
    if (!candidates.length) return null;
    var best = null;
    candidates.forEach(function (s) {
      if (!best || s.fan > best.fan || (s.fan === best.fan && s.isLimit && !best.isLimit)) best = s;
    });
    return best;
  }

  function flowerWin(nFlowers, rules) {
    var std = rules.standard_items;
    if (nFlowers >= 8) return new Score(std.big_flower_hand, { big_flower_hand: std.big_flower_hand }, 'flower:big_flower_hand', true);
    return new Score(std.flower_hand, { flower_hand: std.flower_hand }, 'flower:flower_hand', true);
  }

  function isLegalWin(s, rules) { return s !== null && s !== undefined && s.fan >= rules.table.min_fan; }

  // =====================================================================
  // Payouts (payouts.py): half-spicy; rules.payout_scheme 'half_gun' (current)
  // or 'full_gun' (the default when missing); fan above the cap pays the cap
  // =====================================================================
  var PAYOUT_SCHEMES = ['half_gun', 'full_gun'];
  function payoutScheme(rules) {
    var s = rules.payout_scheme || 'full_gun';
    if (PAYOUT_SCHEMES.indexOf(s) < 0) throw new Error('unknown payout_scheme ' + s + ' (use half_gun or full_gun)');
    return s;
  }
  function basePoints(fan, rules) {
    var table = rules.points_at_fan_limit_10;
    var cap = rules.payout_fan_cap || 10;
    var f = Math.min(Math.trunc(fan), cap);
    var keys = Object.keys(table).map(Number);
    if (f < Math.min.apply(null, keys)) return 0;
    return table[f];
  }

  /** What each other player pays on a self-draw, in multiples of base:
   *  rules.self_draw_pay, 2 when missing. The user set it to 1 on 2026-12-08
   *  (self-draw already scores +1 fan; paying double too counted it twice). */
  function selfDrawPay(rules) { return rules.self_draw_pay === undefined || rules.self_draw_pay === null ? 2 : rules.self_draw_pay; }
  /** What the winner collects, in multiples of base: 4 on a discard win, 3 x selfDrawPay on a self-draw. */
  function winnerTake(selfDraw, rules) { return selfDraw ? 3 * selfDrawPay(rules) : 4; }

  /** Net points per seat. Discard win: half gun, the discarder pays 2 x base
   *  and the other two 1 x base each; full gun, the discarder pays 4 x base.
   *  Self-draw: each other player pays selfDrawPay x base; wall game: nothing. Always zero-sum. */
  function settle(outcome, winner, loser, fan, selfDraw, rules) {
    var net = [0, 0, 0, 0], s;
    if (outcome !== 'win') return net;
    var b = basePoints(fan, rules);
    if (selfDraw || loser === null || loser === undefined || loser === '') {
      var m = selfDrawPay(rules);
      for (s = 0; s < 4; s++) {
        if (s !== winner) { net[s] -= m * b; net[winner] += m * b; }
      }
    } else if (payoutScheme(rules) === 'half_gun') {
      for (s = 0; s < 4; s++) {
        if (s === winner) continue;
        var pay = s === +loser ? 2 * b : b;
        net[s] -= pay; net[winner] += pay;
      }
    } else {
      net[loser] -= 4 * b;
      net[winner] += 4 * b;
    }
    return net;
  }

  function settleResult(r, rules) {
    if (r.outcome !== 'win') return [0, 0, 0, 0];
    return settle('win', r.winner, r.loser, r.score.fan, r.selfDraw || r.loser === null, rules);
  }

  // =====================================================================
  // One hand (game.py). Seat 0 is the dealer (East).
  //
  // Bot interface (same as the simulator):
  //   decideDiscard(game, seat) -> kind
  //   decideCall(game, seat, discard, options) -> option or null
  //       options: 'pung', 'kong', ['chow', low]
  //   decideKong(game, seat, options) -> option or null
  //       options: ['concealed', k], ['added', k]
  //   decideWin(game, seat, score) -> boolean
  //
  // game.steps() is a generator that yields each decision request
  // {seat, type: 'discard'|'call'|'kong'|'win', ...} and takes the answer via
  // next(answer), so an interface can answer for a human seat. game.play()
  // answers every request from the seat's bot and returns the Result.
  // =====================================================================
  function IllegalAction(msg) {
    var e = new Error(msg);
    e.name = 'IllegalAction';
    Object.setPrototypeOf(e, IllegalAction.prototype);
    return e;
  }
  IllegalAction.prototype = Object.create(Error.prototype);
  IllegalAction.prototype.constructor = IllegalAction;

  function Player(seat, bot) {
    this.seat = seat;
    this.counts = new Array(N_KINDS).fill(0);
    this.melds = [];
    this.flowers = [];
    this.discards = [];
    this.bot = bot;
    this.waits = new Set();
    this.drewOnce = false;
  }
  Player.prototype.nTiles = function () { return this.counts.reduce(function (a, b) { return a + b; }, 0); };

  function Result(outcome, o) {
    o = o || {};
    this.outcome = outcome;               // 'win' | 'wall'
    this.winner = o.winner === undefined ? null : o.winner;
    this.loser = o.loser === undefined ? null : o.loser;
    this.score = o.score || null;
    this.selfDraw = !!o.selfDraw;
    this.draws = o.draws || 0;
    this.turns = o.turns || 0;
    this.winTile = o.winTile === undefined ? null : o.winTile;
  }

  function sameOpt(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function findOpt(opts, choice) {
    for (var i = 0; i < opts.length; i++) if (sameOpt(opts[i], choice)) return opts[i];
    return undefined;
  }

  /**
   * new Game(wallTiles, bots, rules, {prevailingWind: 0..3, checkInvariants, onEvent})
   * onEvent(type, data) receives: deal, draw, flower, discard, claim, kong, win, wall.
   */
  function Game(wallTiles, bots, rules, opts) {
    opts = opts || {};
    this.rules = rules;
    this.wall = new Wall(wallTiles.slice(), rules.wall.dead_wall_reserve);
    this.players = [0, 1, 2, 3].map(function (s) { return new Player(s, bots ? bots[s] : null); });
    this.prevailing = 27 + (opts.prevailingWind || 0);
    this.visible = new Array(N_KINDS).fill(0);
    this.dealer = 0;
    this.turn = 0;
    this.turns = 0;
    this.anyCall = false;
    this.dealerDiscards = 0;
    this.lastDrawTaken = false;
    this.observer = opts.observer || null;
    this.onEvent = opts.onEvent || null;
    this.checkInvariants = !!opts.checkInvariants;
    this.sevenPairs = rules.house_rules.seven_pairs.enabled !== false;
    this.chowLeftOnly = rules.calls.chow_from_left_only !== false;
    this.result = null;
  }

  Game.prototype._emit = function (type, data) { if (this.onEvent) this.onEvent(type, data, this); };

  Game.prototype.unseen = function (seat) {
    var c = this.players[seat].counts, v = this.visible, out = [];
    for (var k = 0; k < N_KINDS; k++) out.push(4 - v[k] - c[k]);
    return out;
  };
  Game.prototype.remaining = function () { return this.wall.remaining(); };

  Game.prototype._refreshWaits = function (p) {
    var k = p.melds.length;
    p.waits = shanten(p.counts, k) === 0 ? new Set(waits(p.counts, k, this.sevenPairs)) : new Set();
  };

  Game.prototype._ctx = function (p, tile, selfDraw, kongChain, robbing, last, earthly) {
    kongChain = kongChain || 0;
    var first = selfDraw && kongChain === 0 && !this.anyCall;
    return makeCtx(tile, {
      selfDraw: selfDraw, seat: p.seat, prevailing: this.prevailing, flowers: p.flowers,
      lastTile: !!last, kongChain: kongChain, robbingKong: !!robbing,
      heavenly: first && p.seat === this.dealer && !p.drewOnce,
      earthly: !!earthly,
      human: first && p.seat !== this.dealer && !p.drewOnce
    });
  };

  Game.prototype._scoreWith = function (p, tile, ctx) {
    p.counts[tile]++;
    var s = score(p.counts, p.melds, ctx, this.rules);
    p.counts[tile]--;
    return s;
  };

  /** Engine-side legality check for a declared win. */
  Game.prototype.checkDeclaration = function (seat, tile, selfDraw) {
    var p = this.players[seat];
    return isLegalWin(this._scoreWith(p, tile, this._ctx(p, tile, selfDraw)), this.rules);
  };

  /** Tiles accounted for: wall + hands + flowers + discards + melds (144). */
  Game.prototype.conservation = function () {
    var total = this.wall.remaining();
    this.players.forEach(function (p) {
      total += p.nTiles() + p.flowers.length + p.discards.length;
      p.melds.forEach(function (m) { total += m[0] === 'kong' ? 4 : 3; });
    });
    return total;
  };

  Game.prototype._assert = function () {
    var n = this.conservation();
    if (n !== 144) throw new Error('tile conservation broken: ' + n);
  };

  Game.prototype._win = function (winner, loser, s, selfDraw, tile) {
    var r = new Result('win', { winner: winner, loser: loser, score: s, selfDraw: selfDraw,
      draws: this.wall.draws, turns: this.turns, winTile: tile });
    this._emit('win', r);
    return r;
  };
  Game.prototype._wallGame = function () {
    var r = new Result('wall', { draws: this.wall.draws, turns: this.turns });
    this._emit('wall', r);
    return r;
  };

  /** Set aside flowers, drawing replacements from the back. */
  Game.prototype._takeFlowers = function (p, tile) {
    while (isFlower(tile)) {
      p.flowers.push(tile);
      this._emit('flower', { seat: p.seat, tile: tile });
      if (p.flowers.length >= 7)
        return [tile, this._win(p.seat, null, flowerWin(p.flowers.length, this.rules), true, tile)];
      if (this.wall.remaining() === 0) return [null, this._wallGame()];
      tile = this.wall.drawBack();
    }
    return [tile, null];
  };

  Game.prototype.deal = function () {
    var n = this.rules.wall.hand_size, self = this;
    for (var i = 0; i < n; i++) {
      this.players.forEach(function (p) {
        var t = self.wall.deal();
        if (isFlower(t)) p.flowers.push(t); else p.counts[t]++;
      });
    }
    this.players.forEach(function (p) {
      while (p.nTiles() < n) {
        var t = self.wall.drawBack();
        if (isFlower(t)) p.flowers.push(t); else p.counts[t]++;
      }
      self._refreshWaits(p);
    });
    this._emit('deal', null);
    for (var s = 0; s < 4; s++) {
      var p = this.players[s];
      if (p.flowers.length >= 7)
        return this._win(p.seat, null, flowerWin(p.flowers.length, this.rules), true, null);
    }
    return null;
  };

  function ask(req) { return req; }

  Game.prototype._afterTile = function* (p, tile, kongChain) {
    var last = !this.wall.canDraw(), ctx, s;
    if (p.waits.has(tile)) {
      ctx = this._ctx(p, tile, true, kongChain, false, last);
      s = score(p.counts, p.melds, ctx, this.rules);
      if (isLegalWin(s, this.rules) && (yield ask({ seat: p.seat, type: 'win', tile: tile, score: s, selfDraw: true })))
        return this._win(p.seat, null, s, true, tile);
    }
    p.drewOnce = true;
    for (;;) {
      var opts = [], k;
      for (k = 0; k < N_KINDS; k++) if (p.counts[k] === 4) opts.push(['concealed', k]);
      p.melds.forEach(function (m) { if (m[0] === 'pung' && p.counts[m[1]] >= 1) opts.push(['added', m[1]]); });
      if (!opts.length || this.wall.remaining() === 0) return null;
      var choice = yield ask({ seat: p.seat, type: 'kong', options: opts });
      if (!choice) return null;
      var c0 = findOpt(opts, choice);
      if (!c0) throw IllegalAction('kong ' + JSON.stringify(choice) + ' not in ' + JSON.stringify(opts));
      var kind = c0[0];
      k = c0[1];
      if (kind === 'added') {
        // robbing the kong
        var others = this._others(p.seat);
        for (var i = 0; i < 3; i++) {
          var q = this.players[others[i]];
          if (q.waits.has(k)) {
            ctx = this._ctx(q, k, false, 0, true);
            s = this._scoreWith(q, k, ctx);
            if (isLegalWin(s, this.rules) && (yield ask({ seat: q.seat, type: 'win', tile: k, score: s, selfDraw: false, robbing: true, from: p.seat }))) {
              // the robbed tile goes out like a discard, so all 144 stay accounted for
              p.counts[k]--;
              p.discards.push(k);
              return this._win(q.seat, p.seat, s, false, k);
            }
          }
        }
        p.counts[k]--;
        var idx = p.melds.findIndex(function (m) { return m[0] === 'pung' && m[1] === k && !m[2]; });
        p.melds[idx] = ['kong', k, false];
        this.visible[k] += 1;
      } else {
        p.counts[k] -= 4;
        p.melds.push(['kong', k, true]);
        this.visible[k] += 4;
      }
      this._emit('kong', { seat: p.seat, kind: kind, tile: k });
      this.anyCall = true;
      this._refreshWaits(p);
      kongChain++;
      var t = this.wall.drawBack();
      var tf = this._takeFlowers(p, t);
      if (tf[1]) return tf[1];
      t = tf[0];
      p.counts[t]++;
      this._emit('draw', { seat: p.seat, tile: t, replacement: true });
      last = !this.wall.canDraw();
      if (p.waits.has(t)) {
        ctx = this._ctx(p, t, true, kongChain, false, last);
        s = score(p.counts, p.melds, ctx, this.rules);
        if (isLegalWin(s, this.rules) && (yield ask({ seat: p.seat, type: 'win', tile: t, score: s, selfDraw: true })))
          return this._win(p.seat, null, s, true, t);
      }
    }
  };

  Game.prototype._others = function (seat) { return [(seat + 1) % 4, (seat + 2) % 4, (seat + 3) % 4]; };

  Game.prototype._discard = function* (p) {
    var d = yield ask({ seat: p.seat, type: 'discard' });
    if (!(Number.isInteger(d) && d >= 0 && d < N_KINDS) || p.counts[d] <= 0)
      throw IllegalAction('seat ' + p.seat + ' discarded ' + JSON.stringify(d) + ' not in hand');
    p.counts[d]--;
    p.discards.push(d);
    this.visible[d]++;
    this._refreshWaits(p);
    if (p.seat === this.dealer) this.dealerDiscards++;
    this._emit('discard', { seat: p.seat, tile: d });
    if (this.observer) this.observer(this, p.seat);
    return d;
  };

  /**
   * What each other seat may do with seat's discard d, in the engine's asking
   * order: [{seat, win: Score|null, calls: ['pung'(,'kong')]|null, chows: [['chow', low], ...]|null}].
   * win is set only when the hand is a legal win. Used by _claims and by the
   * multiplayer referee (2026-12-09), which asks every player at once.
   */
  Game.prototype.claimOptions = function (seat, d, last) {
    var earthly = seat === this.dealer && this.dealerDiscards === 1 && !this.anyCall;
    var cands = this.chowLeftOnly ? [(seat + 1) % 4] : this._others(seat), self = this;
    return this._others(seat).map(function (qs) {
      var q = self.players[qs], o = { seat: qs, win: null, calls: null, chows: null };
      if (q.waits.has(d)) {
        var s = self._scoreWith(q, d, self._ctx(q, d, false, 0, false, last, earthly));
        if (isLegalWin(s, self.rules)) o.win = s;
      }
      if (q.counts[d] >= 2) o.calls = q.counts[d] >= 3 ? ['pung', 'kong'] : ['pung'];
      if (d < 27 && cands.indexOf(qs) >= 0) {
        var c = q.counts, r = d % 9, copts = [];
        [d - 2, d - 1, d].forEach(function (low) {
          var lr = r - (d - low);
          if (lr >= 0 && lr <= 6) {
            var ok = true;
            for (var j = 0; j < 3; j++) if (low + j !== d && !(c[low + j] > 0)) ok = false;
            if (ok) copts.push(['chow', low]);
          }
        });
        if (copts.length) o.chows = copts;
      }
      return o;
    });
  };

  Game.prototype._claims = function* (seat, d, last) {
    var opts = this.claimOptions(seat, d, last), i, o, ch;
    for (i = 0; i < 3; i++) {
      o = opts[i];
      if (o.win && (yield ask({ seat: o.seat, type: 'win', tile: d, score: o.win, selfDraw: false, from: seat })))
        return [this._win(o.seat, seat, o.win, false, d), null];
    }
    for (i = 0; i < 3; i++) {
      o = opts[i];
      if (o.calls) {
        ch = yield ask({ seat: o.seat, type: 'call', tile: d, from: seat, options: o.calls });
        if (ch) {
          var c1 = findOpt(o.calls, ch);
          if (c1 === undefined) throw IllegalAction('call ' + JSON.stringify(ch) + ' not in ' + JSON.stringify(o.calls));
          return [null, [o.seat, c1, d]];
        }
      }
    }
    // chows in the candidates' order (the player after the discarder first)
    var cands = this.chowLeftOnly ? [(seat + 1) % 4] : this._others(seat);
    for (i = 0; i < cands.length; i++) {
      o = opts.filter(function (x) { return x.seat === cands[i]; })[0];
      if (o.chows) {
        ch = yield ask({ seat: o.seat, type: 'call', tile: d, from: seat, options: o.chows });
        if (ch) {
          var c2 = findOpt(o.chows, ch);
          if (!c2) throw IllegalAction('chow ' + JSON.stringify(ch) + ' not in ' + JSON.stringify(o.chows));
          return [null, [o.seat, c2, d]];
        }
      }
    }
    return [null, null];
  };

  /** Generator over one hand: yields decision requests, returns the Result. */
  Game.prototype.steps = function* () {
    var r = this.deal();
    if (r) return (this.result = r);
    var needDraw = true, pendingKong = false;
    for (;;) {
      var p = this.players[this.turn];
      this.turns++;
      if (needDraw || pendingKong) {
        var t, kc;
        if (pendingKong) { t = this.wall.drawBack(); kc = 1; }
        else {
          if (!this.wall.canDraw()) return (this.result = this._wallGame());
          t = this.wall.draw();
          kc = 0;
          if (!this.wall.canDraw()) this.lastDrawTaken = true;
        }
        var tf = this._takeFlowers(p, t);
        if (tf[1]) return (this.result = tf[1]);
        t = tf[0];
        p.counts[t]++;
        this._emit('draw', { seat: p.seat, tile: t, replacement: pendingKong });
        r = yield* this._afterTile(p, t, kc);
        if (r) return (this.result = r);
      }
      pendingKong = false;
      if (this.checkInvariants) this._assert();
      var d = yield* this._discard(p);
      var last = this.lastDrawTaken;
      var rc = yield* this._claims(p.seat, d, last);
      this.lastDrawTaken = false;
      if (rc[0]) return (this.result = rc[0]);
      var claim = rc[1];
      if (claim) {
        var o = claim[0], ch = claim[1], q = this.players[o];
        p.discards.pop();
        this.anyCall = true;
        if (ch === 'pung') {
          q.counts[d] -= 2;
          q.melds.push(['pung', d, false]);
          this.visible[d] += 2;
          needDraw = false;
        } else if (ch === 'kong') {
          q.counts[d] -= 3;
          q.melds.push(['kong', d, false]);
          this.visible[d] += 3;
          needDraw = false;
          pendingKong = true;
          this._emit('claim', { seat: o, from: p.seat, type: ch, tile: d });
          if (this.wall.remaining() === 0) return (this.result = this._wallGame());
        } else {
          var low = ch[1];
          for (var x = low; x < low + 3; x++) {
            if (x !== d) { q.counts[x]--; this.visible[x]++; }
          }
          q.melds.push(['chow', low, false]);
          needDraw = false;
        }
        if (ch !== 'kong') this._emit('claim', { seat: o, from: p.seat, type: ch, tile: d });
        this._refreshWaits(q);
        this.turn = o;
      } else {
        this.turn = (this.turn + 1) % 4;
        needDraw = true;
      }
    }
  };

  /** Answer a request from a bot. */
  function answer(bot, game, req) {
    switch (req.type) {
      case 'discard': return bot.decideDiscard(game, req.seat);
      case 'call': return bot.decideCall(game, req.seat, req.tile, req.options);
      case 'kong': return bot.decideKong(game, req.seat, req.options);
      case 'win': return bot.decideWin(game, req.seat, req.score);
    }
    throw new Error('unknown request ' + req.type);
  }

  /** Drive a steps() generator to the end, answering with each seat's bot. */
  function drive(gen, game, bots) {
    var it = gen.next();
    while (!it.done) {
      var req = it.value;
      it = gen.next(answer(bots[req.seat], game, req));
    }
    return it.value;
  }

  Game.prototype.play = function () {
    return drive(this.steps(), this, this.players.map(function (p) { return p.bot; }));
  };

  function playHand(wallTiles, bots, rules, opts) { return new Game(wallTiles, bots, rules, opts).play(); }

  // =====================================================================
  // Bots. Seats take a spec {type, difficulty}. 'random' lives here;
  // engine/hkmj-bots.js registers 'standard', 'ev' and 'gambler'.
  // =====================================================================
  /** Random legal play (simulator tier 1): random discard, never calls or
   *  declares kongs, always takes a legal win. */
  function RandomBot(rng) { this.rng = rng; this.type = 'random'; }
  RandomBot.prototype.decideDiscard = function (g, seat) { return this.rng.choice(tilesOf(g.players[seat].counts)); };
  RandomBot.prototype.decideCall = function () { return null; };
  RandomBot.prototype.decideKong = function () { return null; };
  RandomBot.prototype.decideWin = function () { return true; };

  var BOT_TYPES = {
    random: function (spec, rng) { return new RandomBot(rng); }
  };
  var PLANNED_BOTS = ['standard', 'ev', 'gambler'];

  function registerBot(type, factory) { BOT_TYPES[type] = factory; }

  /** spec: {type: 'random'|'standard'|'ev'|'gambler', difficulty?: number}. */
  function createBot(spec, rng, rules) {
    spec = typeof spec === 'string' ? { type: spec } : spec;
    var f = BOT_TYPES[spec.type];
    if (!f) {
      if (PLANNED_BOTS.indexOf(spec.type) >= 0)
        throw new Error("bot type '" + spec.type + "' needs engine/hkmj-bots.js loaded");
      throw new Error("unknown bot type '" + spec.type + "'");
    }
    return f(spec, rng, rules);
  }

  // =====================================================================
  // Matches and game modes (game_sim.py).
  //   quick      : a single hand
  //   wind_round : one prevailing-wind round; ends when the deal has passed
  //                four times
  //   full       : four wind rounds E, S, W, N
  // rules.deal_rotation (game_sim.py deal_passes):
  //   every_hand   : the deal passes after every hand (current rule): a wind
  //                  round is exactly 4 hands, a full game 16
  //   dealer_keeps : default when missing: the dealer keeps the deal on a
  //                  dealer win and on a wall game; it passes only when a
  //                  non-dealer wins
  // Players are numbered 0..3 by their physical place; player 0 deals first.
  // In each hand, seat s (0 = dealer/East) is player (dealer + s) % 4.
  // =====================================================================
  var DEAL_ROTATIONS = ['every_hand', 'dealer_keeps'];
  function dealRotation(rules) {
    var rot = rules.deal_rotation || 'dealer_keeps';
    if (DEAL_ROTATIONS.indexOf(rot) < 0) throw new Error('unknown deal_rotation ' + rot + ' (use every_hand or dealer_keeps)');
    return rot;
  }
  function dealPasses(r, rules) {
    if (dealRotation(rules) === 'every_hand') return true;
    return r.outcome === 'win' && r.winner !== 0;      // a non-dealer won
  }

  var MODES = {
    quick: { rounds: 1, singleHand: true },
    wind_round: { rounds: 1, singleHand: false },
    full: { rounds: 4, singleHand: false }
  };

  /**
   * new Match({rules, mode, players: [spec x4] or bot objects, seed,
   *            wallFor(handNo) -> tiles (optional), maxHands, checkInvariants, onEvent})
   */
  function Match(opts) {
    if (!MODES[opts.mode]) throw new Error('unknown mode ' + opts.mode);
    this.rules = opts.rules;
    this.mode = opts.mode;
    this.seed = opts.seed === undefined ? Date.now() : opts.seed;
    this.maxHands = opts.maxHands || 300;
    this.checkInvariants = !!opts.checkInvariants;
    this.onEvent = opts.onEvent || null;
    this.wallFor = opts.wallFor || null;
    var self = this;
    this.specs = opts.players.map(function (sp) { return sp; });
    this.bots = opts.players.map(function (sp, i) {
      if (sp && typeof sp.decideDiscard === 'function') return sp;
      return createBot(sp, new Rng(self.seed + ':bot:' + i), self.rules);
    });
    this.scores = [0, 0, 0, 0];
    this.dealer = 0;
    this.prevailing = 0;
    this.passes = 0;
    this.handNo = 0;
    this.hands = [];
    this.game = null;
    this.done = false;
    this.endedBy = null;          // 'rounds' or 'hand_cap' (maxHands guard, as in game_sim.py)
  }

  /** Seat -> physical player for the current hand. */
  Match.prototype.seatPlayers = function () {
    var d = this.dealer;
    return [0, 1, 2, 3].map(function (s) { return (d + s) % 4; });
  };

  Match.prototype._newHand = function () {
    var phys = this.seatPlayers(), self = this;
    var tiles = this.wallFor ? this.wallFor(this.handNo) : buildWall(this.seed + ':' + this.handNo);
    this.game = new Game(tiles, phys.map(function (p) { return self.bots[p]; }), this.rules, {
      prevailingWind: this.prevailing, checkInvariants: this.checkInvariants,
      onEvent: this.onEvent
    });
    this.game.players.forEach(function (pl, s) { pl.player = phys[s]; });
    return phys;
  };

  Match.prototype._finishHand = function (r, phys) {
    var g = this.game;
    if (g.conservation() !== 144) throw new Error('tile conservation broken after hand ' + this.handNo);
    var netSeat = settleResult(r, this.rules), net = [0, 0, 0, 0];
    for (var s = 0; s < 4; s++) { net[phys[s]] = netSeat[s]; this.scores[phys[s]] += netSeat[s]; }
    var rec = {
      hand: this.handNo, prevailing: 'ESWN'[this.prevailing], dealer: this.dealer,
      outcome: r.outcome,
      winner: r.outcome === 'win' ? phys[r.winner] : null,
      loser: r.outcome === 'win' && r.loser !== null ? phys[r.loser] : null,
      selfDraw: r.selfDraw, fan: r.score ? r.score.fan : null,
      items: r.score ? r.score.items : null, shape: r.score ? r.score.shape : null,
      net: net, result: r
    };
    this.hands.push(rec);
    if (dealPasses(r, this.rules)) {
      this.dealer = (this.dealer + 1) % 4;
      this.passes++;
      if (this.passes === 4) { this.passes = 0; this.prevailing++; }
    }
    this.handNo++;
    var m = MODES[this.mode];
    if (m.singleHand || this.prevailing >= m.rounds) { this.done = true; this.endedBy = 'rounds'; }
    else if (this.handNo >= this.maxHands) { this.done = true; this.endedBy = 'hand_cap'; }
    if (this.scores.reduce(function (a, b) { return a + b; }, 0) !== 0) throw new Error('match not zero-sum');
    return rec;
  };

  /** Generator over the whole match: yields each hand's decision requests
   *  (with req.player = physical player), returns the match summary. */
  Match.prototype.steps = function* () {
    while (!this.done) {
      var phys = this._newHand();
      var gen = this.game.steps(), it = gen.next();
      while (!it.done) {
        it.value.player = phys[it.value.seat];
        it = gen.next(yield it.value);
      }
      this._finishHand(it.value, phys);
    }
    return this.summary();
  };

  Match.prototype.play = function () {
    var gen = this.steps(), it = gen.next(), self = this;
    while (!it.done) {
      var req = it.value;
      it = gen.next(answer(self.bots[req.player], self.game, req));
    }
    return it.value;
  };

  Match.prototype.summary = function () {
    return { mode: this.mode, hands: this.hands.length, scores: this.scores.slice(),
      finished: this.done, endedBy: this.endedBy, prevailing: this.prevailing, dealer: this.dealer };
  };

  return {
    // tiles
    N_KINDS: N_KINDS, EAST: EAST, SOUTH: SOUTH, WEST: WEST, NORTH: NORTH,
    RED: RED, GREEN: GREEN, WHITE: WHITE, DRAGONS: DRAGONS, WINDS: WINDS,
    isHonor: isHonor, isTerminal: isTerminal, isFlower: isFlower,
    flowerNumber: flowerNumber, flowerSet: flowerSet, tileName: tileName,
    parse: parse, countsOf: countsOf, tilesOf: tilesOf, fullSet: fullSet,
    Rng: Rng, buildWall: buildWall, Wall: Wall,
    // hand
    INF: INF, MODE_STD: MODE_STD, MODE_PUNGS: MODE_PUNGS, MODE_CHOWS: MODE_CHOWS,
    shantenStd: shantenStd, shantenSevenPairs: shantenSevenPairs,
    shantenOrphans: shantenOrphans, shanten: shanten, isComplete: isComplete,
    waits: waits, decompositions: decompositions, relevantKinds: relevantKinds,
    // scoring and payouts
    makeCtx: makeCtx, Score: Score, score: score, flowerWin: flowerWin, flowerItems: flowerItems,
    isLegalWin: isLegalWin, basePoints: basePoints, settle: settle, settleResult: settleResult,
    selfDrawPay: selfDrawPay, winnerTake: winnerTake,
    // engine
    IllegalAction: IllegalAction, Game: Game, Result: Result, playHand: playHand, drive: drive,
    // bots and matches
    RandomBot: RandomBot, createBot: createBot, registerBot: registerBot,
    Match: Match, MODES: MODES, dealPasses: dealPasses, dealRotation: dealRotation
  };
});
