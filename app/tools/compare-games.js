// Full 16-hand games: one test bot against three field bots, on the same
// seeds for every test bot, so the arms differ only in the test seat.
// Reports the test seat's game score: mean, spread, paired difference.
//
//   node app/tools/compare-games.js <games> <seedPrefix> <field> <testA> <testB> [extraBots.js] [out.json]
//   e.g. node app/tools/compare-games.js 400 cmp ev_old ev_old ev old_bots/hkmj-bots.js
//
// Bot types are any registered type ('ev', 'standard', ...; an extra file can
// register more, such as a saved earlier version as 'ev_old'). Difficulty 0.
'use strict';
const path = require('path');
const fs = require('fs');
const H = require('../engine/hkmj-engine.js');
require('../engine/hkmj-bots.js');
const RULES = require('../fixtures/rules.js');

const [games, prefix, field, testA, testB, extra, out] = process.argv.slice(2);
if (extra) require(path.resolve(extra));
const N = +games;

function play(seed, testType, testIdx) {
  const players = [0, 1, 2, 3].map((i) => ({ type: i === testIdx ? testType : field, difficulty: 0 }));
  const m = new H.Match({ rules: RULES, mode: 'full', seed, players });
  m.play();
  const s = m.scores.slice(), mine = s[testIdx];
  const place = 1 + s.filter((x, i) => i !== testIdx && x > mine).length;
  return { score: mine, place, hands: m.hands.length,
    wins: m.hands.filter((h) => h.outcome === 'win' && h.winner === testIdx).length };
}

const res = { A: [], B: [] }, t0 = Date.now();
for (let g = 0; g < N; g++) {
  const seed = prefix + '-' + g, idx = g % 4;
  res.A.push(play(seed, testA, idx));
  res.B.push(play(seed, testB, idx));
  if ((g + 1) % 25 === 0) process.stderr.write(`  ${g + 1}/${N} games, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
}

function stats(xs) {
  const n = xs.length, m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - 1));
  const s = xs.slice().sort((a, b) => a - b), q = (p) => s[Math.min(n - 1, Math.floor(p * n))];
  return { n, mean: m, sd, se: sd / Math.sqrt(n), p10: q(0.1), median: q(0.5), p90: q(0.9) };
}
const out1 = {};
for (const [k, type] of [['A', testA], ['B', testB]]) {
  const sc = stats(res[k].map((r) => r.score));
  const places = [1, 2, 3, 4].map((p) => res[k].filter((r) => r.place === p).length / N);
  const wins = res[k].reduce((a, r) => a + r.wins, 0) / N;
  out1[k] = { type, score: sc, places, winsPerGame: wins };
  console.log(`${type.padEnd(10)} game score mean ${sc.mean.toFixed(1)} ± ${(1.96 * sc.se).toFixed(1)}, sd ${sc.sd.toFixed(1)}, ` +
    `10th/50th/90th pct ${sc.p10}/${sc.median}/${sc.p90}; places 1-4 ${places.map((x) => (100 * x).toFixed(0) + '%').join('/')}; hands won per game ${wins.toFixed(2)}`);
}
const diff = stats(res.B.map((r, i) => r.score - res.A[i].score));
out1.diff = diff;
console.log(`${testB} minus ${testA}, paired by seed: ${diff.mean.toFixed(1)} ± ${(1.96 * diff.se).toFixed(1)} points per game (95%)`);
if (out) fs.writeFileSync(out, JSON.stringify({ games: N, prefix, field, res, summary: out1 }));
