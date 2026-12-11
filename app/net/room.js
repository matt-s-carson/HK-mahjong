/*
 * HK mahjong online multiplayer: rooms (2026-12-09).
 *
 * A room is the host's game before and during play. The host's page makes a
 * room with a short code (e.g. JADE-42); friends open the link with that code,
 * type a name and take a seat. When the host presses Start, the host's page
 * starts the referee and from then on every game message goes through here.
 *
 * Who sits where: physical player 0 is the host; friends take players 1, 2, 3
 * in the order they join (1 sits on the host's right). Seats nobody takes are
 * played by bots. Where East sits is decided by the deal, as in single player.
 *
 * Each friend gets a secret token when they take a seat. Their page keeps it
 * (localStorage), so after a refresh or a dropped connection it can say "this
 * is me again" and get the same seat back.
 *
 * The connection itself comes from a `net` object (PeerJS in the browser,
 * see peer-net.js; an in-memory fake in the tests):
 *   net.host(id, {onConnect(conn)})  -> Promise<{close()}>
 *   net.join(id)                     -> Promise<conn>
 *   conn: {send(msg), close(), onMessage(fn), onClose(fn)}
 *
 * Both sides send {t:'ping'} every few seconds. A connection that stays quiet
 * much longer than that is treated as dropped (a closed laptop or a lost
 * network does not always close the connection properly).
 *
 * Taking over a bot (2026-12-11): a newcomer who arrives after the start, when
 * bots are playing some seats, is sent {t:'pick', seats: [{player, where}]}
 * (only where each bot sits: no scores, hands or names, so nothing about the
 * game shows before they sit down) and answers {t:'take', player}. With only
 * one bot seat they are seated straight away.
 *
 * Messages, guest -> host: {t:'hello', name, token}, {t:'take', player}, {t:'act'|'next', ...} (game), {t:'ping'}
 * host -> guest: {t:'welcome', player, token}, {t:'full'|'kicked', msg},
 *                {t:'lobby', lobby}, game messages {t:'state'|'hand'|'error'}
 *
 * Works as a classic <script> (window.HKMJ_ROOM) and as a Node module.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./referee.js'));
  else root.HKMJ_ROOM = factory(root.HKMJ_REFEREE);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (REF) {
  'use strict';

  var WORDS = ['JADE', 'PEAR', 'KITE', 'LAMP', 'MOON', 'PINE', 'ROSE', 'SILK', 'TIDE', 'WAVE', 'LION', 'FERN', 'GOLD', 'IRIS', 'PLUM', 'RUBY',
    'BAMB', 'DOTS', 'WIND', 'STAR', 'TEAK', 'CLAY', 'MINT', 'SAGE'];
  var PREFIX = 'hkmj-room-';
  // 30 s before a quiet connection counts as dropped (was 12 s until the
  // user's report of a player dropped mid-game, 2026-12-10: a tab in the
  // background or a busy host page can go quiet for a while).
  var PING_MS = 3000, DEAD_MS = 30000;
  var WHERE = ['the host’s seat', 'the host’s right', 'across from the host', 'the host’s left'];

  /**
   * setInterval that keeps ticking in a background tab: browsers slow a hidden
   * page's timers (Chrome to once a minute after 5 minutes), which used to let
   * pings lapse. A tiny worker keeps time instead, where workers are available.
   */
  function every(ms, fn) {
    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
      try {
        var url = URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},' + (+ms) + ')'], { type: 'text/javascript' }));
        var w = new Worker(url);
        w.onmessage = function () { fn(); };
        return { stop: function () { w.terminate(); URL.revokeObjectURL(url); } };
      } catch (e) { /* fall back to a plain timer */ }
    }
    var id = setInterval(fn, ms);
    return { stop: function () { clearInterval(id); } };
  }

  function newCode(rand) {
    rand = rand || Math.random;
    return WORDS[Math.floor(rand() * WORDS.length)] + '-' + (10 + Math.floor(rand() * 90));
  }
  /** Tidy a typed code: 'jade 42' -> 'JADE-42'; null if it is not a code. */
  function normCode(s) {
    var m = String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().match(/^([A-Z]{3,6}) ?(\d{2,3})$/);
    return m ? m[1] + '-' + m[2] : null;
  }
  function peerId(code) { return PREFIX + code.toLowerCase(); }
  function newToken(rand) {
    rand = rand || Math.random;
    var s = '';
    for (var i = 0; i < 4; i++) s += Math.floor(rand() * 0x100000000).toString(36);
    return s;
  }
  /** Close after a moment, so a last message still gets through. */
  function closeSoon(c) { setTimeout(function () { try { c.close(); } catch (e) { /* gone */ } }, 500); }
  function cleanName(n, fallback) {
    n = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20);
    return n || fallback;
  }

  // ------------------------------------------------------------------ host
  /**
   * opts: {net, name (host's), settings: {mode, house, claimMs, turnMs, coach,
   *        bots: 3 x {type, difficulty} for players 1-3 if nobody takes them},
   *        rules, onChange(room) (lobby changed), onLocal(msg) (game message for the host's own page),
   *        refereeOpts (extra Referee options, e.g. timers in tests), rand, pingMs, deadMs}
   */
  function HostRoom(opts) {
    var self = this;
    this.opts = opts;
    this.pingMs = opts.pingMs || PING_MS;
    this.deadMs = opts.deadMs || DEAD_MS;
    this.seen = [0, 0, 0, 0];
    this.games = 0;
    this.pinger = every(this.pingMs, function () { self._ping(); });
    this.net = opts.net;
    this.code = null;
    this.seats = [{ kind: 'host', name: cleanName(opts.name, 'Host'), connected: true }, null, null, null];
    this.conns = [null, null, null, null];
    this.tokens = [null, null, null, null];
    this.settings = opts.settings;
    this.ref = null;
    this.started = false;
    this.link = null;
  }

  /** Open the room under a fresh code (tries a few if a code is taken). */
  HostRoom.prototype.open = async function () {
    var self = this, last = null;
    for (var tries = 0; tries < 5; tries++) {
      var code = newCode(this.opts.rand);
      try {
        this.link = await this.net.host(peerId(code), { onConnect: function (c) { self._onConnect(c); } });
        this.code = code;
        return code;
      } catch (e) {
        last = e;
        if (!(e && e.type === 'unavailable-id')) throw e;
      }
    }
    throw last;
  };

  /** Keep connections alive and drop the ones that have gone quiet. */
  HostRoom.prototype._ping = function () {
    var now = Date.now();
    for (var p = 1; p < 4; p++) {
      var c = this.conns[p];
      if (!c) continue;
      if (now - this.seen[p] > this.deadMs) { this.conns[p] = null; try { c.close(); } catch (e) { /* gone */ } this._gone(p); continue; }
      c.send({ t: 'ping' });
    }
  };

  HostRoom.prototype._onConnect = function (conn) {
    var self = this, player = null, hello = null;
    conn.onMessage(function (msg) {
      if (!msg || typeof msg !== 'object') return;
      if (player !== null && self.conns[player] === conn) self.seen[player] = Date.now();
      if (player === null) {
        if (msg.t === 'hello') { hello = msg; player = self._hello(conn, msg); }
        else if (msg.t === 'take' && hello) player = self._take(conn, hello, msg.player);
        return;
      }
      if (self.conns[player] !== conn) return;          // an old connection of a player who came back
      if (msg.t === 'act' || msg.t === 'next' || msg.t === 'pause' || msg.t === 'play') { if (self.ref) self.ref.receive(player, msg); }
    });
    conn.onClose(function () {
      if (player === null || self.conns[player] !== conn) return;
      self._gone(player);
    });
  };

  /** A page says hello: give it a seat (or its old seat back). Returns its player number or null. */
  HostRoom.prototype._hello = function (conn, msg) {
    var p = -1, i;
    if (msg.token) for (i = 1; i < 4; i++) if (this.tokens[i] && this.tokens[i] === msg.token) p = i;
    if (p < 0 && this.started) {
      // A friend whose page lost its token (another browser or profile, cleared
      // storage) comes back to a game in progress (user's bug report
      // 2026-12-10): give them the away seat with their name, or the only away
      // seat. Their page's new token then holds the seat.
      var away = [], nm = cleanName(msg.name, '').toLowerCase();
      for (i = 1; i < 4; i++) if (this.seats[i] && this.seats[i].kind === 'guest' && (!this.conns[i] || Date.now() - this.seen[i] > 2 * this.pingMs)) away.push(i);
      var named = away.filter(function (q) { return nm && this.seats[q].name.toLowerCase() === nm; }, this);
      // seats bots are playing: a newcomer may take one over (2026-12-11)
      var bots = this.botSeats();
      if (!named.length && bots.length) return this._offer(conn, msg, bots);
      var back = named.length === 1 ? named[0] : away.length === 1 ? away[0] : -1;
      if (back > 0) {
        p = back;
        this.tokens[p] = typeof msg.token === 'string' && /^[a-z0-9]{8,64}$/.test(msg.token) ? msg.token : newToken(this.opts.rand);
      } else if (away.length) {
        conn.send({ t: 'full', msg: 'This game has already started. To take your seat back, join with the name you used before (' +
          away.map(function (q) { return this.seats[q].name; }, this).join(', ') + ').' });
        return null;
      }
    }
    if (p < 0) {
      if (this.started) { conn.send({ t: 'full', msg: 'This game has already started.' }); return null; }
      for (i = 1; i < 4 && p < 0; i++) if (!this.seats[i]) p = i;
      if (p < 0) { conn.send({ t: 'full', msg: 'All three seats are taken.' }); return null; }
      // the page picks its own token (so two connections from the same page share one seat)
      this.tokens[p] = typeof msg.token === 'string' && /^[a-z0-9]{8,64}$/.test(msg.token) ? msg.token : newToken(this.opts.rand);
      this.seats[p] = { kind: 'guest', name: cleanName(msg.name, 'Player ' + (p + 1)), connected: true };
    } else {
      // the same person again: the old connection, if any, is dropped
      var old = this.conns[p];
      this.conns[p] = null;
      if (old) try { old.close(); } catch (e) { /* already gone */ }
      if (msg.name) this.seats[p].name = cleanName(msg.name, this.seats[p].name);
      this.seats[p].connected = true;
    }
    this.conns[p] = conn;
    this.seen[p] = Date.now();
    conn.send({ t: 'welcome', player: p, token: this.tokens[p], code: this.code });
    if (this.started) this.ref.connect(p);
    this._changed();
    return p;
  };

  /** Seats bots are playing in the game in progress. */
  HostRoom.prototype.botSeats = function () {
    var out = [];
    if (this.started && this.ref && !this.ref.done) for (var p = 1; p < 4; p++) if (!this.seats[p]) out.push(p);
    return out;
  };

  /** Offer a newcomer the bot seats (blinded); one seat is taken at once. Returns the player or null. */
  HostRoom.prototype._offer = function (conn, msg, bots) {
    if (bots.length === 1) return this._take(conn, msg, bots[0]);
    conn.send({ t: 'pick', code: this.code, seats: bots.map(function (p) { return { player: p, where: WHERE[p] }; }) });
    return null;
  };

  /** Seat a newcomer in bot seat p of the game in progress. Returns p, or null if that seat is gone. */
  HostRoom.prototype._take = function (conn, msg, p) {
    var bots = this.botSeats();
    p = +p;
    if (bots.indexOf(p) < 0) {
      if (bots.length) return this._offer(conn, msg, bots);    // someone else was quicker: pick again
      conn.send({ t: 'full', msg: 'Every seat is taken now.' });
      return null;
    }
    this.tokens[p] = typeof msg.token === 'string' && /^[a-z0-9]{8,64}$/.test(msg.token) ? msg.token : newToken(this.opts.rand);
    this.seats[p] = { kind: 'guest', name: cleanName(msg.name, 'Player ' + (p + 1)), connected: true };
    this.conns[p] = conn;
    this.seen[p] = Date.now();
    this.ref.takeOver(p, this.seats[p].name);
    conn.send({ t: 'welcome', player: p, token: this.tokens[p], code: this.code });
    this.ref.connect(p);
    this.ref._flush();
    this._changed();
    return p;
  };

  HostRoom.prototype._gone = function (p) {
    this.conns[p] = null;
    if (!this.seats[p]) return;
    if (this.started) {
      this.seats[p].connected = false;
      this.ref.disconnect(p);
    } else {
      // before the start a seat just frees up (the token stops working)
      this.seats[p] = null;
      this.tokens[p] = null;
    }
    this._changed();
  };

  /** Host removes a guest before the start. */
  HostRoom.prototype.kick = function (p) {
    if (this.started || p < 1 || !this.seats[p]) return;
    var c = this.conns[p];
    if (c) { try { c.send({ t: 'kicked', msg: 'The host removed you from the table.' }); } catch (e) { /* gone */ } closeSoon(c); }
    this.conns[p] = null; this.seats[p] = null; this.tokens[p] = null;
    this._changed();
  };

  HostRoom.prototype.setSettings = function (s) { if (!this.started) { this.settings = s; this._changed(); } };

  HostRoom.prototype.lobby = function () {
    var self = this;
    return {
      code: this.code, started: this.started,
      seats: this.seats.map(function (s, p) {
        if (s) return { kind: s.kind, name: s.name, connected: s.connected };
        var b = self.settings.bots[p - 1];
        return { kind: 'bot', name: null, type: b.type, difficulty: b.difficulty };
      }),
      settings: { mode: this.settings.mode, house: this.settings.house, claimMs: this.settings.claimMs, turnMs: this.settings.turnMs, coach: !!this.settings.coach }
    };
  };

  HostRoom.prototype._changed = function () {
    var lb = this.lobby();
    for (var p = 1; p < 4; p++) if (this.conns[p]) this.conns[p].send({ t: 'lobby', lobby: lb });
    if (this.opts.onChange) this.opts.onChange(this);
  };

  /** Start the match: empty seats become bots. Returns the referee (already running). */
  HostRoom.prototype.start = function (seed) {
    if (this.started) return this.ref;
    var self = this, st = this.settings;
    var seats = this.seats.map(function (s, p) {
      if (s) return { kind: 'human', name: s.name };
      var b = st.bots[p - 1];
      return { kind: 'bot', type: b.type, difficulty: b.difficulty };
    });
    this.started = true;
    var ref = this.ref = new REF.Referee(Object.assign({
      rules: this.opts.rules, house: st.house, mode: st.mode, seed: seed, seats: seats,
      claimMs: st.claimMs, turnMs: st.turnMs, coach: !!st.coach, botDelayMs: st.botDelayMs,
      claimMinMs: st.claimMinMs === undefined ? 1500 : st.claimMinMs,
      send: function (p, msg) {
        // a finished game's referee can still wake up (its end-of-hand wait
        // times out) after a new game started at the table: it must not reach
        // anyone (user's bug report 2026-12-10: the old final scores came back
        // halfway through the next game's hand)
        if (self.ref !== ref) return;
        if (p === 0) { if (self.opts.onLocal) self.opts.onLocal(msg); }
        else if (self.conns[p]) self.conns[p].send(msg);
      }
    }, this.opts.refereeOpts || {}));
    this._changed();
    this.ref.connect(0);
    for (var p = 1; p < 4; p++) if (this.conns[p]) this.ref.connect(p);
    this.done = this.ref.run();
    return this.ref;
  };

  /**
   * After a match, back to the lobby at the same table: friends who are still
   * here keep their seats, seats of friends who left open up for bots.
   */
  HostRoom.prototype.newGame = function () {
    if (!this.started) return;
    if (this.ref) this.ref.stop();
    this.ref = null;
    this.started = false;
    for (var p = 1; p < 4; p++) if (this.seats[p] && !this.conns[p]) { this.seats[p] = null; this.tokens[p] = null; }
    this._changed();
  };

  /** The host's own answers. */
  HostRoom.prototype.local = function (msg) { if (this.ref) this.ref.receive(0, msg); };

  HostRoom.prototype.close = function () {
    this.pinger.stop();
    if (this.ref) this.ref.stop();
    for (var p = 1; p < 4; p++) if (this.conns[p]) { try { this.conns[p].send({ t: 'kicked', msg: 'The host closed the table.' }); } catch (e) { /* gone */ } closeSoon(this.conns[p]); }
    var link = this.link;
    if (link) setTimeout(function () { link.close(); }, 600);
  };

  // ----------------------------------------------------------------- guest
  /**
   * opts: {net, code, name, token, onWelcome(player, token), onLobby(lobby),
   *        onGame(msg), onRefused(msg), onClose()}
   */
  function GuestRoom(opts) {
    this.opts = opts;
    this.pingMs = opts.pingMs || PING_MS;
    this.deadMs = opts.deadMs || DEAD_MS;
    this.pinger = null;
    this.conn = null;
    this.player = null;
    this.lobby = null;
    this.closed = false;
  }

  GuestRoom.prototype.connect = async function () {
    var self = this, o = this.opts;
    var conn = await o.net.join(peerId(o.code));
    this.conn = conn;
    var seen = Date.now();
    this.pinger = every(this.pingMs, function () {
      if (Date.now() - seen > self.deadMs) { self.pinger.stop(); conn.close(); return; }
      conn.send({ t: 'ping' });
    });
    conn.onMessage(function (msg) {
      if (!msg || typeof msg !== 'object') return;
      seen = Date.now();
      if (msg.t === 'welcome') { self.player = msg.player; if (o.onWelcome) o.onWelcome(msg.player, msg.token); }
      else if (msg.t === 'lobby') { self.lobby = msg.lobby; if (o.onLobby) o.onLobby(msg.lobby); }
      else if (msg.t === 'full' || msg.t === 'kicked') { self.closed = true; if (o.onRefused) o.onRefused(msg); }
      else if (msg.t === 'pick') { if (o.onPick) o.onPick(msg.seats); }
      else if (msg.t === 'state' || msg.t === 'hand' || msg.t === 'error') { if (o.onGame) o.onGame(msg); }
    });
    conn.onClose(function () { self.pinger.stop(); if (o.onClose) o.onClose(); });
    conn.send({ t: 'hello', name: o.name, token: o.token || null });
    return conn;
  };

  GuestRoom.prototype.send = function (msg) { if (this.conn) this.conn.send(msg); };
  /** Answer a pick: take over the bot in seat p. */
  GuestRoom.prototype.take = function (p) { this.send({ t: 'take', player: p }); };
  GuestRoom.prototype.close = function () { this.closed = true; if (this.pinger) this.pinger.stop(); if (this.conn) this.conn.close(); };

  return { newToken: newToken, HostRoom: HostRoom, GuestRoom: GuestRoom, newCode: newCode, normCode: normCode, peerId: peerId, cleanName: cleanName };
});
