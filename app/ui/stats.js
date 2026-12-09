/*
 * Lifetime stats (milestone 4). Pure functions on a plain object; the page
 * keeps it in browser storage. Every hand is counted once: the stats remember
 * how many hands of each recent game they have already counted, so a restored
 * game or a reloaded page never double counts.
 *
 * Works as a classic <script> (window.HKMJ_STATS) and as a Node module.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.HKMJ_STATS = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = 1, KEEP_GAMES = 30;

  var ITEM_NAMES = {
    concealed_hand: 'Concealed hand', all_chows: 'All chows', dragon_pung: 'Dragon pung',
    great_three_dragons: 'Great three dragons', small_three_dragons: 'Small three dragons',
    small_four_winds: 'Small four winds', great_four_winds: 'Great four winds',
    seat_wind_pung: 'Seat wind pung', prevailing_wind_pung: 'Round wind pung',
    mixed_terminals: 'Mixed terminals', all_pungs: 'All pungs', all_concealed_pungs: 'All concealed pungs',
    half_flush: 'Half flush', full_flush: 'Full flush', voided_suit: 'Voided suit (house rule)',
    self_draw: 'Self-draw', win_on_kong: 'Win on a kong replacement', double_kong_win: 'Win on a double kong',
    robbing_kong: 'Robbing the kong', last_tile: 'Last tile', no_flowers: 'No flowers', kongs: 'Kongs (house rule)',
    seat_flower_0: 'Seat flower', seat_flower_1: 'Seat season',
    full_flower_set_0: 'All four flowers', full_flower_set_1: 'All four seasons',
    seven_pairs: 'Seven pairs (house rule)', flower_hand: 'Flower hand (seven flowers)', big_flower_hand: 'All eight flowers',
    all_honours: 'All honours', pure_terminals: 'Pure terminals', nine_gates: 'Nine gates',
    thirteen_orphans: 'Thirteen orphans', all_kongs: 'All kongs', heavenly_hand: 'Heavenly hand',
    earthly_hand: 'Earthly hand', human_hand: 'Human hand',
    jade_dragon: 'Jade dragon (house rule)', ruby_dragon: 'Ruby dragon (house rule)', pearl_dragon: 'Pearl dragon (house rule)'
  };

  /** Items that name the kind of hand, most telling first. */
  var PATTERNS = ['thirteen_orphans', 'nine_gates', 'heavenly_hand', 'earthly_hand', 'human_hand', 'all_kongs', 'all_honours',
    'pure_terminals', 'great_four_winds', 'small_four_winds', 'great_three_dragons', 'small_three_dragons',
    'jade_dragon', 'ruby_dragon', 'pearl_dragon', 'big_flower_hand', 'flower_hand', 'seven_pairs', 'full_flush', 'half_flush',
    'all_concealed_pungs', 'all_pungs', 'mixed_terminals', 'all_chows', 'voided_suit'];
  var SHORT = { seven_pairs: 'Seven pairs', voided_suit: 'Voided suit', jade_dragon: 'Jade dragon', ruby_dragon: 'Ruby dragon',
    pearl_dragon: 'Pearl dragon', flower_hand: 'Flower hand' };

  /** A short label for a winning hand, e.g. 'Half flush + All pungs' or 'Value pungs'. */
  function handLabel(items) {
    items = items || {};
    var found = PATTERNS.filter(function (k) { return items[k]; }).slice(0, 2).map(function (k) { return SHORT[k] || ITEM_NAMES[k]; });
    if (found.length) return found.join(' + ');
    if (items.dragon_pung || items.seat_wind_pung || items.prevailing_wind_pung) return 'Dragon or wind pungs';
    if (items.concealed_hand) return 'Concealed hand';
    return 'Other';
  }

  function empty() {
    return {
      v: VERSION, since: Date.now(),
      gamesStarted: 0, gamesFinished: 0, gamePoints: 0, places: [0, 0, 0, 0], byMode: {},
      hands: 0, wins: 0, selfDraws: 0, dealIns: 0, wallGames: 0, handPoints: 0, winFan: 0, winPoints: 0,
      handTypes: {}, best: null, seen: {}
    };
  }

  function normalise(s) {
    if (!s || s.v !== VERSION) return empty();
    var e = empty();
    Object.keys(e).forEach(function (k) { if (s[k] === undefined) s[k] = e[k]; });
    return s;
  }

  function track(s, gameId) {
    var g = s.seen[gameId];
    if (!g) {
      g = s.seen[gameId] = { hands: 0, started: false, finished: false, at: Date.now() };
      var ids = Object.keys(s.seen);
      if (ids.length > KEEP_GAMES) {
        ids.sort(function (a, b) { return s.seen[a].at - s.seen[b].at; });
        ids.slice(0, ids.length - KEEP_GAMES).forEach(function (id) { delete s.seen[id]; });
      }
    }
    g.at = Date.now();
    return g;
  }

  function gameStarted(s, gameId, mode) {
    var g = track(s, gameId);
    if (g.started) return false;
    g.started = true;
    s.gamesStarted++;
    var m = s.byMode[mode] || (s.byMode[mode] = { started: 0, finished: 0, points: 0 });
    m.started++;
    return true;
  }

  /**
   * Count hand `index` of a game for the human (physical player `me`).
   * rec: the match's hand record {outcome, winner, loser, selfDraw, fan, items, net}.
   * Returns false when it was already counted.
   */
  function handPlayed(s, gameId, index, rec, me) {
    var g = track(s, gameId);
    if (index < g.hands) return false;
    g.hands = index + 1;
    s.hands++;
    s.handPoints += rec.net[me];
    if (rec.outcome !== 'win') { s.wallGames++; return true; }
    if (rec.winner === me) {
      s.wins++;
      if (rec.selfDraw) s.selfDraws++;
      s.winFan += rec.fan;
      s.winPoints += rec.net[me];
      var label = handLabel(rec.items);
      s.handTypes[label] = (s.handTypes[label] || 0) + 1;
      if (!s.best || rec.fan > s.best.fan || (rec.fan === s.best.fan && rec.net[me] > s.best.points))
        s.best = { fan: rec.fan, points: rec.net[me], label: label, at: Date.now() };
    } else if (rec.loser === me && !rec.selfDraw) s.dealIns++;
    return true;
  }

  /** Count a finished game. place: 1-4 (ties share the better place). */
  function gameFinished(s, gameId, mode, finalScore, place) {
    var g = track(s, gameId);
    if (g.finished) return false;
    g.finished = true;
    if (!g.started) gameStarted(s, gameId, mode);
    s.gamesFinished++;
    s.gamePoints += finalScore;
    s.places[place - 1]++;
    var m = s.byMode[mode] || (s.byMode[mode] = { started: 0, finished: 0, points: 0 });
    m.finished++;
    m.points += finalScore;
    return true;
  }

  /** Derived figures for display. */
  function summary(s) {
    var types = Object.keys(s.handTypes).map(function (k) { return { label: k, n: s.handTypes[k] }; })
      .sort(function (a, b) { return b.n - a.n || (a.label < b.label ? -1 : 1); });
    return {
      gamesStarted: s.gamesStarted, gamesFinished: s.gamesFinished, hands: s.hands, wins: s.wins,
      winRate: s.hands ? s.wins / s.hands : null,
      selfDrawShare: s.wins ? s.selfDraws / s.wins : null,
      dealIns: s.dealIns, dealInRate: s.hands ? s.dealIns / s.hands : null,
      wallGames: s.wallGames,
      pointsPerGame: s.gamesFinished ? s.gamePoints / s.gamesFinished : null,
      pointsPerHand: s.hands ? s.handPoints / s.hands : null,
      avgWinFan: s.wins ? s.winFan / s.wins : null,
      avgWinPoints: s.wins ? s.winPoints / s.wins : null,
      places: s.places.slice(), best: s.best, topHands: types, byMode: s.byMode, since: s.since
    };
  }

  return { VERSION: VERSION, ITEM_NAMES: ITEM_NAMES, handLabel: handLabel, empty: empty, normalise: normalise,
    gameStarted: gameStarted, handPlayed: handPlayed, gameFinished: gameFinished, summary: summary };
});
