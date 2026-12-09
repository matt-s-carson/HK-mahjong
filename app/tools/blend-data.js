// Self-play records for the multi-target win chance (2026-12-08).
// Four noise-free EV bots play full 16-hand games. After every discard the
// logging bot writes every target in its window for the hand it kept:
// calibrated win chance p, win part p x V, score u (EV + L), distance and
// family, sorted by u. The hand's outcome is joined on afterwards: did this
// player win (with any hand), and its net points.
//
//   node app/tools/blend-data.js <games> <seedPrefix> <out.jsonl>
'use strict';
const fs = require('fs');
const H = require('../engine/hkmj-engine.js');
const B = require('../engine/hkmj-bots.js');
const RULES = require('../fixtures/rules.js');

const [games, prefix, out] = process.argv.slice(2);
const N = +games;
const INF = 1e9;

// hand number of the hand being played (set when each hand starts)
let CUR_HAND = -1;
const newHand = H.Match.prototype._newHand;
H.Match.prototype._newHand = function () { CUR_HAND = this.handNo; return newHand.call(this); };

function makeLogger(spec, rng, rules) {
  const bot = B.makeBot({ type: 'ev', difficulty: 0 }, rng, rules);
  bot.log = [];
  const orig = bot.decideDiscard.bind(bot);
  bot.decideDiscard = function (state, seat) {
    const d = orig(state, seat);
    const pl = state.players[seat], c = pl.counts.slice(), melds = pl.melds;
    const ctx = this._ctx(state, seat), plans = this._plans(state, seat, c, melds);
    const lo = this._floor(c, melds, plans);
    c[d]--;
    const xs = [];
    for (const p of plans) {
      const dist = p.shanten(c, melds);
      if (dist >= INF || dist > lo + this.prune) continue;
      const u = this._utility(p, c, melds, ctx, dist);
      xs.push([+u[0].toFixed(3), +u[1].toFixed(5), +u[2].toFixed(3), dist, p.family, p.name]);
    }
    xs.sort((a, b) => b[0] - a[0]);
    this.log.push({ h: CUR_HAND, t: ctx.turns, tgt: this.target, x: xs.slice(0, 10) });
    return d;
  };
  return bot;
}
H.registerBot('ev_log', makeLogger);

const fh = fs.openSync(out, 'w'), t0 = Date.now();
let nrec = 0;
for (let g = 0; g < N; g++) {
  const m = new H.Match({ rules: RULES, mode: 'full', seed: prefix + '-' + g,
    players: [0, 1, 2, 3].map(() => ({ type: 'ev_log', difficulty: 0 })) });
  m.play();
  m.bots.forEach((b, i) => {
    for (const r of b.log) {
      const hd = m.hands[r.h];
      if (!hd) continue;
      r.won = hd.outcome === 'win' && hd.winner === i ? 1 : 0;
      r.net = hd.net[i];
      r.g = g;
      fs.writeSync(fh, JSON.stringify(r) + '\n');
      nrec++;
    }
  });
  if ((g + 1) % 10 === 0) process.stderr.write(`  ${g + 1}/${N} games, ${nrec} records, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
}
fs.closeSync(fh);
process.stderr.write(`done: ${nrec} records\n`);
