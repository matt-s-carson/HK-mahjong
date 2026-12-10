// "Fan from extras" counter (app/ui/app.js extrasFan, user's request 2026-12-08).
//   node app/tests/fan-extras-test.js
'use strict';
const fs = require('fs');
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const T = { name: (k) => ['East', 'South', 'West', 'North', 'Red', 'Green', 'White'][k - 27] || String(k) };
const src = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
const a = src.indexOf('  function extrasFan'), b = src.indexOf('  function extrasHtml');
const extrasFan = new Function('H', 'RULES', 'RULES_FLOWERS', 'T', src.slice(a, b) + '; return extrasFan;')(H, RULES, true, T);
let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('FAIL ' + msg); } }
const none = new Array(34).fill(0);
const labels = (x) => x.parts.map((p) => p[0] + ' +' + p[1] + (p[2] ? ' (' + p[2] + ')' : '')).join(', ');

let c = none.slice(); c[32] = 3;
let x = extrasFan({ seat: 2, flowers: [], melds: [['pung', 31, false], ['pung', 29, false], ['chow', 0, false]], counts: c }, { prevailing: 27 });
check(x.total === 4, 'West seat, no flowers, Red and West pungs out, Green triplet in hand: 4, got ' + x.total + ' [' + labels(x) + ']');
check(labels(x) === 'No flowers +1 (so far), Red pung +1, West pung (seat wind) +1, Green pung +1 (in hand)', 'labels: ' + labels(x));

x = extrasFan({ seat: 0, flowers: [34, 38, 36], melds: [['kong', 27, true]], counts: none }, { prevailing: 27 });
check(x.total === 4, 'East seat in the East round: seat flower, seat season, East kong twice (seat and round): 4, got ' + x.total + ' [' + labels(x) + ']');

x = extrasFan({ seat: 1, flowers: [34, 35, 36, 37], melds: [['pung', 30, false]], counts: none }, { prevailing: 27 });
check(x.total === 2, 'all four flowers count 2 (not the seat flower too); North is no one\'s wind here: got ' + x.total + ' [' + labels(x) + ']');

x = extrasFan({ seat: 3, flowers: [35], melds: [], counts: none }, { prevailing: 28 });
check(x.total === 1 && labels(x) === 'Concealed hand +1 (if no sets are claimed)', 'an off-seat flower scores nothing; a concealed hand shows its 1 fan, got ' + labels(x));

// user's screenshot 2026-12-10: White pung and 6-Dots kong out, 5-9 Bamboo and
// two West in hand, three off-seat flowers: 2 from extras plus the missing suit
// = 3, and a 4 or 7 Bamboo off a discard is a legal 3-fan win
{
  const R3 = JSON.parse(JSON.stringify(RULES));
  R3.house_rules.kong_fan = { enabled: true, fan: 1 };
  R3.house_rules.voided_suit.enabled = true; R3.table.min_fan = 3;
  const f3 = new Function('H', 'RULES', 'RULES_FLOWERS', 'T', src.slice(a, b) + '; return extrasFan;')(H, R3, true, T);
  const c3 = none.slice(); [22, 23, 24, 25, 26, 29, 29].forEach((k) => { c3[k]++; });
  const melds = [['pung', 33, false], ['kong', 13, false]], flowers = [35, 39, 40];
  x = f3({ seat: 0, flowers, melds, counts: c3 }, { prevailing: 27 });
  check(x.total === 3 && /Missing suit \+1/.test(labels(x)), 'screenshot hand: bar shows 3 with the missing suit, got ' + x.total + ' [' + labels(x) + ']');
  for (const t of [21, 24]) {
    c3[t]++;
    const s = H.score(c3, melds, H.makeCtx(t, { selfDraw: false, seat: 0, prevailing: 27, flowers }), R3);
    c3[t]--;
    check(s && s.fan === 3 && s.items.voided_suit === 1 && H.isLegalWin(s, R3), `screenshot hand wins on ${t} off a discard at 3 fan, got ${s && s.fan} ${s && JSON.stringify(s.items)}`);
  }
  // the game offers that win on a discard from every seat, not only the
  // player on the left who could also chow it (user, 2026-12-10)
  require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
  const spec = { type: 'ev', difficulty: 0 };
  const m = new H.Match({ rules: R3, mode: 'quick', seed: 'fx', players: [spec, spec, spec, spec] });
  m.steps().next();
  const g = m.game, me = g.players[0];
  me.counts = c3.slice(); me.melds = melds.map((x) => x.slice()); me.flowers = flowers.slice(); me.seat = 0;
  g._refreshWaits(me);
  let offers = 0;
  for (let from = 1; from < 4; from++) for (const t of [21, 24]) {
    const o = g.claimOptions(from, t, false).find((x) => x.seat === 0);
    if (o && o.win && o.win.fan === 3) offers++;
  }
  check(offers === 6, `screenshot hand: the 3-fan win on 4 or 7 Bamboo is offered from all three seats (${offers}/6)`);
}

// kong house rule on: +1 per kong on top (East kong, East seat, East round = 3)
{
  const R2 = JSON.parse(JSON.stringify(RULES));
  R2.house_rules.kong_fan = { enabled: true, fan: 1 };
  const f2 = new Function('H', 'RULES', 'RULES_FLOWERS', 'T', src.slice(a, b) + '; return extrasFan;')(H, R2, true, T);
  x = f2({ seat: 0, flowers: [35], melds: [['kong', 27, false]], counts: none }, { prevailing: 27 });
  check(x.total === 3, 'kong rule on: East kong as East seat in the East round is 3, got ' + x.total + ' [' + labels(x) + ']');
  x = extrasFan({ seat: 0, flowers: [35], melds: [['kong', 27, false]], counts: none }, { prevailing: 27 });
  check(x.total === 2, 'kong rule off (default): the same East kong is 2, got ' + x.total);
  // scoring: the engine adds the same bonus to a won hand
  const c2 = new Array(34).fill(0);
  [0, 1, 2, 9, 10, 11, 18, 19, 20, 4].forEach((k) => { c2[k]++; }); c2[4]++;
  const ctx = H.makeCtx(4, { seat: 0, prevailing: 27, flowers: [35] });
  if (ctx) {
    const s1 = H.score(c2, [['kong', 27, false]], ctx, RULES), s2 = H.score(c2, [['kong', 27, false]], ctx, R2);
    check(s1 && s2 && s2.fan === s1.fan + 1 && s2.items.kongs === 1, `scoring: kong rule adds 1 fan (${s1 && s1.fan} -> ${s2 && s2.fan})`);
  }
}
console.log(`fan-extras-test: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
