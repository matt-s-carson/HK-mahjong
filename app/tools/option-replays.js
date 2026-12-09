// Score the multi-target option decision by decision (2026-12-08, chunk 3).
// Rebuilds every position of a stress-coach.js run (same seeds, same bots,
// same answers up to the position), asks the focal EV bot what it would do
// with the option off and on, and looks up both choices in the position's
// replay results (every option was already replayed). Positions where the
// two agree count zero.
//
//   node app/tools/option-replays.js <stress dir>
'use strict';
const fs = require('fs');
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));

const dir = process.argv[2];
const pos = [];
for (const f of fs.readdirSync(dir).filter((x) => /^w\d+\.jsonl$/.test(x)))
  for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) if (l) pos.push(JSON.parse(l));
const bySeed = {};
pos.forEach((p) => { (bySeed[p.seed] = bySeed[p.seed] || []).push(p); });

function makeBots(tag) {
  return [0, 1, 2, 3].map((i) => B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng(tag + ':' + i), RULES));
}
function answer(bot, g, req) {
  switch (req.type) {
    case 'discard': return bot.decideDiscard(g, req.seat);
    case 'call': return bot.decideCall(g, req.seat, req.tile, req.options);
    case 'kong': return bot.decideKong(g, req.seat, req.options);
    case 'win': return bot.decideWin(g, req.seat, req.score);
  }
}
const STATE_KEYS = ['target', 'targetFamily', 'targetAtDeal', 'lastEstimate', '_plan', 'switches', 'upgrades', 'downgrades', 'claimsMade'];
function choose(bot, g, req, multi) {
  const saved = {};
  STATE_KEYS.forEach((k) => { saved[k] = bot[k]; });
  bot.multiTarget = multi;
  // a probe rng, so the game's own rng (ties, missed claims) is untouched
  const rng = bot.rng;
  bot.rng = new H.Rng('probe:' + req.seat);
  const a = answer(bot, g, req);
  bot.rng = rng;
  bot.multiTarget = false;
  STATE_KEYS.forEach((k) => { bot[k] = saved[k]; });
  return a;
}
const key = (a) => JSON.stringify(a === undefined ? null : a);
const rows = [];
for (const seed of Object.keys(bySeed).map(Number)) {
  const want = {};
  bySeed[seed].forEach((p) => { want[p.k] = p; });
  const tiles = H.buildWall('stress:' + seed), bots = makeBots('stress:' + seed);
  const g = new H.Game(tiles, bots, RULES, { prevailingWind: seed % 4 });
  const gen = g.steps();
  let it = gen.next(), k = 0;
  while (!it.done) {
    const req = it.value, p = want[k];
    if (p) {
      if (p.type !== req.type || p.seat !== req.seat) throw new Error('diverged at ' + seed + ':' + k);
      const off = choose(bots[req.seat], g, req, false), on = choose(bots[req.seat], g, req, true);
      const o1 = p.options.find((o) => key(o.opt) === key(off)), o2 = p.options.find((o) => key(o.opt) === key(on));
      if (!o1 || !o2) console.error('option not replayed at ' + seed + ':' + k + ' ' + key(off) + ' / ' + key(on));
      else {
        const m = (o) => o.net / o.n, v = (o) => Math.max(0, o.net2 / o.n - m(o) * m(o)) / o.n;
        rows.push({ id: seed + ':' + k, type: p.type, tags: p.tags, off: key(off), on: key(on), same: key(off) === key(on),
          d: key(off) === key(on) ? 0 : m(o2) - m(o1), v: key(off) === key(on) ? 0 : v(o1) + v(o2),
          wOff: o1.wins / o1.n, wOn: o2.wins / o2.n });
      }
    }
    const a = answer(bots[req.seat], g, req);
    k++;
    it = gen.next(a);
  }
}
function sum(name, rs) {
  const ch = rs.filter((r) => !r.same);
  const d = rs.reduce((a, r) => a + r.d, 0) / rs.length, se = Math.sqrt(rs.reduce((a, r) => a + r.v, 0)) / rs.length;
  const dw = ch.length ? ch.reduce((a, r) => a + r.wOn - r.wOff, 0) / ch.length : 0;
  console.log(`${name}: ${rs.length} decisions, option changed ${ch.length}; points per decision on minus off ${d.toFixed(2)} ± ${(1.96 * se).toFixed(2)}` +
    (ch.length ? `; where changed: ${(ch.reduce((a, r) => a + r.d, 0) / ch.length).toFixed(1)} points, win rate ${(100 * dw).toFixed(1)} pp` : ''));
}
sum('all', rows);
sum('discards', rows.filter((r) => r.type === 'discard'));
sum('claims', rows.filter((r) => r.type === 'call'));
for (const r of rows.filter((x) => !x.same).sort((a, b) => a.d - b.d))
  console.log(`  ${r.id} ${r.type} off ${r.off} -> on ${r.on}: ${r.d >= 0 ? '+' : ''}${r.d.toFixed(1)} ± ${(1.96 * Math.sqrt(r.v)).toFixed(1)} pts, win ${(100 * r.wOff).toFixed(0)}% -> ${(100 * r.wOn).toFixed(0)}%`);
