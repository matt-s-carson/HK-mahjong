// Scoring and How to Play popup (app/ui/rules.js, user's request 2026-12-10).
//   node app/tests/rules-card-test.js
// Every example hand is scored by the engine and must earn the item it shows;
// fan values come from the rules; house rules that are off are left out.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
global.HKMJ = H;
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const SS = require(path.join(__dirname, '..', 'ui', 'session.js'));
const RC = require(path.join(__dirname, '..', 'ui', 'rules.js'));
let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('FAIL ' + msg); } }

const ALL_ON = SS.rulesWith(RULES, { min_fan: 3, kong_fan: true, voided_suit: true, seven_pairs: true, jade_dragons: true });
const EX = RC.EXAMPLES;
// example -> item it must score (concealed, self-drawn on the last tile listed, seat South, round East)
const WANT = {
  all_chows: 'all_chows', concealed_hand: 'concealed_hand', all_pungs: 'all_pungs', half_flush: 'half_flush',
  full_flush: 'full_flush', voided_suit: 'voided_suit', seven_pairs: 'seven_pairs', mixed_terminals: 'mixed_terminals',
  small_three_dragons: 'small_three_dragons', great_three_dragons: 'great_three_dragons', small_four_winds: 'small_four_winds',
  great_four_winds: 'great_four_winds', all_concealed_pungs: 'all_concealed_pungs', jade_dragon: 'jade_dragon',
  all_honours: 'all_honours', pure_terminals: 'pure_terminals', nine_gates: 'nine_gates', thirteen_orphans: 'thirteen_orphans'
};
// Fully concealed, these would also be all concealed pungs, which can outscore
// them; they are scored with their first set shown (claimed) instead.
const SHOWN = { all_pungs: 1, great_four_winds: 1, all_honours: 1 };
Object.keys(WANT).forEach(function (key) {
  const tiles = [].concat.apply([], EX[key]);
  check(tiles.length === 14, key + ': 14 tiles, got ' + tiles.length);
  const c = new Array(34).fill(0);
  tiles.forEach(function (k) { c[k]++; });
  check(c.every(function (n) { return n <= 4; }), key + ': no more than 4 of a tile');
  const win = tiles[tiles.length - 1];
  let melds = [];
  if (SHOWN[key]) { const k0 = EX[key][0][0]; c[k0] -= 3; melds = [['pung', k0, false]]; }
  const s = H.score(c, melds, H.makeCtx(win, { selfDraw: true, seat: 1, prevailing: 27, flowers: [] }), ALL_ON);
  check(s && WANT[key] in s.items, key + ': scores ' + WANT[key] + ', got ' + (s ? JSON.stringify(s.items) : 'not a win'));
});
const fl = EX.flower_hand[0];
check(fl.length === 7 && fl.every(function (k) { return k >= 34 && k <= 41; }), 'flower hand example is seven flowers and seasons');

// fan values follow the rules
let html = RC.html(ALL_ON);
check(/class="rtab on" data-tab="scoring"/.test(html), 'opens on Scoring');
check(html.indexOf('Voided suit (house rule)') >= 0 && html.indexOf('Seven pairs (house rule)') >= 0 &&
  html.indexOf('Jade, ruby and pearl dragon') >= 0 && html.indexOf('Kongs (house rule)') >= 0, 'house rules listed when on');
check(html.indexOf('<b>Half flush</b>') >= 0 && new RegExp('Half flush</b>[\\s\\S]*?<td class="n">' + ALL_ON.standard_items.half_flush + '</td>').test(html), 'half flush fan from the rules');
check(html.indexOf('at least <b>3 fan</b>') >= 0, 'minimum fan shown');

const OFF = SS.rulesWith(RULES, { min_fan: 1, kong_fan: false, voided_suit: false, seven_pairs: false, jade_dragons: false });
html = RC.html(OFF);
check(html.indexOf('Voided suit (house rule)') < 0 && html.indexOf('Seven pairs (house rule)') < 0 &&
  html.indexOf('Jade, ruby and pearl dragon') < 0 && html.indexOf('Kongs (house rule)') < 0, 'house rules left out when off');
check(html.indexOf('at least <b>1 fan</b>') >= 0 && html.indexOf('(house rule; the standard minimum is 3)') >= 0, '1-fan minimum shown as a house rule');
check(html.indexOf('pays nothing.</p>') < 0 || html.indexOf('a win below') < 0, 'no "pays nothing" note now that 1 and 2 fan have points');
check(/<th class="n">1<\/th><th class="n">2<\/th>/.test(html) && /<td class="n">2<\/td><td class="n">4<\/td>/.test(html), 'at a 1-fan minimum, 1 fan pays 2 and 2 fan pays 4');
check(!/<th class="n">1<\/th>/.test(RC.html(ALL_ON)), 'at the standard 3-fan minimum the table starts at 3 fan');

html = RC.html(ALL_ON, 'howto');
check(/class="rtab on" data-tab="howto"/.test(html), 'How to Play tab selectable');
['The tiles', 'Claiming a discard', 'Kongs', 'The end of a hand', 'Rounds'].forEach(function (h) {
  check(html.indexOf('<h3>' + h + '</h3>') >= 0, 'how to play has ' + h);
});
check(html.indexOf('only from the player on your left') >= 0, 'chow from the left only');
check(html.indexOf('only 14 tiles are left') >= 0, 'wall game at the reserve');

console.log('rules-card-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
