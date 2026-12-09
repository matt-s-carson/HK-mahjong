// Coach stress test, part 1 (one worker): sample positions from simulated
// games and replay every option to see what actually happens.
//
//   node app/tools/stress-coach.js <seedStart> <games> <replays> <out.jsonl>
//
// Four noise-free EV bots play each game (the policy the coach describes).
// At some of the focal seat's discards and at all of its claim decisions the
// position is recorded with the coach's numbers for every option. Each option
// is then replayed `replays` times: the same game up to that point, the
// forced option, then the bots play on with the undrawn part of the wall
// reshuffled. Opponents' concealed tiles stay as dealt. A replay counts a win
// for the focal seat and its points for the hand.
// Part 2, app/tools/stress-report.js, pools the workers' files into a report.
'use strict';
const fs = require('fs');
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const C = require(path.join(__dirname, '..', 'ui', 'coach.js'));

const [seedStart, games, replays, outPath] = [+process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
const DISCARD_RATE = 0.15, CLAIM_RATE = 0.5, MAX_PER_GAME = 4;
const STATE_KEYS = ['target', 'targetFamily', 'targetAtDeal', 'lastEstimate', '_plan'];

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
  throw new Error('unknown request ' + req.type);
}
function tagsOf(g, seat, turns) {
  const unseen = g.unseen(seat), c = g.players[seat].counts, tags = [];
  tags.push(turns >= 13 ? 'early' : turns >= 5 ? 'mid' : 'late');
  for (let k = 0; k < 34; k++) if (c[k] && unseen[k] === 0 && c[k] < 3) { tags.push('dead_tile'); break; }
  for (let k = 0; k < 34; k++) if (c[k] && unseen[k] === 1 && c[k] < 3) { tags.push('near_dead_tile'); break; }
  if (g.players[seat].melds.length) tags.push('open');
  return tags;
}
// coach numbers for a claim: pass vs each option (as the EV bot judges them)
function claimRows(g, seat, tile, options) {
  const bot = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('coach'), RULES);
  const pl = g.players[seat], c = pl.counts, melds = pl.melds;
  const ctx = new B.TurnContext(g, seat, RULES), plans = bot._plans(g, seat, c, melds);
  const cur = bot._evaluate(c, melds, plans, ctx);
  const rows = [{ opt: null, score: cur[0], p: cur[1], dist: cur[2], plan: cur[4] && cur[4].name }];
  const mplans = plans.filter((p) => !p.concealed), cc = ctx.afterClaim();
  for (const opt of options) {
    let take, newm;
    if (opt === 'kong') { take = [tile, tile, tile]; newm = melds.concat([['kong', tile, false]]); }
    else if (opt === 'pung') { take = [tile, tile]; newm = melds.concat([['pung', tile, false]]); }
    else { take = [opt[1], opt[1] + 1, opt[1] + 2].filter((x) => x !== tile); newm = melds.concat([['chow', opt[1], false]]); }
    take.forEach((t) => c[t]--);
    const r = mplans.length ? (opt === 'kong' ? bot._evaluate(c, newm, mplans, ctx) : bot._bestAfterDiscard(c, newm, mplans, cc)) : null;
    take.forEach((t) => c[t]++);
    if (r) rows.push({ opt, score: r[0], p: r[1], dist: r[2], plan: r[4] && r[4].name });
  }
  return rows;
}

// play one game, sampling positions; returns [{k, req, answers, wall, states, ...}]
function sampleGame(seed) {
  const tiles = H.buildWall('stress:' + seed), bots = makeBots('stress:' + seed);
  const g = new H.Game(tiles, bots, RULES, { prevailingWind: seed % 4 });
  const focal = seed % 4, pick = new H.Rng('pick:' + seed), out = [], answers = [];
  const gen = g.steps();
  let it = gen.next();
  while (!it.done) {
    const req = it.value;
    if (req.seat === focal && out.length < MAX_PER_GAME &&
        ((req.type === 'discard' && pick.random() < DISCARD_RATE) || (req.type === 'call' && pick.random() < CLAIM_RATE))) {
      const turns = Math.max(0, Math.floor((g.wall.remaining() - g.wall.reserve) / 4));
      const pos = { seed, k: answers.length, type: req.type, seat: focal, turns, tags: tagsOf(g, focal, turns),
        head: g.wall.head, tail: g.wall.tail, states: bots.map((b) => { const s = {}; STATE_KEYS.forEach((k) => { s[k] = b[k]; }); return s; }) };
      if (req.type === 'discard') {
        const rows = C.analyse(g, focal, RULES);
        pos.options = rows.map((r) => ({ opt: r.tile, p: r.p, ev: r.ev, v: r.v, pOpp: r.pOpp, dist: r.dist, plan: r.plan, best: r.best }));
        if (rows.some((r) => r.dist === 0)) pos.tags.push('ready_option');
      } else {
        pos.tile = req.tile; pos.callOptions = req.options;
        pos.options = claimRows(g, focal, req.tile, req.options);
        pos.tags = ['claim'].concat(pos.tags);
      }
      out.push(pos);
    }
    const a = answer(bots[req.seat], g, req);
    answers.push([req.type, req.seat, a]);
    it = gen.next(a);
  }
  out.forEach((p) => { p.answers = answers.slice(0, p.k); });
  return { tiles, positions: out };
}

function replay(tiles, pos, opt, r) {
  const rng = new H.Rng('replay:' + pos.seed + ':' + pos.k + ':' + JSON.stringify(opt) + ':' + r);
  const wall = tiles.slice(), rest = wall.slice(pos.head, pos.tail);
  rng.shuffle(rest);
  for (let i = 0; i < rest.length; i++) wall[pos.head + i] = rest[i];
  const bots = makeBots('rb:' + pos.seed + ':' + pos.k + ':' + r);
  const g = new H.Game(wall, bots, RULES, { prevailingWind: pos.seed % 4 });
  const gen = g.steps();
  let it = gen.next(), i = 0;
  while (!it.done) {
    const req = it.value;
    let a;
    if (i < pos.k) {
      const rec = pos.answers[i];
      if (rec[0] !== req.type || rec[1] !== req.seat) throw new Error('replay diverged at request ' + i + ' of position ' + pos.seed + ':' + pos.k);
      a = rec[2];
    } else if (i === pos.k) {
      bots.forEach((b, s) => { STATE_KEYS.forEach((k) => { b[k] = pos.states[s][k]; }); });
      a = opt;
    } else a = answer(bots[req.seat], g, req);
    i++;
    it = gen.next(a);
  }
  const res = it.value, net = H.settleResult(res, RULES);
  return { won: res.outcome === 'win' && res.winner === pos.seat, net: net[pos.seat], lost: res.outcome === 'win' && res.winner !== pos.seat };
}

const outFh = fs.openSync(outPath, 'w');
const t0 = Date.now();
let nPos = 0;
for (let gi = 0; gi < games; gi++) {
  const seed = seedStart + gi;
  const { tiles, positions } = sampleGame(seed);
  for (const pos of positions) {
    for (const o of pos.options) {
      let wins = 0, net = 0, net2 = 0, lost = 0, winPts = 0, lossPts = 0;
      for (let r = 0; r < replays; r++) {
        const x = replay(tiles, pos, o.opt, r);
        wins += x.won ? 1 : 0; lost += x.lost ? 1 : 0; net += x.net; net2 += x.net * x.net;
        if (x.won) winPts += x.net; else if (x.lost) lossPts -= x.net;
      }
      Object.assign(o, { n: replays, wins, lost, net, net2, winPts, lossPts });
    }
    delete pos.answers; delete pos.states;
    fs.writeSync(outFh, JSON.stringify(pos) + '\n');
    nPos++;
  }
  if (gi % 5 === 4) console.error(`games ${gi + 1}/${games}, positions ${nPos}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
fs.closeSync(outFh);
console.error(`done: ${nPos} positions in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
