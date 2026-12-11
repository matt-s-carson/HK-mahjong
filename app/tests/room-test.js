// Multiplayer room checks (2026-12-09): node app/tests/room-test.js
//   A host room and guests talk over an in-memory network shaped like the
//   PeerJS one (messages copied, delivered later). Guests join, see the lobby,
//   the host starts, everyone plays to the end (each seat played by a bot
//   that sees only that player's view). A guest who drops comes back with
//   their token and gets their seat back; a 5th page and a page joining after
//   the start are turned away.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const R = require(path.join(__dirname, '..', 'net', 'room.js'));
const { RemoteSession } = require(path.join(__dirname, '..', 'net', 'client.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }
const SPEC = { type: 'ev', difficulty: 0 };
const later = (fn) => setTimeout(fn, 0);
const copy = (m) => JSON.parse(JSON.stringify(m));

/** In-memory stand-in for peer-net.js. */
function fakeNet() {
  const hosts = {};
  function pair() {
    const a = { h: null, c: null, closed: false, q: [] }, b = { h: null, c: null, closed: false, q: [] };
    function end(me, other) {
      return {
        send: (m) => { if (me.closed || me.cut) return; const c = copy(m); later(() => { if (!other.closed) { if (other.h) other.h(c); else other.q.push(c); } }); },
        close: () => { if (me.closed) return; me.closed = true; other.closed = true; later(() => { if (me.c) me.c(); if (other.c) other.c(); }); },
        onMessage: (fn) => { me.h = fn; while (me.q.length) fn(me.q.shift()); },
        onClose: (fn) => { me.c = fn; },
        cut: () => { me.cut = true; other.cut = true; }
      };
    }
    return [end(a, b), end(b, a)];
  }
  return {
    host: async (id, h) => {
      if (hosts[id]) throw Object.assign(new Error('taken'), { type: 'unavailable-id' });
      hosts[id] = h;
      return { close: () => { delete hosts[id]; } };
    },
    join: async (id) => {
      if (!hosts[id]) throw Object.assign(new Error('no table'), { type: 'peer-unavailable' });
      const [g, hs] = pair();
      later(() => hosts[id].onConnect(hs));
      return g;
    }
  };
}

function botAnswer(bot, ses, req) {
  const g = ses.game();
  if (req.type === 'discard') return bot.decideDiscard(g, req.seat);
  if (req.type === 'kong') return bot.decideKong(g, req.seat, req.options);
  if (req.type === 'win' || req.win) return true;
  const calls = req.options.filter((o) => typeof o === 'string'), chows = req.options.filter((o) => Array.isArray(o));
  if (calls.length) { const a = bot.decideCall(g, req.seat, req.tile, calls); if (a) return a; }
  if (chows.length) { const a = bot.decideCall(g, req.seat, req.tile, chows); if (a) return a; }
  return null;
}

/** A player page: a RemoteSession played by a bot. */
function page(seed, sendFn, opts) {
  let bot = null, lastId = 0;
  const ses = new RemoteSession({ rules: RULES, send: (m) => sendFn(m), onUpdate: (s, msg) => {
    if (msg.t !== 'state') return;
    if (opts && opts.onState) opts.onState(s, msg);
    while (s.unackedHand() && !(opts && opts.noAck)) s.ack();
    const req = s.request();
    if (bot === null && s.human !== null) bot = H.createBot(SPEC, new H.Rng(seed + ':bot:' + s.human), RULES);
    if (req && req.id !== lastId) { lastId = req.id; s.answer(req, botAnswer(bot, s, req)); }
  } });
  return ses;
}

const settings = { mode: 'wind_round', house: null, claimMs: 60000, turnMs: 0, coach: false, botDelayMs: 0, claimMinMs: 0,
  bots: [SPEC, SPEC, SPEC] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  check(R.normCode(' jade 42') === 'JADE-42' && R.normCode('jade-42') === 'JADE-42' && R.normCode('hello') === null, 'room codes are tidied');
  check(R.cleanName('<b>Bob</b>\n', 'x') === 'bBob/b' && R.cleanName('   ', 'Player 2') === 'Player 2', 'names are cleaned');

  for (const seed of ['room-1', 'room-2']) {
    const net = fakeNet();
    let hostSes = null;
    const room = new R.HostRoom({ net, name: 'Hostie', settings, rules: RULES, onLocal: (m) => later(() => hostSes.receive(copy(m))) });
    hostSes = page(seed, (m) => later(() => room.local(copy(m))));
    const code = await room.open();
    check(/^[A-Z]{4}-\d{2}$/.test(code), `room opened with code ${code}`);

    // two friends join; the third seat stays a bot
    const guests = [], lobbies = [0, 0];
    for (let i = 0; i < 2; i++) {
      const gi = { token: null, player: null, ses: null, room: null };
      gi.ses = page(seed, (m) => gi.room.send(m));
      gi.room = new R.GuestRoom({ net, code, name: 'Friend ' + i,
        onWelcome: (p, t) => { gi.player = p; gi.token = t; },
        onLobby: () => { lobbies[i]++; }, onGame: (m) => gi.ses.receive(m) });
      await gi.room.connect();
      guests.push(gi);
    }
    await wait(150);
    check(guests[0].player === 1 && guests[1].player === 2 && guests.every((g) => g.token), `friends seated as players 1 and 2 with tokens (${guests.map((g) => g.player)})`);
    check(lobbies.every((n) => n >= 1) && guests[0].room.lobby.seats[2].name === 'Friend 1' && guests[0].room.lobby.seats[3].kind === 'bot', 'friends see the lobby with names and the bot seat');

    // a page with a bad code
    let err = null;
    try { await new R.GuestRoom({ net, code: 'NOPE-11', name: 'x' }).connect(); } catch (e) { err = e; }
    check(err && err.type === 'peer-unavailable', 'a wrong code finds no table');

    room.start(seed);
    await wait(30);
    // a newcomer after the start takes over the only bot (2026-12-11): seated at once
    const late = { player: null, ses: null };
    late.ses = page(seed, (m) => late.room.send(m));
    late.room = new R.GuestRoom({ net, code, name: 'Late', onWelcome: (p) => { late.player = p; }, onGame: (m) => late.ses.receive(m) });
    await late.room.connect();
    await wait(150);
    check(late.player === 3 && room.ref.isPerson(3) && room.ref.seats[3].name === 'Late', 'a newcomer takes over the only bot seat straight away');
    // with every seat a person's, the next newcomer is turned away
    let refused = null;
    const late2 = new R.GuestRoom({ net, code, name: 'Later', onRefused: (m) => { refused = m; } });
    await late2.connect();
    await wait(150);
    check(refused && refused.t === 'full', 'a newcomer when no bot is left is turned away');

    // friend 0 drops after a while and comes back with the token
    let dropped = false, back = false, dropped2 = false, back2 = false;
    const t0 = Date.now();
    while (!room.ref.done && Date.now() - t0 < 60000) {
      await wait(20);
      if (!dropped && room.ref.match.handNo >= 1) {
        dropped = true;
        guests[0].room.close();
        await wait(50);
        check(room.ref.connected[1] === false && room.lobby().seats[1].connected === false, 'a dropped friend is marked away');
        const g = guests[0];
        g.ses = page(seed, (m) => g.room.send(m));
        g.room = new R.GuestRoom({ net, code, name: 'Friend 0', token: g.token, onWelcome: (p) => { back = p === 1; }, onGame: (m) => g.ses.receive(m) });
        await g.room.connect();
      }
      // friend 1 leaves and comes back from a page that lost its token (another
      // browser): same name, new token (user's bug report 2026-12-10)
      if (dropped && !dropped2 && room.ref.match.handNo >= 2) {
        dropped2 = true;
        guests[1].room.close();
        await wait(50);
        const g = guests[1];
        g.ses = page(seed, (m) => g.room.send(m));
        g.room = new R.GuestRoom({ net, code, name: 'friend 1', token: R.newToken(), onWelcome: (p) => { back2 = p === 2; },
          onRefused: (m) => { back2 = m.msg; }, onGame: (m) => g.ses.receive(m) });
        await g.room.connect();
      }
    }
    const sum = await room.done;
    check(back2 === true && room.ref.connected[2], `a friend who lost their token gets seat 2 back by name (${back2})`);
    await wait(30);
    check(back && room.ref.connected[1], `the friend got seat 1 back with the token`);
    check(sum.finished && sum.scores.reduce((a, b) => a + b, 0) === 0, `match finished, zero-sum (${sum.scores})`);
    const all = [hostSes, guests[0].ses, guests[1].ses, late.ses];
    check(all.every((s) => s.isDone() && JSON.stringify(s.match.scores) === JSON.stringify(sum.scores)), 'host and both friends see the final scores');
    check(guests[0].ses.match.hands.length === sum.hands, `the returning friend has all ${sum.hands} hands`);
    check(all.every((s) => s.errors.length === 0), 'no answers refused: ' + all.map((s) => s.errors.join(';')));
    room.close();
  }

  // several bots: the newcomer picks a seat from a blinded list (user's request 2026-12-11)
  {
    const net = fakeNet();
    let hostSes = null;
    const room = new R.HostRoom({ net, name: 'H', settings, rules: RULES, onLocal: (m) => later(() => hostSes.receive(copy(m))) });
    hostSes = page('take-1', (m) => later(() => room.local(copy(m))));
    const code = await room.open();
    const f1 = { ses: null };
    f1.ses = page('take-1', (m) => f1.room.send(m));
    f1.room = new R.GuestRoom({ net, code, name: 'F', onGame: (m) => f1.ses.receive(m) });
    await f1.room.connect();
    await wait(150);
    room.start('take-1');
    await wait(300);
    // two newcomers arrive while bots play seats 2 and 3; both see the list, both want seat 3
    const mk = (name) => {
      const n = { name, player: null, before: [], picks: [], ses: null };
      n.ses = page('take-1', (m) => n.room.send(m));
      n.room = new R.GuestRoom({ net, code, name,
        onPick: (seats) => n.picks.push(seats), onWelcome: (p) => { n.player = p; },
        onGame: (m) => { if (n.player === null) n.before.push(m.t); n.ses.receive(m); } });
      return n;
    };
    const a = mk('Ann'), b = mk('Bob');
    // anything the page is sent before it sits down
    for (const n of [a, b]) {
      const conn = await n.room.connect();
      const orig = n.room.opts.onLobby;
      n.room.opts.onLobby = (lb) => { if (n.player === null) n.before.push('lobby'); if (orig) orig(lb); };
    }
    await wait(150);
    const p0 = a.picks[0] || [];
    check(p0.length === 2 && p0.map((x) => x.player).join() === '2,3' && p0.every((x) => Object.keys(x).sort().join() === 'player,where'),
      'a newcomer is offered the two bot seats, with only where each one sits: ' + JSON.stringify(p0));
    check(a.player === null && a.before.length === 0, 'nothing about the game reaches the newcomer before they pick (' + a.before + ')');
    a.room.take(3); b.room.take(3);
    await wait(200);
    check(a.player === 3 && b.player === 2, `the first to pick seat 3 gets it; the other is given the last bot seat (${a.player}, ${b.player})`);
    const notes = hostSes.log.filter((e) => e.type === 'joined').map((e) => e.player).sort().join();
    check(notes === '2,3', 'everyone sees who took over from a bot (' + notes + ')');
    const sum = await room.done;
    await wait(100);
    const all = [hostSes, f1.ses, a.ses, b.ses];
    check(sum.finished && all.every((s) => s.isDone() && JSON.stringify(s.match.scores) === JSON.stringify(sum.scores)),
      'the game finishes with the newcomers playing, everyone sees the same scores');
    check(all.every((s) => s.errors.length === 0), 'no answers refused: ' + all.map((s) => s.errors.join(';')));
    check(a.ses.acked >= a.ses.match.hands.length - 1, 'a newcomer is not shown the hands played before they sat down');
    room.close();
  }

  // a page that goes silent (no close) is noticed by the pings; a new game at the same table
  {
    const net = fakeNet();
    const fast = { pingMs: 20, deadMs: 150 };
    let hostSes = null;
    const quick = Object.assign({}, settings, { mode: 'quick' });
    const room = new R.HostRoom(Object.assign({ net, name: 'H', settings: quick, rules: RULES, onLocal: (m) => later(() => hostSes.receive(copy(m))) }, fast));
    hostSes = page('ping-1', (m) => later(() => room.local(copy(m))));
    const code = await room.open();
    const gi = {}, gj = {};
    for (const g of [gi, gj]) {
      g.ses = page('ping-1', (m) => g.room.send(m));
      g.lobbies = [];
      g.room = new R.GuestRoom(Object.assign({ net, code, name: g === gi ? 'A' : 'B', onLobby: (lb) => g.lobbies.push(lb), onGame: (m) => g.ses.receive(m), onClose: () => { g.closed = true; } }, fast));
      g.conn = await g.room.connect();
    }
    await wait(200);
    check(room.lobby().seats[1].connected && room.lobby().seats[2].connected, 'pings keep quiet friends seated');
    gj.conn.cut();
    await wait(400);
    check(!room.seats[2] && gj.closed, 'a silent friend is dropped by the host, and their page notices the host is gone');
    room.start('ping-1');
    await room.done;
    await wait(100);
    check(gi.ses.isDone(), 'match over');
    room.newGame();
    await wait(100);
    const lb = gi.lobbies[gi.lobbies.length - 1];
    check(lb && !lb.started && lb.seats[1].kind === 'guest' && lb.seats[2].kind === 'bot', 'new game at the same table: the friend keeps the seat, the dropped one is a bot');
    gi.ses = page('ping-2', (m) => gi.room.send(m));
    hostSes = page('ping-2', (m) => later(() => room.local(copy(m))));
    room.start('ping-2');
    const s2 = await room.done;
    await wait(100);
    check(s2.finished && gi.ses.isDone() && JSON.stringify(gi.ses.match.scores) === JSON.stringify(s2.scores), 'the second game at the table finished for the friend too');
    room.close(); gi.room.close();
  }

  // back-to-back games where the host starts the next game while a friend is
  // still on the last end-of-hand screen (user's bug report 2026-12-10: the old
  // game's final scores came back halfway through the next game)
  {
    const net = fakeNet();
    let hostSes = null;
    const quick = Object.assign({}, settings, { mode: 'quick' });
    const room = new R.HostRoom({ net, name: 'H', settings: quick, rules: RULES, refereeOpts: { nextMs: 300 },
      onLocal: (m) => later(() => hostSes.receive(copy(m))) });
    hostSes = page('again-1', (m) => later(() => room.local(copy(m))));
    const code = await room.open();
    const g = {};
    g.ses = page('again-1', (m) => g.room.send(m), { noAck: true });
    g.room = new R.GuestRoom({ net, code, name: 'A', onGame: (m) => g.ses.receive(m) });
    await g.room.connect();
    await wait(50);
    room.start('again-1');
    const t0 = Date.now();
    while (!hostSes.isDone() && Date.now() - t0 < 30000) await wait(10);
    check(hostSes.isDone(), 'first game over (the friend has not left its last hand screen)');
    room.newGame();
    let stale = 0, game2 = false;
    g.ses = page('again-2', (m) => g.room.send(m), { onState: (s, msg) => { if (msg.view.done && room.ref && !room.ref.done) stale++; } });
    hostSes = page('again-2', (m) => later(() => room.local(copy(m))), { onState: (s, msg) => { if (msg.view.done && room.ref && !room.ref.done) stale++; } });
    room.start('again-2');
    room.ref.botDelayMs = 30;                  // long enough for the old game's wait to run out mid-game
    const s2 = await room.done;
    await wait(100);
    check(stale === 0, `the old game never shows its end during the new one (${stale} stale messages)`);
    check(s2.finished && g.ses.isDone() && JSON.stringify(g.ses.match.scores) === JSON.stringify(s2.scores), 'the new game finishes normally for the friend');
    room.close(); g.room.close();
  }

  // a full table turns a 4th friend away; kick frees a seat
  {
    const net = fakeNet();
    const room = new R.HostRoom({ net, name: 'H', settings, rules: RULES });
    const code = await room.open();
    const gs = [];
    for (let i = 0; i < 4; i++) {
      const g = { refused: null, kicked: null };
      g.room = new R.GuestRoom({ net, code, name: 'G' + i, onRefused: (m) => { if (m.t === 'full') g.refused = m; else g.kicked = m; } });
      await g.room.connect();
      gs.push(g);
    }
    await wait(150);
    check(gs[3].refused && !gs[0].refused, 'a 4th friend is turned away from a full table');
    // the host changes settings: the friends waiting see them
    const ns = Object.assign({}, settings, { claimMs: 20000, turnMs: 30000, coach: true, mode: 'full', bots: [SPEC, { type: 'gambler', difficulty: 3 }, SPEC] });
    room.setSettings(ns);
    await wait(150);
    const lb = gs[0].room.lobby;
    check(lb && lb.settings.claimMs === 20000 && lb.settings.turnMs === 30000 && lb.settings.coach === true && lb.settings.mode === 'full', 'friends see the new settings from the host');
    room.kick(2);
    await wait(800);
    check(gs[1].kicked && room.seats[2] === null && room.lobby().seats[2].kind === 'bot', 'kicking frees the seat for a bot');
    room.close();
  }

  console.log(`${fail ? 'FAIL' : 'PASS'}  ${pass}/${pass + fail}  multiplayer rooms`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.log('CRASH', e && e.stack || e); process.exit(1); });
