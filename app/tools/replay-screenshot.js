// Replay a position rebuilt from a coach screenshot (app/tests/coach-positions.json)
// to see how each discard actually turns out.
//
//   node app/tools/replay-screenshot.js <positions.json> <id> [replays=400]
//
// What the player cannot see is dealt at random each replay: the opponents'
// concealed tiles and the order of the wall come from the unseen tiles. The
// player's 14th tile is put back on the wall and drawn first, so the game
// resumes at the player's discard. The chosen discard is forced, then four
// noise-free EV bots (the policy the coach describes) play to the end.
// Prints, per discard: the coach's % and the share of replays won, with mean
// points. Exported as replayPosition() for the tests.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));

function meldTiles(m) {
  const [kind, t] = m;
  return kind === 'chow' ? [t, t + 1, t + 2] : kind === 'kong' ? [t, t, t, t] : [t, t, t];
}

/** One replay of `spec` with `forced` as the first discard; returns {won, lost, net}. */
function playOnce(spec, forced, seedTag, rules) {
  rules = rules || RULES;
  const rng = new H.Rng(seedTag);
  const seat = spec.seat, pool = new Array(42).fill(0);
  for (let k = 0; k < 34; k++) pool[k] = 4;
  for (let f = 34; f < 42; f++) pool[f] = 1;
  const take = (k) => { if (--pool[k] < 0) throw new Error('position uses tile ' + k + ' more than it exists'); };
  const melds = [0, 1, 2, 3].map((s) => ((spec.melds || {})[s] || []).map((m) => [m[0], m[1], !!m[2]]));
  const discards = [0, 1, 2, 3].map((s) => ((spec.discards || {})[s] || []).slice());
  const flowers = [0, 1, 2, 3].map((s) => (s === seat ? spec.flowers || [] : ((spec.otherFlowers || {})[s] || [])).slice());
  spec.hand.forEach(take);
  melds.forEach((ms) => ms.forEach((m) => meldTiles(m).forEach(take)));
  discards.forEach((ds) => ds.forEach(take));
  flowers.forEach((fs) => fs.forEach(take));
  // the rest, shuffled; opponents' concealed tiles come from the non-flowers
  const rest = [];
  pool.forEach((n, k) => { for (let i = 0; i < n; i++) rest.push(k); });
  rng.shuffle(rest);
  const counts = [0, 1, 2, 3].map(() => new Array(34).fill(0));
  spec.hand.forEach((k) => counts[seat][k]++);
  const drawn = spec.hand[spec.hand.length - 1];
  counts[seat][drawn]--;
  const nextSuit = () => { for (let i = 0; i < rest.length; i++) if (rest[i] < 34) return rest.splice(i, 1)[0]; throw new Error('no tiles left'); };
  for (let s = 0; s < 4; s++) {
    if (s === seat) continue;
    let need = 13 - 3 * melds[s].length;
    while (need-- > 0) counts[s][nextSuit()]++;
    // A random 13 is much further from ready than a hand that has been
    // played for a while, which made the player win far too often. So each
    // opponent works its hand first: one draw-and-discard per discard it
    // has made (plus 2), keeping the fewest steps from ready. The tile it
    // throws goes back among the unseen tiles, so nothing visible changes.
    const k = melds[s].length, c = counts[s];
    for (let step = 0; step < discards[s].length + 2; step++) {
      c[nextSuit()]++;
      let best = Infinity, cands = [];
      for (let t = 0; t < 34; t++) {
        if (!c[t]) continue;
        c[t]--;
        const d = H.shanten(c, k);
        c[t]++;
        if (d < best) { best = d; cands = [t]; } else if (d === best) cands.push(t);
      }
      const out = cands[Math.floor(rng.random() * cands.length)];
      c[out]--;
      rest.splice(Math.floor(rng.random() * (rest.length + 1)), 0, out);
    }
  }
  // wall: live tiles + the reserve; any surplus (unseen flowers or a misread
  // count) is dropped from the back so the turns left match the screenshot
  const reserve = rules.wall.dead_wall_reserve;
  const wallTiles = [drawn].concat(rest).slice(0, spec.live + 1 + reserve);
  const bots = [0, 1, 2, 3].map((i) => B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng(seedTag + ':b' + i), rules));
  const g = new H.Game(wallTiles, bots, rules, { prevailingWind: spec.prevailing - 27 });
  g.dealer = spec.dealer === undefined ? 0 : spec.dealer;
  g.turn = seat;
  g.deal = function () {
    for (let s = 0; s < 4; s++) {
      const p = this.players[s];
      p.counts = counts[s];
      p.melds = melds[s];
      p.discards = discards[s];
      p.flowers = flowers[s];
      p.drewOnce = true;
      this._refreshWaits(p);
    }
    this.visible = new Array(34).fill(0);
    for (let s = 0; s < 4; s++) {
      discards[s].forEach((k) => this.visible[k]++);
      melds[s].forEach((m) => meldTiles(m).forEach((k) => this.visible[k]++));
    }
    this.anyCall = melds.some((ms) => ms.length > 0);
    this.dealerDiscards = 2;
    return null;
  };
  const gen = g.steps();
  let it = gen.next(), forcedDone = false;
  while (!it.done) {
    const req = it.value, bot = bots[req.seat];
    let a;
    if (!forcedDone && req.seat === seat && req.type === 'discard') { a = forced; forcedDone = true; }
    else if (!forcedDone && req.seat === seat && req.type === 'win') a = false;     // replay the discard, not a win on the redraw
    else if (!forcedDone && req.seat === seat && req.type === 'kong') a = null;
    else if (req.type === 'discard') a = bot.decideDiscard(g, req.seat);
    else if (req.type === 'call') a = bot.decideCall(g, req.seat, req.tile, req.options);
    else if (req.type === 'kong') a = bot.decideKong(g, req.seat, req.options);
    else a = bot.decideWin(g, req.seat, req.score);
    it = gen.next(a);
  }
  const res = it.value, net = H.settleResult(res, rules);
  return { won: res.outcome === 'win' && res.winner === seat, lost: res.outcome === 'win' && res.winner !== seat, net: net[seat] };
}

/** Every distinct discard of `spec`, replayed `n` times each: [{tile, n, wins, net}]. */
function replayPosition(spec, n, rules) {
  const out = [];
  for (const t of [...new Set(spec.hand)]) {
    let wins = 0, net = 0, lost = 0;
    for (let r = 0; r < n; r++) {
      const x = playOnce(spec, t, 'shot:' + spec.id + ':' + r, rules);   // same hidden deal for every discard
      wins += x.won ? 1 : 0; lost += x.lost ? 1 : 0; net += x.net;
    }
    out.push({ tile: t, n, wins, lost, net });
  }
  return out;
}

module.exports = { playOnce, replayPosition };

if (require.main === module) {
  const C = require(path.join(__dirname, '..', 'ui', 'coach.js'));
  const file = process.argv[2], id = process.argv[3], n = +(process.argv[4] || 400);
  const raw = require(path.resolve(file));
  const spec = (raw.positions || raw).find((p) => p.id === id);
  if (!spec) throw new Error('no position ' + id);
  // coach rows from the same rebuilt game (no hidden tiles needed)
  const g = { players: [0, 1, 2, 3].map((s) => ({ counts: new Array(34).fill(0), melds: (spec.melds || {})[s] || [], flowers: s === spec.seat ? spec.flowers || [] : [], discards: (spec.discards || {})[s] || [] })),
    prevailing: spec.prevailing, wall: { reserve: RULES.wall.dead_wall_reserve, remaining: () => spec.live + RULES.wall.dead_wall_reserve } };
  spec.hand.forEach((k) => g.players[spec.seat].counts[k]++);
  g.unseen = (s) => {
    const u = new Array(34).fill(4);
    g.players[s].counts.forEach((c, k) => { u[k] -= c; });
    g.players.forEach((p) => { p.discards.forEach((k) => u[k]--); p.melds.forEach((m) => meldTiles(m).forEach((k) => u[k]--)); });
    return u.map((x) => Math.max(0, x));
  };
  const rows = C.analyse(g, spec.seat, RULES);
  const t0 = Date.now(), res = replayPosition(spec, n);
  const name = (k) => H.tileName(k);
  console.log(spec.id + ': ' + spec.label + ' (' + n + ' replays per discard, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  console.log('discard  coach%   EV   replays won   mean pts   target');
  for (const r of rows) {
    const x = res.find((y) => y.tile === r.tile), se = Math.sqrt((x.wins / n) * (1 - x.wins / n) / n);
    console.log(name(r.tile).padEnd(8), (100 * r.p).toFixed(1).padStart(5) + '%', r.ev.toFixed(1).padStart(6),
      ((100 * x.wins / n).toFixed(1) + '% ±' + (100 * se).toFixed(1)).padStart(13), (x.net / n).toFixed(1).padStart(9), '  ' + r.plan);
  }
}
