/*
 * HK mahjong online multiplayer: the referee (2026-12-09).
 *
 * The referee runs the real match in the host's browser. It is the only
 * program that knows the wall and every hand. Each player (the host too) only
 * ever gets messages built for them: their own tiles, everyone's open sets,
 * flowers and discards, and the questions meant for them. Every answer that
 * comes back is checked against what the engine allows before it is used, so
 * a broken or tampered page cannot make an illegal move.
 *
 * Message transport is not this file's business: the host wires `send` to
 * PeerJS connections (or, in tests and for the host's own seat, straight to a
 * client object) and calls connect / disconnect / receive.
 *
 * Messages to a player:
 *   {t:'state', view, events}   the table as that player may see it, plus what
 *                               happened since the last message (for animation)
 *   {t:'hand', rec, snap}       a finished hand (all hands revealed)
 *   {t:'error', msg, fatal}     an answer was refused, or the match broke
 * Messages from a player:
 *   {t:'act', id, value}        answer to view.prompt (id must match)
 *   {t:'next', hand}            seen the end-of-hand screen for hand `hand`
 *
 * The claim window: the engine asks about a discard one seat at a time (win
 * first, then pung/kong, then chow). Asking people one after another would be
 * slow, so when a tile is discarded the referee asks every connected person
 * who can use it at the same time, waits until they have all answered or the
 * window runs out, and then feeds those answers to the engine's questions in
 * the engine's own order. So the priority rules stay exactly the engine's.
 *
 * Works as a classic <script> (window.HKMJ_REFEREE) and as a Node module.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('../engine/hkmj-engine.js'), require('../ui/session.js'));
  else root.HKMJ_REFEREE = factory(root.HKMJ, root.HKMJ_SESSION);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, S) {
  'use strict';

  var DEFAULT_SUB = { type: 'ev', difficulty: 1 };   // bot that covers a person's seat while they are away

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function copyMelds(m) { return m.map(function (x) { return x.slice(); }); }

  /** Placeholder engine seat for a person: the referee answers its requests. */
  function personSeat() {
    var no = function () { throw new Error('a person\'s seat is answered by the referee'); };
    return { type: 'human', decideDiscard: no, decideCall: no, decideKong: no, decideWin: no };
  }

  /**
   * opts: {rules (base), house, mode, seed,
   *        seats: 4 x {kind: 'human', name, sub: {type, difficulty}} | {kind: 'bot', type, difficulty, name},
   *        claimMs (default 10000), turnMs (0 = no turn timer), botDelayMs (pause before a bot discards),
   *        claimMinMs (every discard waits at least this long once two or more
   *        people are at the table, so a pause does not show that someone can
   *        claim; default 0, the room sets 1500),
   *        nextMs (longest wait at the end-of-hand screen, default 60000),
   *        send(player, msg), timers: {setTimeout, clearTimeout} (tests), onLog(text)}
   * Physical player numbers 0-3 are fixed for the match (0 = the host); seats
   * (East, South, ...) move with the deal as usual.
   */
  function Referee(opts) {
    var self = this;
    this.opts = opts;
    this.baseRules = opts.rules;
    this.house = S.normHouse(opts.house, opts.rules);
    this.rules = S.isBaseHouse(this.house, opts.rules) ? opts.rules : S.rulesWith(opts.rules, this.house);
    this.mode = opts.mode;
    this.seed = String(opts.seed);
    this.claimMs = opts.claimMs === undefined ? 10000 : opts.claimMs;
    this.turnMs = opts.turnMs || 0;
    this.botDelayMs = opts.botDelayMs === undefined ? 700 : opts.botDelayMs;
    this.claimMinMs = opts.claimMinMs || 0;
    this.claimGate = null;
    this.paused = null;                    // {by, ready: {player: true}, done: Promise, resolve} while paused
    this.nextMs = opts.nextMs === undefined ? 60000 : opts.nextMs;
    this.send = opts.send;
    this.timers = opts.timers || { setTimeout: setTimeout.bind(null), clearTimeout: clearTimeout.bind(null) };
    this.seats = opts.seats.map(function (s, p) {
      var o = { kind: s.kind, name: s.name || (s.kind === 'bot' ? 'Bot ' + (p + 1) : 'Player ' + (p + 1)) };
      if (s.kind === 'bot') { o.type = s.type; o.difficulty = s.difficulty; }
      else o.sub = s.sub || DEFAULT_SUB;
      return o;
    });
    this.connected = [false, false, false, false];
    var players = this.seats.map(function (s) { return s.kind === 'bot' ? { type: s.type, difficulty: s.difficulty } : personSeat(); });
    this.match = new H.Match({ rules: this.rules, mode: this.mode, seed: this.seed, players: players,
      onEvent: function (type, data, game) { self._onEvent(type, data, game); } });
    // the bots that stand in for people who are away or out of time
    this.subs = this.seats.map(function (s, p) {
      return s.kind === 'human' ? H.createBot(s.sub, new H.Rng(self.seed + ':sub:' + p), self.rules) : null;
    });
    this.seq = 0;
    this.log = [];                         // public events, newest last
    this.out = [[], [], [], []];           // events waiting to go to each player
    this.lastDraw = [null, null, null, null];
    this.lastDiscard = null;
    this.prompts = [null, null, null, null];   // open question per player: {id, kind, ..., resolve, timer, deadline}
    this.window = null;                    // the claim window for the latest discard
    this.preDiscard = [null, null, null, null]; // "discard this instead" sent with a kong / win answer
    this.handSnaps = [];                   // finished hands: {rec, snap}
    this.nextSeen = [-1, -1, -1, -1];      // last hand each player has dismissed
    this.waitingNext = null;
    this.promptNo = 0;
    this.done = false;
    this.stopped = false;
    this.error = null;
  }

  Referee.prototype.isPerson = function (p) { return this.seats[p].kind === 'human'; };
  /** A person who is here and answers for themselves. */
  Referee.prototype.isLive = function (p) { return this.isPerson(p) && this.connected[p]; };
  Referee.prototype._game = function () { return this.match.game; };
  Referee.prototype._phys = function (game, seat) { return game.players[seat].player; };

  // ------------------------------------------------------------------ events
  Referee.prototype._onEvent = function (type, data, game) {
    var ev = { type: type, hand: this.match.handNo }, self = this, privateTo = null;
    if (type === 'deal') {
      this.lastDraw = [null, null, null, null];
      this.lastDiscard = null;
    } else if (type === 'draw' || type === 'flower') {
      ev.player = this._phys(game, data.seat);
      ev.tile = data.tile;
      ev.replacement = !!data.replacement;
      if (type === 'draw') { this.lastDraw[ev.player] = data.tile; privateTo = ev.player; }
    } else if (type === 'discard') {
      ev.player = this._phys(game, data.seat);
      ev.tile = data.tile;
      this.lastDraw[ev.player] = null;
      this.lastDiscard = { player: ev.player, tile: data.tile };
      this._openWindow(game, data.seat, data.tile);
    } else if (type === 'claim') {
      ev.player = this._phys(game, data.seat);
      ev.from = this._phys(game, data.from);
      ev.claim = typeof data.type === 'string' ? data.type : data.type[0];
      ev.low = typeof data.type === 'string' ? null : data.type[1];
      ev.tile = data.tile;
      this.lastDraw[ev.player] = null;
      this.lastDiscard = null;
    } else if (type === 'kong') {
      ev.player = this._phys(game, data.seat);
      ev.kind = data.kind;
      ev.tile = data.tile;
      this.lastDraw[ev.player] = null;
    } else if (type === 'win') {
      ev.player = this._phys(game, data.winner);
      ev.from = data.loser === null ? null : this._phys(game, data.loser);
      ev.selfDraw = data.selfDraw;
      ev.tile = data.winTile;
    }
    if (type === 'win' || type === 'wall') this._pendingSnap = S.Session.prototype._snapshot.call(this._snapper(), game, data);
    for (var p = 0; p < 4; p++) {
      // someone else's drawn tile is secret: they only learn that a tile was drawn
      if (privateTo !== null && p !== privateTo) {
        var hidden = Object.assign({}, ev); hidden.tile = null; self.out[p].push(hidden);
      } else self.out[p].push(ev);
    }
    if (type !== 'draw' && type !== 'deal') {
      this.log.push(ev);
      if (this.log.length > 40) this.log.shift();
    }
  };

  /** Session's snapshot code needs .match and ._phys; lend it ours. */
  Referee.prototype._snapper = function () {
    var self = this;
    return { match: this.match, _phys: function (g, s) { return self._phys(g, s); } };
  };

  // ------------------------------------------------------------ claim window
  Referee.prototype._openWindow = function (game, seat, tile) {
    var opts = game.claimOptions(seat, tile, game.lastDrawTaken), self = this;
    // Every discard pauses the same minimum time while two or more people are
    // here, whether or not anyone can claim it (user's bug report 2026-12-10:
    // the claim window gave away who held matching tiles).
    var people = 0;
    for (var q = 0; q < 4; q++) if (this.isLive(q)) people++;
    this.claimGate = people >= 2 && this.claimMinMs > 0 ? this._sleep(this.claimMinMs) : null;
    var w = { tile: tile, from: this._phys(game, seat), asked: {}, answers: {}, open: 0, resolve: null, timer: null };
    opts.forEach(function (o) {
      var p = self._phys(game, o.seat);
      var options = (o.calls || []).concat(o.chows || []);
      if (!o.win && !options.length) return;
      if (!self.isLive(p)) return;            // bots, and stand-in bots for people who are away, answer when asked
      w.asked[p] = { win: o.win ? o.win.fan : null, options: options };
      w.open++;
    });
    this.window = w.open ? w : null;
    if (!this.window) return;
    w.done = new Promise(function (res) { w.resolve = res; });
    if (!(this.claimMs > 0)) {
      // no claim timer (host's choice, 2026-12-10): wait for everyone asked
      w.timer = null;
    } else {
    w.deadline = Date.now() + this.claimMs;
    if (this.paused) { w.timer = null; this.paused.window = this.claimMs; }      // its clock starts on play
    else w.timer = this.timers.setTimeout(function () { self._closeWindow(); }, this.claimMs);
    }
    Object.keys(w.asked).forEach(function (k) {
      var p = +k, a = w.asked[p];
      self._setPrompt(p, { kind: 'claim', tile: tile, from: w.from, win: a.win, options: a.options, deadline: w.deadline });
    });
  };

  Referee.prototype._closeWindow = function () {
    var w = this.window;
    if (!w || w.closed) return;
    w.closed = true;
    this.timers.clearTimeout(w.timer);
    for (var k in w.asked) {
      var p = +k;
      if (!(p in w.answers)) w.answers[p] = null;       // out of time: pass
      if (this.prompts[p] && this.prompts[p].kind === 'claim') this.prompts[p] = null;
    }
    w.resolve();
    this._flush();
  };

  /** Answer one engine claim question for a person who was asked in the window. */
  Referee.prototype._fromWindow = function (req) {
    var a = this.window.answers[req.player];
    if (req.type === 'win') return a === 'win';
    if (a === null || a === 'win') return null;
    return req.options.some(function (o) { return same(o, a); }) ? a : null;
  };

  // ----------------------------------------------------------------- prompts
  Referee.prototype._setPrompt = function (p, pr) {
    pr.id = ++this.promptNo;
    this.prompts[p] = pr;
  };

  /** Ask person p a question on their own turn; resolves with the engine answer. */
  Referee.prototype._ask = function (p, req) {
    var self = this, game = this._game();
    // a "discard this instead" from the previous answer
    if (this.preDiscard[p] !== null) {
      var k = this.preDiscard[p];
      if (req.type === 'kong') return Promise.resolve(null);
      if (req.type === 'win' && req.selfDraw) return Promise.resolve(false);
      this.preDiscard[p] = null;
      if (req.type === 'discard' && game.players[req.seat].counts[k] > 0) return Promise.resolve(k);
    }
    var pr = { kind: req.type };
    if (req.type === 'kong') pr.options = req.options;
    if (req.type === 'win') { pr.fan = req.score.fan; pr.selfDraw = !!req.selfDraw; pr.tile = req.tile; pr.robbing = !!req.robbing;
      if (req.from !== undefined) pr.from = this._phys(game, req.from); }
    var ms = req.type === 'win' && req.robbing ? this.claimMs : this.turnMs;
    return new Promise(function (res) {
      self._setPrompt(p, pr);
      pr.req = req;
      pr.resolve = function (v) { self.timers.clearTimeout(pr.timer); if (self.prompts[p] === pr) self.prompts[p] = null; res(v); };
      if (ms > 0) {
        pr.deadline = Date.now() + ms;
        pr.onTime = function () {
          // out of time: a robbing-kong win is passed up, anything else the stand-in bot plays
          pr.resolve(req.type === 'win' && req.robbing ? false : self._subAnswer(p, req));
          self._flush();
        };
        if (self.paused) { pr.timer = null; self.paused.left.push([pr, ms]); }
        else pr.timer = self.timers.setTimeout(pr.onTime, ms);
      }
      self._flush();
    });
  };

  Referee.prototype._subAnswer = function (p, req) {
    return S.botAnswer(this.subs[p], this._game(), req);
  };

  /** Check an answer against the question; returns {ok, value} with the engine's own option object. */
  Referee.prototype._check = function (p, pr, v) {
    var game = this._game();
    if (pr.kind === 'discard') {
      var seat = pr.req.seat;
      return Number.isInteger(v) && v >= 0 && v < H.N_KINDS && game.players[seat].counts[v] > 0 ? { ok: true, value: v } : { ok: false };
    }
    if (pr.kind === 'win') {
      if (v === true || v === false) return { ok: true, value: v };
      // "discard this instead" while a self-drawn win is offered
      if (pr.selfDraw && v && Number.isInteger(v.discard)) return this._checkPre(p, pr, v.discard, false);
      return { ok: false };
    }
    if (pr.kind === 'kong') {
      if (v === null) return { ok: true, value: null };
      if (v && Number.isInteger(v.discard)) return this._checkPre(p, pr, v.discard, null);
      var o = pr.options.filter(function (x) { return same(x, v); })[0];
      return o ? { ok: true, value: o } : { ok: false };
    }
    if (pr.kind === 'claim') {
      if (v === null) return { ok: true, value: null };
      if (v === 'win') return pr.win !== null ? { ok: true, value: 'win' } : { ok: false };
      var c = pr.options.filter(function (x) { return same(x, v); })[0];
      return c !== undefined ? { ok: true, value: c } : { ok: false };
    }
    return { ok: false };
  };

  Referee.prototype._checkPre = function (p, pr, k, decline) {
    var c = this._game().players[pr.req.seat].counts;
    if (!(k >= 0 && k < H.N_KINDS && c[k] > 0)) return { ok: false };
    this.preDiscard[p] = k;
    return { ok: true, value: decline };
  };

  // ------------------------------------------------------- the outside world
  /** A player's page is (back) on line: send them everything. */
  Referee.prototype.connect = function (p) {
    if (!this.isPerson(p)) throw new Error('seat ' + p + ' is a bot');
    var wasAway = this.started && !this.connected[p];
    this.connected[p] = true;
    var self = this;
    if (wasAway) this._note('back', p);
    this.handSnaps.forEach(function (h) { self.send(p, { t: 'hand', rec: h.rec, snap: h.snap }); });
    this.out[p] = [];
    this.send(p, { t: 'state', view: this.view(p), events: [], full: true });
  };

  /** A player's page has gone: their stand-in bot takes over now. */
  Referee.prototype.disconnect = function (p) {
    if (!this.connected[p]) return;
    this.connected[p] = false;
    if (this.started) this._note('away', p);
    var pr = this.prompts[p];
    if (pr) {
      this.prompts[p] = null;
      if (pr.kind === 'claim') {
        // the stand-in bot answers the engine's questions for this seat
        var w = this.window;
        if (w && !w.closed && w.asked[p]) {
          delete w.asked[p];
          if (!(p in w.answers)) { w.open--; if (w.open <= 0) this._closeWindow(); }
          else delete w.answers[p];
        }
      } else if (pr.resolve) pr.resolve(this._subAnswer(p, pr.req));
    }
    this.preDiscard[p] = null;
    if (this.paused) { delete this.paused.ready[p]; this._checkPlay(); }
    if (this.waitingNext) this._checkNext();
    this._flush();
  };

  /**
   * A newcomer takes over a bot's seat in a game in progress (user's request
   * 2026-12-11). The seat becomes a person's; the bot that was playing it
   * stays as their stand-in, so if they drop it carries on as before. Call
   * connect(p) afterwards to send them the table.
   */
  Referee.prototype.takeOver = function (p, name) {
    var s = this.seats[p];
    if (!s || s.kind !== 'bot') throw new Error('seat ' + p + ' is not a bot');
    this.seats[p] = { kind: 'human', name: name || 'Player ' + (p + 1), sub: { type: s.type, difficulty: s.difficulty } };
    this.subs[p] = this.match.bots[p];
    // they did not see the hands played before they arrived
    this.nextSeen[p] = this.handSnaps.length - 1;
    this._note('joined', p);
  };

  /** A public note in everyone's log: someone left ('away'), came back ('back') or took over a bot ('joined'). */
  Referee.prototype._note = function (type, p) {
    var ev = { type: type, player: p, hand: this.match.handNo };
    this.log.push(ev);
    if (this.log.length > 40) this.log.shift();
    for (var q = 0; q < 4; q++) this.out[q].push(ev);
  };

  Referee.prototype.receive = function (p, msg) {
    if (!msg || !this.isPerson(p) || !this.connected[p]) return;
    if (msg.t === 'next') {
      this.nextSeen[p] = Math.max(this.nextSeen[p], +msg.hand);
      if (this.waitingNext) this._checkNext();
      return;
    }
    if (msg.t === 'pause') { this.pause(p); return; }
    if (msg.t === 'play') { this.play(p); return; }
    if (msg.t !== 'act') return;
    // a move already on its way when the pause came is kept and played on play
    if (this.paused) { this.paused.held.push([p, msg]); return; }
    var pr = this.prompts[p];
    if (!pr || pr.id !== msg.id) { this.send(p, { t: 'error', msg: 'that question has already closed' }); return; }
    var r = this._check(p, pr, msg.value);
    if (!r.ok) { this.send(p, { t: 'error', msg: 'not allowed: ' + JSON.stringify(msg.value) }); return; }
    if (pr.kind === 'claim') {
      var w = this.window;
      this.prompts[p] = null;
      if (!w || w.closed || !w.asked[p] || p in w.answers) return;
      w.answers[p] = r.value;
      w.open--;
      if (w.open <= 0) this._closeWindow();
      else this._flushOne(p);          // only the person who answered sees a change
      return;
    }
    pr.resolve(r.value);
  };

  // -------------------------------------------------------------------- view
  /** The table as player p may see it. */
  Referee.prototype.view = function (p) {
    var m = this.match, g = m.game, self = this;
    var v = {
      you: p, seq: this.seq, mode: this.mode, house: this.house,
      names: this.seats.map(function (s) { return s.name; }),
      kinds: this.seats.map(function (s, i) { return s.kind === 'bot' ? 'bot' : self.connected[i] ? 'human' : 'away'; }),
      bots: this.seats.map(function (s) { return s.kind === 'bot' ? { type: s.type, difficulty: s.difficulty } : null; }),
      scores: m.scores.slice(), handNo: m.handNo, hands: this.handSnaps.length,
      dealer: m.dealer, prevailing: m.prevailing, passes: m.passes,
      done: this.done, summary: this.done ? m.summary() : null,
      claimMs: this.claimMs, turnMs: this.turnMs, coach: !!this.opts.coach,
      log: this.log.slice(), lastDiscard: this.lastDiscard, lastDraw: this.lastDraw[p],
      prompt: null, waiting: [], table: null
    };
    if (g) {
      v.wallLeft = g.wall.remaining();
      v.turnSeat = g.turn;
      v.table = g.players.map(function (pl) {
        var tiles = H.tilesOf(pl.counts);
        return { player: pl.player, seat: pl.seat, melds: copyMelds(pl.melds), flowers: pl.flowers.slice(),
          discards: pl.discards.slice(), n: tiles.length, tiles: pl.player === p ? tiles : null };
      });
    }
    var pr = this.prompts[p];
    if (pr) {
      v.prompt = {};
      Object.keys(pr).forEach(function (k) { if (k !== 'req' && k !== 'resolve' && k !== 'timer') v.prompt[k] = pr[k]; });
      if (pr.deadline) v.prompt.msLeft = Math.max(0, pr.deadline - Date.now());
      if (this.paused) {
        var fz = pr.kind === 'claim' ? this.paused.window : (this.paused.left.filter(function (x) { return x[0] === pr; })[0] || [])[1];
        if (fz !== undefined) v.prompt.msLeft = fz;
      }
    }
    // Claim questions are private: listing them would show who can claim the
    // discard (user's bug report 2026-12-10). Turn questions are public.
    for (var q = 0; q < 4; q++) if (this.prompts[q] && (q === p || this.prompts[q].kind !== 'claim')) v.waiting.push(q);
    v.canPause = this.canPause();
    if (this.paused) v.paused = { by: this.paused.by, ready: Object.keys(this.paused.ready).map(Number), need: this._need() };
    if (this.waitingNext) { v.waitingNext = this.waitingNext.hand; v.needNext = this.nextSeen[p] < this.waitingNext.hand; }
    return v;
  };

  Referee.prototype._flushOne = function (p) {
    this.seq++;
    var ev = this.out[p];
    this.out[p] = [];
    this.send(p, { t: 'state', view: this.view(p), events: ev });
  };

  Referee.prototype._flush = function () {
    this.seq++;
    for (var p = 0; p < 4; p++) {
      if (!this.isLive(p)) { this.out[p] = []; continue; }
      var ev = this.out[p];
      this.out[p] = [];
      this.send(p, { t: 'state', view: this.view(p), events: ev });
    }
  };

  // ------------------------------------------------------------------- pause
  // Any person can pause a game that has a turn timer (user, 2026-12-10). The
  // clocks stop; play goes on once 3 people (or everyone here, if fewer) have
  // pressed play. Bots and people who are away do not count.
  Referee.prototype.canPause = function () { return (this.turnMs > 0 || this.claimMs > 0) && this.started && !this.done; };

  Referee.prototype._need = function () {
    var n = 0;
    for (var q = 0; q < 4; q++) if (this.isLive(q)) n++;
    return Math.max(1, Math.min(3, n));
  };

  Referee.prototype.pause = function (p) {
    if (this.paused || !this.canPause() || !this.isLive(p)) return;
    var now = Date.now(), self = this, w = this.window;
    var ps = this.paused = { by: p, ready: {}, left: [], held: [] };
    ps.done = new Promise(function (res) { ps.resolve = res; });
    if (w && !w.closed && w.timer !== null) {
      this.timers.clearTimeout(w.timer); w.timer = null;
      ps.window = Math.max(0, w.deadline - now);
    }
    for (var q = 0; q < 4; q++) {
      var pr = this.prompts[q];
      if (pr && pr.timer !== undefined && pr.timer !== null && pr.onTime) {
        this.timers.clearTimeout(pr.timer); pr.timer = null;
        ps.left.push([pr, Math.max(0, pr.deadline - now)]);
      }
    }
    this._flush();
  };

  Referee.prototype.play = function (p) {
    var ps = this.paused;
    if (!ps || !this.isLive(p)) return;
    ps.ready[p] = true;
    this._checkPlay();
  };

  Referee.prototype._checkPlay = function () {
    var ps = this.paused, self = this;
    if (!ps) return;
    var n = 0;
    for (var q = 0; q < 4; q++) if (ps.ready[q] && this.isLive(q)) n++;
    if (n < this._need()) { this._flush(); return; }
    this.paused = null;
    var now = Date.now(), w = this.window;
    if (ps.window !== undefined && w && !w.closed) {
      w.deadline = now + ps.window;
      w.timer = this.timers.setTimeout(function () { self._closeWindow(); }, ps.window);
      for (var k in w.asked) if (this.prompts[k] && this.prompts[k].kind === 'claim') this.prompts[k].deadline = w.deadline;
    }
    ps.left.forEach(function (x) {
      var pr = x[0];
      if (pr.resolve && self.prompts.indexOf(pr) >= 0) { pr.deadline = now + x[1]; pr.timer = self.timers.setTimeout(pr.onTime, x[1]); }
    });
    ps.resolve();
    ps.held.forEach(function (x) { self.receive(x[0], x[1]); });
    this._flush();
  };

  // ---------------------------------------------------------------- the loop
  Referee.prototype._sleep = function (ms) {
    var self = this;
    return ms > 0 ? new Promise(function (r) { self.timers.setTimeout(r, ms); }) : Promise.resolve();
  };

  Referee.prototype._answer = async function (req) {
    var p = req.player, w = this.window;
    var claimPhase = req.type === 'call' || (req.type === 'win' && !req.selfDraw && !req.robbing);
    if (claimPhase && w && w.tile === req.tile) {
      if (!w.closed) await w.done;
      if (w.asked[p]) return this._fromWindow(req);
    }
    // a claim question for someone who was not asked in the window (they
    // joined or came back after the discard) is answered by their stand-in
    if (!this.isLive(p) || claimPhase) {
      if (req.type === 'discard') await this._sleep(this.botDelayMs);
      var bot = this.isPerson(p) ? this.subs[p] : this.match.bots[p];
      return S.botAnswer(bot, this.match.game, req);
    }
    return this._ask(p, req);
  };

  Referee.prototype._checkNext = function () {
    var wn = this.waitingNext, self = this;
    if (!wn) return;
    var all = [0, 1, 2, 3].every(function (p) { return !self.isLive(p) || self.nextSeen[p] >= wn.hand; });
    if (all) { this.waitingNext = null; this.timers.clearTimeout(wn.timer); wn.resolve(); }
  };

  Referee.prototype._handOver = function () {
    var rec = this.match.hands[this.match.hands.length - 1], self = this;
    var r = Object.assign({}, rec); delete r.result;
    r.last = this.match.done;               // the match ends with this hand
    var h = { rec: r, snap: this._pendingSnap };
    this.handSnaps.push(h);
    for (var p = 0; p < 4; p++) if (this.isLive(p)) this.send(p, { t: 'hand', rec: h.rec, snap: h.snap });
    // wait until everyone here has dismissed the end-of-hand screen (or nextMs)
    return new Promise(function (res) {
      self.waitingNext = { hand: rec.hand, resolve: res, timer: null };
      self.waitingNext.timer = self.timers.setTimeout(function () { if (self.waitingNext) { self.waitingNext = null; res(); } }, self.nextMs);
      self._checkNext();
      self._flush();
    });
  };

  /** Play the match to the end. Resolves with the match summary. */
  Referee.prototype.run = async function () {
    this.started = true;
    var gen = this.match.steps(), it = gen.next(), hands = 0;
    try {
      while (!it.done && !this.stopped) {
        if (this.match.hands.length > hands) { hands = this.match.hands.length; this._flush(); await this._handOver(); }
        var req = it.value;
        if (this.claimGate) { var gate = this.claimGate; this.claimGate = null; await gate; }
        while (this.paused) await this.paused.done;
        var ans = await this._answer(req);
        if (this.window && req.type !== 'call' && !(req.type === 'win' && !req.selfDraw && !req.robbing)) this.window = null;
        it = gen.next(ans);
        if (this.window && !this._claimingNow(it)) this.window = null;
        this._flush();
      }
      if (this.match.hands.length > hands) { this._flush(); await this._handOver(); }
      this.done = true;
      this._flush();
      return it.value;
    } catch (e) {
      this.error = e;
      for (var p = 0; p < 4; p++) if (this.isLive(p)) this.send(p, { t: 'error', msg: String(e && e.message || e), fatal: true });
      throw e;
    }
  };

  /** True while the engine is still asking about the window's discard. */
  Referee.prototype._claimingNow = function (it) {
    if (it.done) return false;
    var r = it.value;
    return (r.type === 'call' || (r.type === 'win' && !r.selfDraw && !r.robbing)) && r.tile === this.window.tile;
  };

  Referee.prototype.stop = function () {
    this.stopped = true;
    // let a pending end-of-hand wait or pause finish now, without sending anything
    this.send = function () {};
    if (this.waitingNext) { var wn = this.waitingNext; this.waitingNext = null; this.timers.clearTimeout(wn.timer); wn.resolve(); }
    if (this.paused) { var ps = this.paused; this.paused = null; ps.resolve(); }
  };

  return { Referee: Referee, DEFAULT_SUB: DEFAULT_SUB };
});
