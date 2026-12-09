// Session (milestone 3) checks: node app/tests/session-test.js
//   A bot plays the human seat through the session API. At random points the
//   game is saved, restored by replay, and the restored copy must match the
//   live one exactly, then play on to the same final scores.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }

function state(s) {
  const g = s.game();
  return JSON.stringify({
    hand: s.match.handNo, scores: s.match.scores, dealer: s.match.dealer, prev: s.match.prevailing,
    req: s.request() && { type: s.request().type, player: s.request().player, options: s.request().options || null },
    wall: [g.wall.head, g.wall.tail],
    players: g.players.map((p) => [p.counts.join(''), p.melds, p.flowers, p.discards, p.player]),
    answers: s.answers.length, lastDraw: s.lastDraw
  });
}

function humanAnswer(bot, s) {
  const req = s.request();
  return S.botAnswer(bot, s.game(), req);
}

function playOn(s, bot, stopAfterHumanAnswers) {
  let n = 0;
  while (!s.isDone()) {
    if (s.humanToAct()) {
      if (stopAfterHumanAnswers !== undefined && n >= stopAfterHumanAnswers) return false;
      s.answerHuman(humanAnswer(bot, s));
      n++;
    } else s.stepBot();
    while (s.unackedHand()) s.ack();
  }
  return true;
}

const configs = [
  { mode: 'quick', human: 0, types: ['ev', 'standard', 'gambler'] },
  { mode: 'quick', human: 2, types: ['standard', 'standard', 'ev'] },
  { mode: 'wind_round', human: 1, types: ['ev', 'ev', 'ev'] },
  { mode: 'wind_round', human: 3, types: ['gambler', 'standard', 'ev'] },
  { mode: 'full', human: 0, types: ['ev', 'ev', 'ev'] }
];
const t0 = Date.now();
configs.forEach((cfg, ci) => {
  for (let rep = 0; rep < (cfg.mode === 'full' ? 1 : 3); rep++) {
    const bots = {};
    let j = 0;
    for (let p = 0; p < 4; p++) if (p !== cfg.human) bots[p] = { type: cfg.types[j++], difficulty: (ci + rep + j) % 4 };
    const seed = `session-test-${ci}-${rep}`;
    const mk = () => new S.Session({ rules: RULES, mode: cfg.mode, seed, human: cfg.human, bots, checkInvariants: true });
    const live = mk();
    // the "human" is an EV bot with its own RNG, recreated for each copy so both copies see the same choices
    const hb = () => H.createBot({ type: 'ev', difficulty: 2 }, new H.Rng(seed + ':human'), RULES);
    const humanLive = hb();
    // stop at a few points, save, restore, compare
    const stops = [3, 17, 40];
    let ended = false, totalHumanAnswers = 0;
    for (const k of stops) {
      ended = playOn(live, humanLive, k);
      totalHumanAnswers += k;
      const save = JSON.parse(JSON.stringify(live.toSave()));
      const back = S.restore(save, RULES);
      check(state(back) === state(live), `${cfg.mode} ${seed}: restored state differs after ${live.answers.length} answers`);
      check(back.acked === live.acked, `${seed}: acked differs`);
      if (ended) break;
    }
    // play the live game to the end, then replay its full answer list on a fresh copy
    playOn(live, humanLive);
    const sum = live.summary;
    check(sum && sum.finished, `${seed}: match did not finish`);
    check(sum.scores.reduce((a, b) => a + b, 0) === 0, `${seed}: not zero-sum`);
    const back = S.restore(JSON.parse(JSON.stringify(live.toSave())), RULES);
    check(back.isDone() && back.summary.scores.join() === sum.scores.join(), `${seed}: replay of the whole game gives other scores`);
    check(Object.keys(live.handEnd).length === live.match.hands.length, `${seed}: missing end-of-hand snapshots`);
    const last = live.handEnd[live.match.hands.length - 1];
    const rec = live.match.hands[live.match.hands.length - 1];
    check(last.outcome === rec.outcome && last.winner === rec.winner && last.fan === rec.fan, `${seed}: snapshot does not match the hand record`);
    console.log(`  ${cfg.mode.padEnd(10)} human P${cfg.human} ${seed}: ${sum.hands} hand(s), scores ${sum.scores.join(' ')}, ${live.answers.length} human answers`);
  }
});

// a save from other rules is refused
try {
  const s = new S.Session({ rules: RULES, mode: 'quick', seed: 'x', human: 0, bots: { 1: { type: 'ev', difficulty: 2 }, 2: { type: 'ev', difficulty: 2 }, 3: { type: 'ev', difficulty: 2 } } });
  const save = s.toSave();
  save.rulesSource = { sha256_12: 'different' };
  S.restore(save, RULES);
  check(false, 'save from other rules accepted');
} catch (e) { check(/rules have changed/.test(e.message), 'wrong error for other rules: ' + e.message); }

console.log(`\n${fail ? 'FAIL' : 'PASS'}  ${pass}/${pass + fail} session checks (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fail ? 1 : 0);
