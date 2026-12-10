// Multiplayer referee checks (2026-12-09): node app/tests/referee-test.js
//   Fake players talk to the referee only through messages. Each one answers
//   the way a bot at difficulty 0 would (looking at the real game, which only
//   the test may do), so a match with four of them must end exactly like the
//   same match played by bots alone. Also checks that no player ever receives
//   another player's concealed tiles or drawn tile, that illegal answers are
//   refused, that the claim window times out, and that a dropped player's
//   stand-in bot plays on and they can rejoin.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));
const { Referee } = require(path.join(__dirname, '..', 'net', 'referee.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }

const SPEC = { type: 'ev', difficulty: 0 };

/** A fake player page: answers prompts like a difficulty-0 bot, checks what it is sent. */
function makeClient(p, opts, seed) {
  opts = opts || {};
  const c = { p, ref: null, bot: H.createBot(SPEC, new H.Rng(seed + ':bot:' + p), RULES), msgs: 0, leaks: [], errors: [], hands: 0,
    lastPrompt: 0, silentClaims: !!opts.silentClaims, onState: opts.onState || null };
  c.receive = function (msg) {
    c.msgs++;
    msg = JSON.parse(JSON.stringify(msg));            // as if it went over the wire
    if (msg.t === 'error') { c.errors.push(msg.msg); return; }
    if (msg.t === 'hand') { c.hands++; setImmediate(() => c.ref.receive(p, { t: 'next', hand: msg.rec.hand })); return; }
    if (msg.t !== 'state') return;
    const v = msg.view;
    if (v.table) v.table.forEach((s) => { if (s.player !== p && s.tiles !== null) c.leaks.push('tiles of player ' + s.player); });
    msg.events.forEach((e) => { if (e.type === 'draw' && e.player !== p && e.tile !== null) c.leaks.push('draw of player ' + e.player); });
    if (v.prompt && v.prompt.id !== c.lastPrompt) {
      c.lastPrompt = v.prompt.id;
      if (v.prompt.kind === 'claim' && c.silentClaims) { if (c.onState) c.onState(v); return; }
      const id = v.prompt.id, ans = c.decide(v.prompt);
      setImmediate(() => c.ref.receive(p, { t: 'act', id, value: ans }));
    }
    if (c.onState) c.onState(v);
  };
  c.decide = function (pr) {
    const g = c.ref.match.game, seat = g.players.findIndex((x) => x.player === p);
    if (pr.kind === 'discard') return c.bot.decideDiscard(g, seat);
    if (pr.kind === 'kong') return c.bot.decideKong(g, seat, pr.options);
    if (pr.kind === 'win') return c.bot.decideWin(g, seat, null);
    // the engine asks win, then pung/kong, then chow: answer in that order
    if (pr.win !== null) return 'win';
    const calls = pr.options.filter((o) => typeof o === 'string'), chows = pr.options.filter((o) => Array.isArray(o));
    if (calls.length) { const a = c.bot.decideCall(g, seat, pr.tile, calls); if (a) return a; }
    if (chows.length) { const a = c.bot.decideCall(g, seat, pr.tile, chows); if (a) return a; }
    return null;
  };
  return c;
}

function setup(seatKinds, seed, mode, extra) {
  const clients = [];
  const seats = seatKinds.map((k, i) => k === 'h' ? { kind: 'human', name: 'P' + i, sub: SPEC } : { kind: 'bot', type: 'ev', difficulty: 0 });
  const ref = new Referee(Object.assign({ rules: RULES, mode, seed, seats, claimMs: 60000, botDelayMs: 0, nextMs: 60000,
    send: (p, msg) => { if (clients[p]) clients[p].receive(msg); } }, extra || {}));
  seatKinds.forEach((k, i) => { if (k === 'h') { clients[i] = makeClient(i, extra && extra.clientOpts && extra.clientOpts[i], seed); clients[i].ref = ref; } });
  return { ref, clients };
}

function botsOnly(seed, mode) {
  return new H.Match({ rules: RULES, mode, seed, players: [SPEC, SPEC, SPEC, SPEC] }).play();
}

async function main() {
  // 1. four people answering like bots == four bots
  for (const seed of ['mp-1', 'mp-2', 'mp-3']) {
    const { ref, clients } = setup(['h', 'h', 'h', 'h'], seed, 'wind_round');
    clients.forEach((c, i) => ref.connect(i));
    const sum = await ref.run();
    const want = botsOnly(seed, 'wind_round');
    check(JSON.stringify(sum.scores) === JSON.stringify(want.scores) && sum.hands === want.hands,
      `${seed}: 4 people through the referee end like 4 bots (${sum.scores} / ${sum.hands} hands vs ${want.scores} / ${want.hands})`);
    check(clients.every((c) => c.leaks.length === 0), `${seed}: no hidden tiles sent (${clients.map((c) => c.leaks.length)})`);
    check(clients.every((c) => c.errors.length === 0), `${seed}: no answers refused (${clients.map((c) => c.errors.join('; '))})`);
    check(clients.every((c) => c.hands === sum.hands), `${seed}: every player got every finished hand`);
  }

  // 2. two people and two bots
  {
    const { ref, clients } = setup(['h', 'b', 'h', 'b'], 'mp-mixed', 'wind_round');
    ref.connect(0); ref.connect(2);
    const sum = await ref.run();
    const want = botsOnly('mp-mixed', 'wind_round');
    check(JSON.stringify(sum.scores) === JSON.stringify(want.scores), `mixed seats end like 4 bots (${sum.scores} vs ${want.scores})`);
    check(clients[0].leaks.length + clients[2].leaks.length === 0, 'mixed seats: no hidden tiles sent');
  }

  // 3. illegal answers are refused and the question stays open
  {
    const { ref, clients } = setup(['h', 'b', 'b', 'b'], 'mp-bad', 'quick');
    const c = clients[0];
    let tried = false;
    const real = c.decide;
    c.decide = function (pr) {
      if (!tried && pr.kind === 'discard') {
        tried = true;
        const g = ref.match.game, seat = g.players.findIndex((x) => x.player === 0);
        const missing = g.players[seat].counts.findIndex((n, k) => k < 34 && n === 0);
        setImmediate(() => {
          ref.receive(0, { t: 'act', id: pr.id, value: missing });       // not in hand
          ref.receive(0, { t: 'act', id: pr.id + 99, value: 0 });       // wrong question
          ref.receive(0, { t: 'act', id: pr.id, value: 'pung' });       // nonsense
        });
        // the real answer comes after the refusals
        const id = pr.id, ans = real(pr);
        setTimeout(() => ref.receive(0, { t: 'act', id, value: ans }), 5);
        return undefined;
      }
      return real(pr);
    };
    // decide() returning undefined for the first discard: the test sends by hand
    const recv = c.receive;
    c.receive = function (msg) {
      if (msg.t === 'state' && msg.view.prompt && msg.view.prompt.kind === 'discard' && !tried) {
        c.lastPrompt = msg.view.prompt.id;
        c.decide(msg.view.prompt);
        return;
      }
      recv(msg);
    };
    ref.connect(0);
    const sum = await ref.run();
    check(c.errors.length === 3, `illegal answers refused (${c.errors.length}: ${c.errors.join('; ')})`);
    check(sum.hands === 1, 'the hand still finished after the refused answers');
  }

  // 4. the claim window closes on time when a player does not answer
  {
    const { ref, clients } = setup(['h', 'h', 'b', 'b'], 'mp-silent', 'wind_round', { claimMs: 15, clientOpts: { 0: { silentClaims: true }, 1: { silentClaims: true } } });
    ref.connect(0); ref.connect(1);
    let windows = 0;
    [0, 1].forEach((i) => { let last = 0; clients[i].onState = (v) => { if (v.prompt && v.prompt.kind === 'claim' && v.prompt.id !== last) { last = v.prompt.id; windows++; } }; });
    const t0 = Date.now();
    const sum = await ref.run();
    check(sum.finished && windows > 0, `silent claimer: window timed out ${windows} time(s) and the hand finished (${Date.now() - t0} ms)`);
  }

  // 5. a player drops mid-match, the stand-in bot plays, they rejoin
  for (const seed of ['mp-drop-1', 'mp-drop-2']) {
    const { ref, clients } = setup(['h', 'h', 'h', 'h'], seed, 'wind_round');
    clients.forEach((c, i) => ref.connect(i));
    let stage = 0, seen = 0, awayDiscards = 0;
    clients[0].onState = () => {
      seen++;
      if (stage === 0 && seen === 40) { stage = 1; setImmediate(() => ref.disconnect(2)); }
      if (stage === 1 && awayDiscards >= 3) { stage = 2; setImmediate(() => { clients[2].hands = 0; ref.connect(2); }); }
    };
    // a dropped page stops receiving
    const recv0 = clients[0].receive;
    clients[0].receive = (msg) => { if (stage === 1 && msg.t === 'state') msg.events.forEach((e) => { if (e.type === 'discard' && e.player === 2) awayDiscards++; }); recv0(msg); };
    const recv2 = clients[2].receive;
    clients[2].receive = (msg) => { if (ref.connected[2]) recv2(msg); };
    const sum = await ref.run();
    check(stage === 2, `${seed}: dropped and rejoined (stage ${stage})`);
    check(sum.finished && awayDiscards > 0, `${seed}: the stand-in bot discarded ${awayDiscards} times while the player was away, match finished`);
    check(clients[2].hands === sum.hands, `${seed}: rejoined player got all ${sum.hands} finished hands (${clients[2].hands})`);
    check(clients.every((c) => c.leaks.length === 0), `${seed}: no hidden tiles sent`);
  }

  // 7. turn timer: a player who never moves has the stand-in bot move for them
  {
    const { ref, clients } = setup(['h', 'h', 'b', 'b'], 'mp-timer', 'quick', { turnMs: 15, coach: true });
    const c = clients[1];
    let mine = 0, timed = 0;
    const real = c.receive;
    c.receive = (msg) => {
      // player 1 answers claims but never their own turn
      if (msg.t === 'state' && msg.view.prompt && msg.view.prompt.kind !== 'claim') { if (msg.view.prompt.id !== c.lastPrompt) { c.lastPrompt = msg.view.prompt.id; mine++; } return; }
      if (msg.t === 'state') { if (msg.view.coach !== true) c.errors.push('coach flag missing'); msg.events.forEach((e) => { if (e.type === 'discard' && e.player === 1) timed++; }); }
      real(msg);
    };
    ref.connect(0); ref.connect(1);
    const sum = await ref.run();
    check(sum.finished && mine > 0 && timed >= mine - 1, `turn timer: ${mine} turns left to run out, ${timed} discards made by the stand-in, hand finished`);
    check(c.errors.length === 0 && ref.view(0).turnMs === 15, 'coach and turn timer settings reach the players: ' + c.errors.slice(0, 2));
  }

  // 8. claim questions stay private (user's bug report 2026-12-10): no one
  //    else's "waiting" list shows a player who was only asked about a
  //    discard, and an answer in the window sends nothing to the others;
  //    every discard pauses at least claimMinMs, claim or not.
  {
    const leaks = [], { ref, clients } = setup(['h', 'h', 'h', 'h'], 'mp-private', 'quick', { claimMinMs: 3 });
    const send = ref.send, sentDuring = [];
    ref.send = function (p, msg) {
      if (msg.t === 'state') msg.view.waiting.forEach((q) => { if (q !== p && ref.prompts[q] && ref.prompts[q].kind === 'claim') leaks.push(p + ' sees ' + q); });
      if (ref.window && !ref.window.closed) sentDuring.push(p);
      return send.call(this, p, msg);
    };
    const recv = ref.receive.bind(ref);
    let quiet = 0, answered = 0;
    ref.receive = function (p, msg) {
      const pr = ref.prompts[p], w = ref.window;
      if (msg.t === 'act' && pr && pr.kind === 'claim' && w && w.open > 1) {
        answered++; sentDuring.length = 0; recv(p, msg);
        if (sentDuring.every((q) => q === p)) quiet++;
        return;
      }
      recv(p, msg);
    };
    clients.forEach((c, i) => ref.connect(i));
    const t0 = Date.now(), sum = await ref.run(), ms = Date.now() - t0;
    const discards = ref.match.hands.length ? sum.hands : 0;
    check(leaks.length === 0, 'claim questions are private: ' + leaks.slice(0, 3).join('; '));
    check(answered > 0 && quiet === answered, `an answer in a shared claim window reaches only the one who answered (${quiet}/${answered})`);
    check(sum.hands === 1 && ms >= 3 * 20, `every discard waits the minimum (hand took ${ms} ms)`);
  }

  // 9. pause (user, 2026-12-10): only with a turn timer; the clocks stop, no
  //    moves are taken, and play goes on once 3 people (or everyone here)
  //    press play
  {
    const noTimer = setup(['h', 'h', 'b', 'b'], 'mp-pause0', 'quick', { claimMs: 0 });
    noTimer.clients.forEach((c, i) => c && noTimer.ref.connect(i));
    noTimer.ref.started = true;
    noTimer.ref.receive(0, { t: 'pause' });
    check(!noTimer.ref.paused && noTimer.ref.view(0).canPause === false, 'no pause with no timers on');

    let pausedOnce = false, resumedAt = 0, pausedAt = 0, actsWhilePaused = 0;
    const { ref, clients } = setup(['h', 'h', 'h', 'h'], 'mp-pause', 'quick', { turnMs: 60000 });
    const recv = ref.receive.bind(ref);
    ref.receive = function (p, msg) { if (msg.t === 'act' && ref.paused) actsWhilePaused++; recv(p, msg); };
    let stepsWhilePaused = 0;
    const onEv = ref._onEvent.bind(ref);
    ref._onEvent = function (type, data, game) { if (ref.paused && type !== 'deal') stepsWhilePaused++; return onEv(type, data, game); };
    clients[1].onState = function (v) {
      if (!pausedOnce && v.prompt && v.prompt.kind === 'discard' && v.canPause) {
        pausedOnce = true;
        ref.receive(1, { t: 'pause' });
        pausedAt = Date.now();
        const v1 = ref.view(2), prompt = ref.prompts[1];
        check(v1.paused && v1.paused.by === 1 && v1.paused.need === 3, 'everyone sees who paused and that 3 must press play');
        check(prompt && prompt.timer === null, 'the paused turn clock is stopped');
        setTimeout(() => {
          ref.receive(1, { t: 'play' }); ref.receive(2, { t: 'play' });
          check(!!ref.paused && ref.view(0).paused.ready.length === 2, 'two presses are not enough');
          setTimeout(() => {
            ref.receive(3, { t: 'play' });
            resumedAt = Date.now();
            check(!ref.paused && (ref.prompts[1] ? ref.prompts[1].timer !== null : actsWhilePaused > 0), 'the third press resumes: the held move is played, or the clock restarts');
          }, 30);
        }, 30);
      }
    };
    clients.forEach((c, i) => ref.connect(i));
    const sum = await ref.run();
    check(pausedOnce && resumedAt - pausedAt >= 50 && sum.hands === 1, `paused game resumes and finishes (${resumedAt - pausedAt} ms paused)`);
    check(actsWhilePaused > 0 && stepsWhilePaused === 0, `a move on its way when the pause came is kept, and the game waits (${actsWhilePaused} moves, ${stepsWhilePaused} steps while paused)`);

    // with two people, both must press play; someone leaving lowers the count
    const two = setup(['h', 'h', 'b', 'b'], 'mp-pause2', 'quick', { turnMs: 60000 });
    two.clients.forEach((c, i) => c && two.ref.connect(i));
    two.ref.started = true;
    two.ref.receive(0, { t: 'pause' });
    check(two.ref.view(0).paused.need === 2, 'with two people both must press play');
    two.ref.receive(0, { t: 'play' });
    check(!!two.ref.paused, 'one press of two is not enough');
    two.ref.disconnect(1);
    check(!two.ref.paused, 'when the other person leaves, the one press is enough');
  }

  // 10. claim timer off (host's choice, 2026-12-10): the window waits for
  //     everyone asked, however long; no pause without any timer
  {
    let windows = 0, timed = 0, slow = 0;
    const { ref, clients } = setup(['h', 'h', 'h', 'h'], 'mp-1', 'wind_round', { claimMs: 0 });
    const open = ref._openWindow.bind(ref);
    ref._openWindow = function (game, seat, tile) {
      open(game, seat, tile);
      if (ref.window) { windows++; if (ref.window.timer !== null) timed++; }
    };
    clients[2].onState = function (v) {
    };
    clients.forEach((c, i) => ref.connect(i));
    check(ref.view(0).canPause === false, 'no pause with both timers off');
    const sum = await ref.run();
    const want = botsOnly('mp-1', 'wind_round');
    check(windows > 0 && timed === 0, `claim windows open with no timer (${windows} windows)`);
    check(JSON.stringify(sum.scores) === JSON.stringify(want.scores), 'with the claim timer off the match ends like the bots-only match');

    // a person who takes their time: the window stays open until they answer
    const two = setup(['h', 'h', 'b', 'b'], 'mp-slow', 'quick', { claimMs: 0, clientOpts: [{ silentClaims: true }, { silentClaims: true }] });
    two.clients.forEach((c, i) => c && two.ref.connect(i));
    const run = two.ref.run();
    let waited = 0;
    for (let i = 0; i < 400 && !(two.ref.window && !two.ref.window.closed); i++) await new Promise((r) => setTimeout(r, 5));
    if (two.ref.window && !two.ref.window.closed) {
      await new Promise((r) => setTimeout(r, 200));
      waited = two.ref.window.closed ? 0 : 1;
    }
    check(waited === 1, 'with no claim timer, an unanswered claim keeps the window open');
    two.ref.stop();
    if (two.ref.window && !two.ref.window.closed) two.ref._closeWindow();
    await run.catch(() => {});
  }

  // 6. house rules reach the referee's match
  {
    const { ref } = setup(['h', 'b', 'b', 'b'], 'mp-house', 'quick', { house: { min_fan: 1, kong_fan: true } });
    check(ref.rules.table.min_fan === 1 && ref.rules.house_rules.kong_fan.enabled, 'house rules applied');
  }

  console.log(`${fail ? 'FAIL' : 'PASS'}  ${pass}/${pass + fail}  multiplayer referee`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.log('CRASH', e && e.stack || e); process.exit(1); });
