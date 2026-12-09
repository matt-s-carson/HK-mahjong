// Multiplayer player-side checks (2026-12-09): node app/tests/client-test.js
//   Four RemoteSessions play a match through the referee. Each is played by a
//   bot that sees ONLY the RemoteSession's table (what the referee sent that
//   player), so this checks the views carry everything a player needs, and
//   nothing they should not have. Bots only use what a player can see, so
//   the match must end exactly as four bots playing on the real game. Also:
//   each player's table matches the real game from their seat (own tiles,
//   tiles in view, wall), and the coach gives the same advice from the view
//   as from the real game.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));
const C = require(path.join(__dirname, '..', 'ui', 'coach.js'));
const { Referee } = require(path.join(__dirname, '..', 'net', 'referee.js'));
const { RemoteSession, loopback } = require(path.join(__dirname, '..', 'net', 'client.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }
const SPEC = { type: 'ev', difficulty: 0 };

function botAnswer(bot, ses, req) {
  const g = ses.game();
  if (req.type === 'discard') return bot.decideDiscard(g, req.seat);
  if (req.type === 'kong') return bot.decideKong(g, req.seat, req.options);
  if (req.type === 'win') return true;
  if (req.win !== undefined && req.win !== null) return true;
  const calls = req.options.filter((o) => typeof o === 'string'), chows = req.options.filter((o) => Array.isArray(o));
  if (calls.length) { const a = bot.decideCall(g, req.seat, req.tile, calls); if (a) return a; }
  if (chows.length) { const a = bot.decideCall(g, req.seat, req.tile, chows); if (a) return a; }
  return null;
}

async function play(seed, mode, opts) {
  opts = opts || {};
  const seats = [0, 1, 2, 3].map((i) => ({ kind: 'human', name: 'P' + i, sub: SPEC }));
  const sessions = [], deliver = [];
  const ref = new Referee({ rules: RULES, mode, seed, seats, claimMs: 60000, botDelayMs: 0, send: (p, m) => deliver[p](m) });
  let viewChecks = 0, viewBad = [], coachChecks = 0, coachBad = [];
  for (let p = 0; p < 4; p++) {
    const bot = H.createBot(SPEC, new H.Rng(seed + ':bot:' + p), RULES);
    let lastId = 0;
    const ses = new RemoteSession({ rules: RULES, send: null, onUpdate: (s, msg) => {
      if (msg.t !== 'state') return;
      while (s.unackedHand()) s.ack();
      const req = s.request();
      // compare this player's table with the real game
      const g = ref.match.game, t = s.game();
      if (g && t && msg.view.seq === ref.seq) {
        viewChecks++;
        const mine = g.players.find((x) => x.player === p), seat = mine.seat;
        const tv = t.players[seat];
        if (tv.counts.join() !== mine.counts.join()) viewBad.push('own tiles');
        if (t.unseen(seat).join() !== g.unseen(seat).join()) viewBad.push('unseen');
        if (t.wall.remaining() !== g.wall.remaining()) viewBad.push('wall');
        if (t.players.some((x, i) => x.nTiles() !== g.players[i].nTiles())) viewBad.push('tile counts');
        if (opts.coach && req && req.type === 'discard' && coachChecks < 12 && p === coachChecks % 4) {
          coachChecks++;
          const a = JSON.stringify(C.analyse(g, seat, RULES)), b = JSON.stringify(C.analyse(t, seat, RULES));
          if (a !== b) coachBad.push(seed + ' hand ' + ref.match.handNo);
        }
      }
      if (req && req.id !== lastId) {
        lastId = req.id;
        s.answer(req, botAnswer(bot, s, req));
      }
    } });
    deliver[p] = loopback(ref, p, ses);
    sessions.push(ses);
  }
  for (let p = 0; p < 4; p++) ref.connect(p);
  const sum = await ref.run();
  await new Promise((r) => setTimeout(r, 20));
  return { sum, sessions, viewChecks, viewBad, coachChecks, coachBad };
}

async function main() {
  for (const seed of ['cl-1', 'cl-2', 'cl-3']) {
    const r = await play(seed, 'wind_round', { coach: seed === 'cl-1' });
    const want = new H.Match({ rules: RULES, mode: 'wind_round', seed, players: [SPEC, SPEC, SPEC, SPEC] }).play();
    check(JSON.stringify(r.sum.scores) === JSON.stringify(want.scores), `${seed}: bots seeing only their own views end like bots on the real game (${r.sum.scores} vs ${want.scores})`);
    check(r.viewChecks > 100 && !r.viewBad.length, `${seed}: tables match the real game from each seat (${r.viewChecks} checks, bad: ${[...new Set(r.viewBad)]})`);
    check(r.sessions.every((s) => s.isDone() && s.match.hands.length === r.sum.hands && s.errors.length === 0),
      `${seed}: every player saw the end, all ${r.sum.hands} hands, no refused answers (${r.sessions.map((s) => s.errors.join(';'))})`);
    check(r.sessions.every((s) => JSON.stringify(s.match.scores) === JSON.stringify(r.sum.scores)), `${seed}: every player has the final scores`);
    const h0 = r.sessions[0].match.hands[0], snap = r.sessions[0].handEnd[0];
    check(h0 && snap && snap.seats.length === 4 && h0.result && 'winTile' in h0.result, `${seed}: end-of-hand record and snapshot arrive`);
    if (seed === 'cl-1') check(r.coachChecks >= 8 && !r.coachBad.length, `coach advice from the view equals advice from the real game (${r.coachChecks} positions, bad: ${r.coachBad})`);
  }
  console.log(`${fail ? 'FAIL' : 'PASS'}  ${pass}/${pass + fail}  multiplayer player side`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.log('CRASH', e && e.stack || e); process.exit(1); });
