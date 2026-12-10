/*
 * HK mahjong online multiplayer: a player's side (2026-12-09).
 *
 * RemoteSession holds what the referee has told this player and looks, to
 * the page, like the single-player Session: game() returns a table built
 * from the referee's view (only this player's own tiles are real; everyone
 * else's hand is a count), match holds scores and finished hands, request()
 * is the question waiting for this player. The page draws from it the same
 * way in both modes. Answers go back to the referee with answer(); the
 * referee checks them, so nothing here has to be trusted.
 *
 * Works as a classic <script> (window.HKMJ_CLIENT) and as a Node module.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('../engine/hkmj-engine.js'), require('../ui/session.js'));
  else root.HKMJ_CLIENT = factory(root.HKMJ, root.HKMJ_SESSION);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, S) {
  'use strict';

  /** A seat at the table as the page and the coach expect it. */
  function SeatView(s) {
    this.player = s.player;
    this.seat = s.seat;
    this.melds = s.melds;
    this.flowers = s.flowers;
    this.discards = s.discards;
    this.n = s.n;
    this.counts = new Array(H.N_KINDS).fill(0);
    if (s.tiles) s.tiles.forEach(function (k) { this.counts[k]++; }, this);
  }
  SeatView.prototype.nTiles = function () { return this.n; };

  /** The table as this player sees it: enough for the page, the coach and the bots' estimates. */
  function TableView(v, rules) {
    var self = this;
    this.players = v.table.map(function (s) { return new SeatView(s); });
    this.prevailing = 27 + v.prevailing;
    this.turn = v.turnSeat;
    var left = v.wallLeft;
    this.wall = { reserve: rules.wall.dead_wall_reserve, remaining: function () { return left; }, canDraw: function () { return left > self.wall.reserve; } };
    // tiles in view: discards and open sets (a concealed kong counts, as in the engine)
    this.visible = new Array(H.N_KINDS).fill(0);
    this.players.forEach(function (p) {
      p.discards.forEach(function (k) { self.visible[k]++; });
      p.melds.forEach(function (m) {
        if (m[0] === 'chow') { for (var x = m[1]; x < m[1] + 3; x++) self.visible[x]++; }
        else self.visible[m[1]] += m[0] === 'pung' ? 3 : 4;
      });
    });
  }
  TableView.prototype.unseen = H.Game.prototype.unseen;
  TableView.prototype.remaining = function () { return this.wall.remaining(); };

  /**
   * opts: {rules (base rules), send(msg) to the referee, onUpdate(ses, msg) after each message}
   */
  function RemoteSession(opts) {
    this.baseRules = opts.rules;
    this.rules = opts.rules;
    this.sendMsg = opts.send;
    this.onUpdate = opts.onUpdate || null;
    this.remote = true;
    this.view = null;
    this.table = null;
    this.human = null;
    this.mode = null;
    this.house = null;
    this.seed = null;
    this.names = ['', '', '', ''];
    this.kinds = ['human', 'human', 'human', 'human'];
    this.botSpecs = {};
    this.log = [];
    this.lastDraw = null;
    this.lastDiscard = null;
    this.handEnd = {};
    this.acked = 0;
    this.errors = [];
    this.fatal = null;
    this.match = { scores: [0, 0, 0, 0], dealer: 0, handNo: 0, passes: 0, prevailing: 0, hands: [], endedBy: null, maxHands: 300, mode: null };
    this.replaying = false;
  }

  RemoteSession.prototype.receive = function (msg) {
    if (msg.t === 'hand') {
      if (!this.match.hands[msg.rec.hand]) {
        // the end-of-hand screen reads rec.result.winTile
        var rec = Object.assign({}, msg.rec, { result: { winTile: msg.snap.winTile } });
        this.match.hands[msg.rec.hand] = rec;
        this.handEnd[msg.rec.hand] = msg.snap;
      }
    } else if (msg.t === 'state') {
      var v = msg.view, first = this.view === null;
      this.view = v;
      if (first) {
        // a page joining a game in progress: earlier hands were played without it, so
        // only the end-of-hand screen the table is waiting on (if any) is shown
        this.acked = Math.max(0, this.match.hands.length - (v.needNext ? 1 : 0));
      }
      if (first || msg.full) {
        this.human = v.you;
        this.mode = this.match.mode = v.mode;
        this.house = v.house;
        this.rules = S.isBaseHouse(v.house, this.baseRules) ? this.baseRules : S.rulesWith(this.baseRules, v.house);
      }
      this.names = v.names;
      this.coachAllowed = !!v.coach;
      this.kinds = v.kinds;
      var bs = {};
      v.bots.forEach(function (b, p) { if (b) bs[p] = b; });
      this.botSpecs = bs;
      this.log = v.log;
      this.lastDraw = v.lastDraw;
      this.lastDiscard = v.lastDiscard;
      var m = this.match;
      m.scores = v.scores; m.dealer = v.dealer; m.handNo = v.handNo; m.passes = v.passes; m.prevailing = v.prevailing;
      if (v.summary) m.endedBy = v.summary.endedBy;
      this.table = v.table ? new TableView(v, this.rules) : null;
    } else if (msg.t === 'error') {
      if (msg.fatal) this.fatal = msg.msg;
      else this.errors.push(msg.msg);
    }
    if (this.onUpdate) this.onUpdate(this, msg);
  };

  RemoteSession.prototype.game = function () { return this.table; };
  RemoteSession.prototype.isDone = function () {
    var hs = this.match.hands, h = hs[hs.length - 1];
    return !!(this.view && this.view.done) || !!(h && h.last);
  };
  RemoteSession.prototype.seatOf = function (player) { return (player - this.match.dealer + 4) % 4; };
  RemoteSession.prototype._seatOfPlayer = function (p) {
    if (!this.table) return -1;
    for (var s = 0; s < 4; s++) if (this.table.players[s].player === p) return s;
    return -1;
  };

  /**
   * The question waiting for this player, shaped like the engine's request
   * (type discard / kong / win / call, seat, from as a seat) so the page can
   * show it as in single player. A claim question carries everything at once:
   * type 'call' with the call options, plus win: fan when the tile wins.
   * A claim that can only win is shown as type 'win'.
   */
  RemoteSession.prototype.request = function () {
    var pr = this.view && this.view.prompt;
    if (!pr || !this.table) return null;
    var seat = this._seatOfPlayer(this.human);
    var r = { id: pr.id, seat: seat, player: this.human, msLeft: pr.msLeft };
    if (pr.kind === 'claim') {
      r.from = this._seatOfPlayer(pr.from);
      r.tile = pr.tile;
      if (!pr.options.length) { r.type = 'win'; r.selfDraw = false; r.score = { fan: pr.win }; }
      else { r.type = 'call'; r.options = pr.options; r.win = pr.win; if (pr.win !== null) r.score = { fan: pr.win }; }
      r.claim = true;
    } else {
      r.type = pr.kind;
      if (pr.kind === 'kong') r.options = pr.options;
      if (pr.kind === 'win') {
        r.selfDraw = pr.selfDraw; r.tile = pr.tile; r.robbing = pr.robbing; r.score = { fan: pr.fan };
        if (pr.from !== undefined) r.from = this._seatOfPlayer(pr.from);
      }
    }
    return r;
  };
  RemoteSession.prototype.humanToAct = function () { return !!this.request(); };
  /** Players the table is waiting on (for "waiting for ..."). */
  RemoteSession.prototype.waiting = function () { return this.view ? this.view.waiting : []; };

  /**
   * Send an answer to request r. v as the page gives it: a tile, an option,
   * true / false for a win, null to pass; {discard: k} declines a kong or a
   * self-drawn win and discards k.
   */
  RemoteSession.prototype.answer = function (r, v) {
    if (r.claim) {
      if (v === true) v = 'win';
      else if (v === false) v = null;
    }
    this.sendMsg({ t: 'act', id: r.id, value: v === undefined ? null : v });
  };

  /** Pause the table's clocks, or press play to go on (games with a turn timer). */
  RemoteSession.prototype.pause = function () { this.sendMsg({ t: 'pause' }); };
  RemoteSession.prototype.play = function () { this.sendMsg({ t: 'play' }); };
  /** {by, ready: [players], need} while the game is paused, else null. */
  RemoteSession.prototype.paused = function () { return this.view && this.view.paused || null; };
  RemoteSession.prototype.canPause = function () { return !!(this.view && this.view.canPause); };

  RemoteSession.prototype.unackedHand = function () {
    return this.match.hands.length > this.acked && this.match.hands[this.acked] ? this.match.hands[this.acked] : null;
  };
  RemoteSession.prototype.ack = function () {
    if (this.match.hands.length > this.acked) {
      this.sendMsg({ t: 'next', hand: this.acked });
      this.acked++;
    }
  };

  /**
   * Wire a referee and a page in one tab (the host's own seat): messages are
   * copied, as over a network, and delivered after the current task.
   */
  function loopback(ref, player, ses) {
    var copy = function (m) { return JSON.parse(JSON.stringify(m)); };
    ses.sendMsg = function (m) { var c = copy(m); setTimeout(function () { ref.receive(player, c); }, 0); };
    return function deliver(msg) { var c = copy(msg); setTimeout(function () { ses.receive(c); }, 0); };
  }

  return { RemoteSession: RemoteSession, TableView: TableView, loopback: loopback };
});
