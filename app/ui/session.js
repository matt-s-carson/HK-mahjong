/*
 * HK mahjong play session: one human seat against three bots (milestone 3).
 *
 * Wraps HKMJ.Match so an interface can step through it one request at a
 * time, and makes the game in progress saveable. A generator cannot be
 * serialised, so a save holds only the match settings plus every answer the
 * human gave; restoring rebuilds the match from the same seed and replays
 * those answers. Walls and bots are seeded, so the replay lands on exactly the
 * same position.
 *
 * Works as a classic <script> (sets window.HKMJ_SESSION) and as a Node module.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('../engine/hkmj-engine.js'));
  else root.HKMJ_SESSION = factory(root.HKMJ);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H) {
  'use strict';

  var SAVE_VERSION = 1;

  /** Seat placeholder for the human: the interface answers its requests. */
  var HUMAN_SEAT = {
    type: 'human',
    decideDiscard: function () { throw new Error('the human seat is answered by the interface'); },
    decideCall: function () { throw new Error('the human seat is answered by the interface'); },
    decideKong: function () { throw new Error('the human seat is answered by the interface'); },
    decideWin: function () { throw new Error('the human seat is answered by the interface'); }
  };

  function botAnswer(bot, game, req) {
    switch (req.type) {
      case 'discard': return bot.decideDiscard(game, req.seat);
      case 'call': return bot.decideCall(game, req.seat, req.tile, req.options);
      case 'kong': return bot.decideKong(game, req.seat, req.options);
      case 'win': return bot.decideWin(game, req.seat, req.score);
    }
    throw new Error('unknown request ' + req.type);
  }

  function copyMelds(melds) { return melds.map(function (m) { return m.slice(); }); }

  // ------------------------------------------------------------ house rules
  /*
   * Table options the player picks in the loader (added 2026-12-08):
   *   min_fan       1, 2 or 3 (the base rules use 3)
   *   kong_fan      a flat +1 fan per kong on top of normal scoring
   *   voided_suit, seven_pairs, jade_dragons   the optional scoring rules
   * A game's rules are the base rules with these applied (rulesWith). Saves
   * record them; a save without them used the base rules.
   */
  var HOUSE_KEYS = ['min_fan', 'kong_fan', 'voided_suit', 'seven_pairs', 'jade_dragons'];
  /** The winner's concealed tiles (winning tile included) split into the sets
   *  that make the hand, in suit order with the pair last (2026-12-09, user's
   *  request: the winning tile sits inside the set it completes). Returns
   *  [[kind, ...], ...] and the index of the group holding the winning tile,
   *  or null when the tiles do not split (then the caller lists them sorted). */
  function winGroups(tiles, win, rec) {
    var c = new Array(34).fill(0);
    tiles.forEach(function (k) { if (k < 34) c[k]++; });
    var groups = null, shape = rec.shape || '';
    if (shape === 'seven_pairs') {
      groups = [];
      for (var k = 0; k < 34; k++) for (var n = c[k]; n >= 2; n -= 2) groups.push([k, k]);
    } else if (shape.indexOf('orphans') >= 0) {
      return null;
    } else {
      var ds = H.decompositions(c);
      if (!ds.length) return null;
      // several splits (e.g. 111 222 333 as pungs or chows): show the one the
      // fan list describes
      var items = rec.items || {}, count = function (d, t) { return d[1].filter(function (s) { return s[0] === t; }).length; };
      var want = items.all_pungs ? 'pung' : items.all_chows || items.common_hand ? 'chow' : null;
      if (want) ds.sort(function (a, b) { return count(b, want) - count(a, want); });
      var d = ds[0];
      groups = d[1].slice().sort(function (a, b) { return a[1] - b[1]; }).map(function (s) {
        return s[0] === 'chow' ? [s[1], s[1] + 1, s[1] + 2] : [s[1], s[1], s[1]];
      });
      groups.push([d[0], d[0]]);
    }
    var at = -1;
    if (win !== null) for (var g = 0; g < groups.length && at < 0; g++) if (groups[g].indexOf(win) >= 0) at = g;
    return { groups: groups, at: at };
  }

  function houseOf(rules) {
    var hr = rules.house_rules;
    return { min_fan: rules.table.min_fan, kong_fan: !!(hr.kong_fan && hr.kong_fan.enabled),
      voided_suit: !!hr.voided_suit.enabled, seven_pairs: !!hr.seven_pairs.enabled,
      jade_dragons: !!hr.jade_dragons.enabled };
  }
  function normHouse(house, base) {
    var d = houseOf(base), out = {};
    HOUSE_KEYS.forEach(function (k) { out[k] = house && house[k] !== undefined ? house[k] : d[k]; });
    out.min_fan = Math.max(1, Math.min(3, Math.round(+out.min_fan) || d.min_fan));
    ['kong_fan', 'voided_suit', 'seven_pairs', 'jade_dragons'].forEach(function (k) { out[k] = !!out[k]; });
    return out;
  }
  /** The base rules with house options applied (a new object; base untouched). */
  function rulesWith(base, house) {
    var h = normHouse(house, base);
    var r = JSON.parse(JSON.stringify(base));
    r.table.min_fan = h.min_fan;
    r.house_rules.kong_fan = { enabled: h.kong_fan, fan: 1 };
    r.house_rules.voided_suit.enabled = h.voided_suit;
    r.house_rules.seven_pairs.enabled = h.seven_pairs;
    r.house_rules.jade_dragons.enabled = h.jade_dragons;
    return r;
  }
  /** True when these options are the base rules' own (the ones the bot tables were fitted for). */
  function isBaseHouse(house, base) {
    var h = normHouse(house, base), d = houseOf(base);
    return HOUSE_KEYS.every(function (k) { return h[k] === d[k]; });
  }

  /**
   * opts: {rules, mode: 'quick'|'wind_round'|'full', seed, human: 0..3 (physical
   *        player), bots: {player: {type, difficulty}} for the three other players,
   *        answers (for a restore), acked, settings, checkInvariants}
   */
  function Session(opts) {
    var self = this;
    // opts.rules are the base rules; opts.house the player's table options
    this.baseRules = opts.rules;
    this.house = normHouse(opts.house, opts.rules);
    this.rules = isBaseHouse(this.house, opts.rules) ? opts.rules : rulesWith(opts.rules, this.house);
    this.mode = opts.mode;
    this.seed = String(opts.seed);
    this.human = opts.human || 0;
    this.botSpecs = {};
    var players = [];
    for (var p = 0; p < 4; p++) {
      if (p === this.human) { players.push(HUMAN_SEAT); continue; }
      var sp = opts.bots[p];
      this.botSpecs[p] = { type: sp.type, difficulty: sp.difficulty };
      players.push({ type: sp.type, difficulty: sp.difficulty });
    }
    this.settings = opts.settings || {};
    this.acked = opts.acked || 0;          // finished hands the player has seen the end-of-hand screen for
    this.answers = [];                     // every answer the human gave, in order
    this.events = [];                      // events since the interface last took them
    this.log = [];                         // recent events, newest last
    this.lastDraw = null;                  // the human's latest drawn tile, until they discard or claim
    this.lastDiscard = null;               // {player, tile} of the latest discard still on the table
    this.handEnd = {};                     // hand number -> snapshot of the final position
    this.replaying = false;
    this.match = new H.Match({
      rules: this.rules, mode: this.mode, seed: this.seed, players: players,
      checkInvariants: !!opts.checkInvariants,
      onEvent: function (type, data, game) { self._onEvent(type, data, game); }
    });
    this.gen = this.match.steps();
    this.it = this.gen.next();
    this.summary = this.it.done ? this.it.value : null;
  }

  Session.prototype._phys = function (game, seat) { return game.players[seat].player; };

  Session.prototype._onEvent = function (type, data, game) {
    var ev = { type: type, hand: this.match.handNo };
    if (type === 'deal') {
      this.lastDraw = null;
      this.lastDiscard = null;
    } else if (type === 'draw' || type === 'flower') {
      ev.player = this._phys(game, data.seat);
      ev.tile = data.tile;
      ev.replacement = !!data.replacement;
      if (type === 'draw' && ev.player === this.human) this.lastDraw = data.tile;
    } else if (type === 'discard') {
      ev.player = this._phys(game, data.seat);
      ev.tile = data.tile;
      if (ev.player === this.human) this.lastDraw = null;
      this.lastDiscard = { player: ev.player, tile: data.tile };
    } else if (type === 'claim') {
      ev.player = this._phys(game, data.seat);
      ev.from = this._phys(game, data.from);
      ev.claim = typeof data.type === 'string' ? data.type : data.type[0];
      ev.low = typeof data.type === 'string' ? null : data.type[1];
      ev.tile = data.tile;
      if (ev.player === this.human) this.lastDraw = null;
      this.lastDiscard = null;
    } else if (type === 'kong') {
      ev.player = this._phys(game, data.seat);
      ev.kind = data.kind;
      ev.tile = data.tile;
      if (ev.player === this.human) this.lastDraw = null;
    } else if (type === 'win' || type === 'wall') {
      this.handEnd[this.match.handNo] = this._snapshot(game, data);
      if (type === 'win') {
        ev.player = this._phys(game, data.winner);
        ev.from = data.loser === null ? null : this._phys(game, data.loser);
        ev.selfDraw = data.selfDraw;
        ev.tile = data.winTile;
      }
    }
    this.events.push(ev);
    if (type !== 'draw' && type !== 'deal') {
      this.log.push(ev);
      if (this.log.length > 40) this.log.shift();
    }
  };

  /** The final position of a hand, for the end-of-hand screen. */
  Session.prototype._snapshot = function (game, r) {
    var self = this;
    var seats = game.players.map(function (p) {
      return { player: p.player, seat: p.seat, tiles: H.tilesOf(p.counts), melds: copyMelds(p.melds),
        flowers: p.flowers.slice(), discards: p.discards.slice() };
    });
    var snap = {
      outcome: r.outcome, prevailing: game.prevailing - 27, dealer: this.match.dealer,
      seats: seats, wallLeft: game.wall.remaining(),
      winner: null, loser: null, selfDraw: r.selfDraw, winTile: r.winTile,
      fan: r.score ? r.score.fan : null, items: r.score ? Object.assign({}, r.score.items) : null,
      shape: r.score ? r.score.shape : null
    };
    if (r.outcome === 'win') {
      snap.winner = self._phys(game, r.winner);
      snap.loser = r.loser === null ? null : self._phys(game, r.loser);
    }
    return snap;
  };

  /** The request waiting for an answer, or null when the match is over. */
  Session.prototype.request = function () { return this.it.done ? null : this.it.value; };
  Session.prototype.isDone = function () { return this.it.done; };
  Session.prototype.humanToAct = function () { var r = this.request(); return !!r && r.player === this.human; };
  Session.prototype.game = function () { return this.match.game; };

  Session.prototype._advance = function (ans) {
    this.it = this.gen.next(ans);
    if (this.it.done) this.summary = this.it.value;
  };

  /** Answer the pending bot request. Returns the events it caused. */
  Session.prototype.stepBot = function () {
    var req = this.request();
    if (!req) throw new Error('the match is over');
    if (req.player === this.human) throw new Error('it is the human\'s turn');
    this._advance(botAnswer(this.match.bots[req.player], this.match.game, req));
    return this.takeEvents();
  };

  /** Answer the pending human request (recorded for the save). */
  Session.prototype.answerHuman = function (ans) {
    var req = this.request();
    if (!req || req.player !== this.human) throw new Error('no human request is pending');
    if (ans === undefined) ans = null;
    this.answers.push(ans);
    this._advance(ans);
    return this.takeEvents();
  };

  Session.prototype.takeEvents = function () { var e = this.events; this.events = []; return e; };

  /** Finished hands whose end-of-hand screen has not been shown yet. */
  Session.prototype.unackedHand = function () {
    return this.match.hands.length > this.acked ? this.match.hands[this.acked] : null;
  };
  Session.prototype.ack = function () { if (this.match.hands.length > this.acked) this.acked++; };

  /** Seat (0 = East) of a physical player in the current hand. */
  Session.prototype.seatOf = function (player) { return (player - this.match.dealer + 4) % 4; };

  Session.prototype.toSave = function () {
    return {
      v: SAVE_VERSION, rulesSource: this.baseRules._source || null, house: this.house,
      mode: this.mode, seed: this.seed, human: this.human, bots: this.botSpecs,
      answers: this.answers.slice(), acked: this.acked, settings: this.settings,
      // for the "continue" summary and a sanity check after the replay
      handNo: this.match.handNo, scores: this.match.scores.slice(), savedAt: Date.now()
    };
  };

  /**
   * Rebuild a session from a save by replaying it. Synchronous; for the page,
   * use restoreAsync so the browser can paint while it runs.
   */
  function restore(save, rules) {
    var s = beginRestore(save, rules);
    while (!s.restoreStep(1000)) { /* keep going */ }
    return s;
  }

  function beginRestore(save, rules) {
    if (!save || save.v !== SAVE_VERSION) throw new Error('this save was made by another version of the app');
    if (save.rulesSource && rules._source && save.rulesSource.sha256_12 !== rules._source.sha256_12)
      throw new Error('the rules have changed since this game was saved');
    var s = new Session({ rules: rules, house: save.house, mode: save.mode, seed: save.seed, human: save.human, bots: save.bots,
      settings: save.settings });
    s._pending = save.answers.slice();
    s._pendingAt = 0;
    s._save = save;
    s.replaying = true;
    return s;
  }

  /** Replay up to n requests. Returns true when the replay is complete. */
  Session.prototype.restoreStep = function (n) {
    if (!this.replaying) return true;
    for (var i = 0; i < n; i++) {
      if (this._pendingAt >= this._pending.length) {
        // the replay stops on the human's next request (or at the end of the match)
        if (this.it.done || this.request().player === this.human) return this._finishRestore();
        this._advance(botAnswer(this.match.bots[this.request().player], this.match.game, this.request()));
        continue;
      }
      var req = this.request();
      if (!req) throw new Error('the saved game ended early during the replay');
      if (req.player === this.human) {
        var a = this._pending[this._pendingAt++];
        this.answers.push(a);
        this._advance(a);
      } else {
        this._advance(botAnswer(this.match.bots[req.player], this.match.game, req));
      }
    }
    return false;
  };

  Session.prototype._finishRestore = function () {
    var save = this._save;
    this.replaying = false;
    this.events = [];
    this.acked = Math.min(save.acked || 0, this.match.hands.length);
    delete this._pending; delete this._save;
    // The replay runs on past the save point through bot moves (possibly the end
    // of a hand) to the human's next request, so check the hands up to the save point.
    if (save.handNo !== undefined) {
      if (this.match.handNo < save.handNo) throw new Error('the replay reached hand ' + (this.match.handNo + 1) + ', the save says ' + (save.handNo + 1));
      if (save.scores) {
        var sc = [0, 0, 0, 0];
        this.match.hands.slice(0, save.handNo).forEach(function (h) { for (var p = 0; p < 4; p++) sc[p] += h.net[p]; });
        if (sc.join() !== save.scores.join()) throw new Error('the replayed scores differ from the save');
      }
    }
    return true;
  };

  return {
    Session: Session, restore: restore, beginRestore: beginRestore, botAnswer: botAnswer,
    SAVE_VERSION: SAVE_VERSION, HUMAN_SEAT: HUMAN_SEAT,
    HOUSE_KEYS: HOUSE_KEYS, houseOf: houseOf, normHouse: normHouse, winGroups: winGroups, rulesWith: rulesWith, isBaseHouse: isBaseHouse
  };
});
