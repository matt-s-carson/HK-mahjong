// Builds app/tests/replay-positions.json: ground truth for the win-chance
// estimator's ranking of discards.
//
// Positions come from simulated quick games (EV bots at difficulty 2). At a
// random quarter of a seat's discard turns (at most two per game, concealed
// hands with 3+ turns left), every discard is played out `rollouts` times:
// draw from the unseen tiles, discard by fewest steps from ready then most
// useful tiles, and count how often a standard hand completes within the
// turns left. No opponents and no fan minimum: this measures speed only,
// which is what the estimator's step chain is meant to model.
//
// usage: node app/tools/replay-positions.js <seedPrefix> <positions> <rollouts> <out.json>
// The stored file merged seven runs (prefixes a-g, 36 positions each, 250
// rollouts), about 30 minutes on 7 cores. Positions depend on the bots, so a
// rerun after a bot change gives different positions.
'use strict';
const fs = require('fs');
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));

const prefix = process.argv[2] || 'a', NPTS = +(process.argv[3] || 36), NROLL = +(process.argv[4] || 250);
const out = process.argv[5] || 'replay-positions-' + prefix + '.json';

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const sh = (c) => H.shantenStd(c, 0);
function useful(c, pool) {
  const s = sh(c); let m = 0;
  for (const t of H.relevantKinds(c)) if (pool[t] > 0 && c[t] < 4) { c[t]++; if (sh(c) < s) m += pool[t]; c[t]--; }
  return m;
}
function greedyDiscard(c, pool) {
  let bs = 99, cand = [];
  for (let t = 0; t < 34; t++) if (c[t]) { c[t]--; const s = sh(c); c[t]++; if (s < bs) { bs = s; cand = [t]; } else if (s === bs) cand.push(t); }
  if (cand.length === 1) return cand[0];
  let best = -1, bt = cand[0];
  for (const t of cand) { c[t]--; const u = useful(c, pool); c[t]++; if (u > best) { best = u; bt = t; } }
  return bt;
}
function rollout(hand, unseen, draws, n, seed) {
  const rnd = mulberry(seed); let wins = 0;
  const wall0 = []; unseen.forEach((u, t) => { for (let i = 0; i < u; i++) wall0.push(t); });
  for (let r = 0; r < n; r++) {
    const c = hand.slice(), wall = wall0.slice(), vis = unseen.slice();
    for (let d = 0; d < draws; d++) {
      const j = d + Math.floor(rnd() * (wall.length - d)); [wall[d], wall[j]] = [wall[j], wall[d]];
      const t = wall[d]; c[t]++; vis[t]--;
      if (sh(c) === -1) { wins++; break; }
      c[greedyDiscard(c, vis)]--;
    }
  }
  return wins / n;
}

const pts = [];
for (let g = 0; pts.length < NPTS; g++) {
  const bots = { 1: { type: 'ev', difficulty: 2 }, 2: { type: 'ev', difficulty: 2 }, 3: { type: 'ev', difficulty: 2 } };
  const ses = new S.Session({ rules: RULES, mode: 'quick', seed: prefix + '-' + g, human: 0, bots });
  const me = B.makeBot({ type: 'ev', difficulty: 2 }, new H.Rng(prefix + '-h-' + g), RULES);
  const rnd = mulberry(g * 7919 + prefix.length);
  let took = 0;
  while (!ses.isDone() && pts.length < NPTS) {
    if (!ses.humanToAct()) { ses.stepBot(); while (ses.unackedHand()) ses.ack(); continue; }
    const req = ses.request(), game = ses.game(), ans = S.botAnswer(me, game, req);
    if (req.type === 'discard' && took < 2 && rnd() < 0.25) {
      const pl = game.players[req.seat], c = pl.counts;
      const ctx = new B.TurnContext(game, req.seat, RULES);
      if (pl.melds.length === 0 && ctx.turns >= 3) {
        const rows = [];
        for (let t = 0; t < 34; t++) if (c[t]) {
          c[t]--;
          const s = sh(c);
          if (s <= 4) rows.push([t, s, useful(c, ctx.unseen), +rollout(c.slice(), ctx.unseen.slice(), ctx.turns, NROLL, 1000 + t).toFixed(3)]);
          c[t]++;
        }
        if (rows.length > 1) {
          pts.push({ id: prefix + '-' + pts.length, seat: req.seat, prevailing: game.prevailing, counts: c.slice(), unseen: ctx.unseen.slice(),
            remaining: game.wall.remaining(), reserve: game.wall.reserve, melds: game.players.map((x) => x.melds.length), flowers: pl.flowers.slice(), rows });
          took++;
          process.stderr.write(pts.length + ' ');
        }
      }
    }
    ses.answerHuman(ans);
    while (ses.unackedHand()) ses.ack();
  }
}
fs.writeFileSync(out, JSON.stringify({ rollouts: NROLL, positions: pts }));
console.log('\nwrote', pts.length, 'positions to', out);
