// Milestone 4 checks (coach and lifetime stats): node app/tests/m4-test.js
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));
const C = require(path.join(__dirname, '..', 'ui', 'coach.js'));
const ST = require(path.join(__dirname, '..', 'ui', 'stats.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }
const t0 = Date.now();

// ---------------------------------------------------------------- coach
// The human seat is played by a noise-free EV bot; at every discard the coach
// must rank the same best EV as a fresh EV bot's own evaluation, cover every
// distinct tile, and leave the game untouched.
let prompts = 0, agree = 0, coachMs = 0, maxMs = 0;
for (let g = 0; g < 4; g++) {
  const human = g % 4, bots = {};
  for (let p = 0; p < 4; p++) if (p !== human) bots[p] = { type: ['ev', 'standard', 'gambler'][p % 3], difficulty: 2 };
  const ses = new S.Session({ rules: RULES, mode: 'quick', seed: 'm4-coach-' + g, human, bots, checkInvariants: true });
  const me = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('m4-human-' + g), RULES);
  while (!ses.isDone()) {
    if (!ses.humanToAct()) { ses.stepBot(); while (ses.unackedHand()) ses.ack(); continue; }
    const req = ses.request(), game = ses.game();
    if (req.type === 'discard') {
      const pl = game.players[req.seat], before = pl.counts.join(',') + JSON.stringify(pl.melds);
      const t = Date.now();
      const rows = C.analyse(game, req.seat, RULES);
      const ms = Date.now() - t;
      coachMs += ms; maxMs = Math.max(maxMs, ms); prompts++;
      check(pl.counts.join(',') + JSON.stringify(pl.melds) === before, 'coach changed the hand');
      const kinds = pl.counts.map((n, k) => (n ? k : -1)).filter((k) => k >= 0);
      check(rows.length === kinds.length && kinds.every((k) => rows.some((r) => r.tile === k)), 'coach rows do not cover the hand');
      check(rows.every((r) => r.p >= 0 && r.p <= 1 && (r.pOpp === null || (r.pOpp >= 0 && r.pOpp <= 1))), 'probability out of range');
      check(rows.every((r, i) => i === 0 || rows[i - 1].ev >= r.ev), 'rows not sorted by EV');
      check(rows.every((r) => !r.plan || (typeof r.target === 'string' && !/_/.test(r.target))), 'unnamed target ' + rows.map((r) => r.plan).join());
      // a fresh EV bot (no current target, so no hysteresis) agrees on the best EV
      const fresh = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('x'), RULES);
      const best = Math.max(...fresh.discardRows(game, req.seat).map((r) => r[1][0] - fresh.L));
      if (Math.abs(best - rows[0].ev) < 1e-9) agree++;
      else check(false, `best EV differs: coach ${rows[0].ev} vs bot ${best}`);
    }
    ses.answerHuman(S.botAnswer(me, game, req));
    while (ses.unackedHand()) ses.ack();
  }
}
check(prompts > 20, 'too few discard prompts tested: ' + prompts);
console.log(`  coach: ${prompts} discards checked, best EV agrees on ${agree}; ${(coachMs / prompts).toFixed(0)} ms average, ${maxMs} ms worst`);

// plan names: every plan the menu can produce gets a readable name
const names = new Set();
for (let s = 0; s < 4; s++) {
  const c = new Array(34).fill(0);
  [27, 28, 29, 30, 31, 32, 33].forEach((h) => { c[h] = 2; });
  B.fullMenu(c, [], 27 + s, 27, true).forEach((p) => names.add(p.name));
}
names.forEach((n) => check(!/_/.test(C.planName(n)), 'plan name not translated: ' + n + ' -> ' + C.planName(n)));
check(C.planName('half_flush_1') === 'Half flush (Dots)', 'half flush name');
check(C.planName('void_conc_val_2_31') === 'Concealed, missing suit (no Bamboo), Red dragon pung', 'void concealed value name: ' + C.planName('void_conc_val_2_31'));
check(C.planName('val2_27_31') === 'East wind and Red dragon pungs', 'two pungs name: ' + C.planName('val2_27_31'));

// claim advice is a legal option or a pass
// (covered implicitly in the page; here just make sure it runs)
{
  const ses = new S.Session({ rules: RULES, mode: 'quick', seed: 'm4-call', human: 0, bots: { 1: { type: 'ev', difficulty: 0 }, 2: { type: 'ev', difficulty: 0 }, 3: { type: 'ev', difficulty: 0 } } });
  const me = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('m4-call-h'), RULES);
  let calls = 0;
  while (!ses.isDone() && calls < 5) {
    if (!ses.humanToAct()) { ses.stepBot(); while (ses.unackedHand()) ses.ack(); continue; }
    const req = ses.request();
    if (req.type === 'call') {
      const a = C.adviseCall(ses.game(), req.seat, req.tile, req.options, RULES);
      check(a === null || req.options.some((o) => JSON.stringify(o) === JSON.stringify(a)), 'advice is not an option');
      calls++;
    }
    ses.answerHuman(S.botAnswer(me, ses.game(), req));
    while (ses.unackedHand()) ses.ack();
  }
}

// ---------------------------------------------------------------- danger rating
{
  const full = () => new Array(34).fill(4);
  const quiet = () => ({ melds: [], discards: [0, 9, 18, 27, 28, 30, 1, 10] });   // 8 discards, closed hand
  // the case that prompted it: Across has a pung of 5 Dots and you hold the last 5 Dots
  const u = full();
  u[13] = 0;                     // 5 Dots: three in Across's pung, the fourth in your hand
  u[11] = 3;                     // 3 Dots: you hold one
  const across = { melds: [['pung', 13, false]], discards: [0, 8, 27, 31, 18, 26, 33] };
  const opps = [quiet(), across, quiet()];
  const d5 = C.dealInRisk(13, u, opps).risk, d3 = C.dealInRisk(11, u, opps).risk;
  check(d5 < d3, `last 5 Dots (${d5}) should be safer than 3 Dots (${d3})`);
  check(d5 > 0, 'the last 5 Dots can still complete a chow, so its risk is not zero');
  // a pair or pung wait needs live copies: the last copy of an honour is completely safe
  const u2 = full(); u2[31] = 0;
  check(C.dealInRisk(31, u2, opps).risk === 0, 'last copy of an honour should be safe');
  check(C.dealInRisk(31, full(), opps).risk > 0, 'a live honour carries some risk');
  // tiles an opponent has discarded are safer against that opponent
  const lone = [{ melds: [['chow', 2, false]], discards: [5] }];
  check(C.dealInRisk(5, full(), lone).risk < C.dealInRisk(6, full(), lone).risk, 'their own discard should be safer');
  // more exposed sets and a later wall mean more danger
  const early = [{ melds: [], discards: [] }], late = [{ melds: [['pung', 20, false], ['chow', 3, false], ['pung', 27, false]], discards: new Array(12).fill(30) }];
  check(C.dealInRisk(13, full(), late).risk > 3 * C.dealInRisk(13, full(), early).risk, 'a late, open opponent should be more dangerous');
  // middle tiles are more dangerous than terminals, terminals more than honours
  check(C.dealInRisk(13, full(), opps).risk > C.dealInRisk(9, full(), opps).risk, 'middle vs terminal');
  check(C.dealInRisk(9, full(), opps).risk > C.dealInRisk(31, full(), opps).risk, 'terminal vs honour');
  // an open dots flush: dots are dangerous, bamboo nearly safe
  const flush = [{ melds: [['chow', 9, false], ['pung', 15, false]], discards: [0, 1, 18, 19, 27] }];
  check(C.dealInRisk(13, full(), flush).risk > 4 * C.dealInRisk(22, full(), flush).risk, 'flush read');
  // two dragon pungs: the third dragon is the most dangerous honour
  const drag = [{ melds: [['pung', 31, false], ['pung', 32, false]], discards: [0, 1, 2] }];
  check(C.dealInRisk(33, full(), drag).risk > 2 * C.dealInRisk(30, full(), drag).risk, 'missing dragon');
  // all pungs: chow waits are unlikely, so a middle suit tile is not much worse than an honour
  const pungs = [{ melds: [['pung', 2, false], ['pung', 20, false]], discards: [3, 4] }];
  const ratio = C.dealInRisk(13, full(), pungs).raw / C.dealInRisk(29, full(), pungs).raw;
  check(ratio < 1.6, 'all-pungs read should damp chow waits: ratio ' + ratio.toFixed(2));
  // in real games every row has a risk in [0, 1)
  const ses = new S.Session({ rules: RULES, mode: 'quick', seed: 'm4-danger', human: 1, bots: { 0: { type: 'ev', difficulty: 2 }, 2: { type: 'ev', difficulty: 2 }, 3: { type: 'ev', difficulty: 2 } } });
  const me = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('m4-danger-h'), RULES);
  let seen = 0;
  while (!ses.isDone()) {
    if (!ses.humanToAct()) { ses.stepBot(); while (ses.unackedHand()) ses.ack(); continue; }
    const req = ses.request();
    if (req.type === 'discard') {
      const rows = C.analyse(ses.game(), req.seat, RULES);
      check(rows.every((r) => r.danger >= 0 && r.danger < 1), 'danger out of range');
      // equal EVs: more backup value first (2026-12-07), then the safer tile
      check(rows.every((r, i) => i === 0 || rows[i - 1].ev > r.ev || (rows[i - 1].ev === r.ev && (rows[i - 1].backup > r.backup || (rows[i - 1].backup === r.backup && rows[i - 1].danger <= r.danger)))), 'equal EVs not ordered by backup, then danger');
      seen++;
    }
    ses.answerHuman(S.botAnswer(me, ses.game(), req));
    while (ses.unackedHand()) ses.ack();
  }
  check(seen > 3, 'danger: too few discards checked');
  console.log(`  danger: last 5 Dots ${(100 * d5).toFixed(1)}% vs 3 Dots ${(100 * d3).toFixed(1)}%; ${seen} live discards checked`);
}

// ---------------------------------------------------------------- stats
{
  const s = ST.empty();
  check(ST.gameStarted(s, 'g1', 'full') && !ST.gameStarted(s, 'g1', 'full'), 'game start counted twice');
  const win = { outcome: 'win', winner: 2, loser: 1, selfDraw: false, fan: 5, items: { half_flush: 3, all_pungs: 3 }, net: [0, -96, 96, 0] };
  const dealIn = { outcome: 'win', winner: 0, loser: 2, selfDraw: false, fan: 3, items: { all_chows: 1, voided_suit: 1, concealed_hand: 1 }, net: [32, 0, -32, 0] };
  const selfDraw = { outcome: 'win', winner: 2, loser: null, selfDraw: true, fan: 4, items: { half_flush: 3, self_draw: 1 }, net: [-32, -32, 96, -32] };
  const wall = { outcome: 'wall', winner: null, loser: null, net: [0, 0, 0, 0] };
  check(ST.handPlayed(s, 'g1', 0, win, 2), 'hand 0 not counted');
  check(!ST.handPlayed(s, 'g1', 0, win, 2), 'hand 0 counted twice (restore)');
  ST.handPlayed(s, 'g1', 1, dealIn, 2);
  ST.handPlayed(s, 'g1', 2, selfDraw, 2);
  ST.handPlayed(s, 'g1', 3, wall, 2);
  check(ST.gameFinished(s, 'g1', 'full', 128, 1) && !ST.gameFinished(s, 'g1', 'full', 128, 1), 'game finish counted twice');
  const sum = ST.summary(s);
  check(sum.hands === 4 && sum.wins === 2 && sum.dealIns === 1 && sum.wallGames === 1, 'counts ' + JSON.stringify(sum));
  check(sum.winRate === 0.5 && sum.selfDrawShare === 0.5 && sum.dealInRate === 0.25, 'rates');
  check(sum.pointsPerGame === 128 && sum.gamesFinished === 1 && sum.places[0] === 1, 'points per game');
  check(sum.topHands[0].label === 'Half flush' && sum.topHands[0].n === 1 && sum.topHands.length === 2, 'top hands ' + JSON.stringify(sum.topHands));
  check(sum.best.fan === 5 && sum.best.label === 'Half flush + All pungs', 'best hand ' + JSON.stringify(sum.best));
  check(ST.handLabel({ dragon_pung: 1, concealed_hand: 1, self_draw: 1 }) === 'Dragon or wind pungs', 'value label');
  check(ST.handLabel({ seven_pairs: 4, half_flush: 3 }) === 'Seven pairs + Half flush', 'seven pairs label');
  // a round trip through JSON keeps everything; an unknown version starts afresh
  const back = ST.normalise(JSON.parse(JSON.stringify(s)));
  check(JSON.stringify(ST.summary(back)) === JSON.stringify(sum), 'JSON round trip');
  check(ST.normalise({ v: 99 }).hands === 0 && ST.normalise(null).hands === 0, 'bad stats not reset');
  // the remembered games list stays bounded
  for (let i = 0; i < 100; i++) ST.gameStarted(s, 'x' + i, 'quick');
  check(Object.keys(s.seen).length <= 30, 'seen list unbounded');
}

console.log(`\n${fail ? 'FAIL' : 'PASS'}  ${pass}/${pass + fail} milestone 4 checks (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fail ? 1 : 0);
