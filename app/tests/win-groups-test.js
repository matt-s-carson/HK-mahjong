// End-of-hand winning hand grouped by sets (2026-12-09): node app/tests/win-groups-test.js
//   The winner's concealed tiles are shown split into the sets that make the
//   hand, in suit order with the pair last, and the highlighted winning tile
//   sits inside the set it completes.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }
const J = JSON.stringify;

{ // chows and a pung, winning on 6 Characters in the middle of 5-6-7
  const tiles = [0, 1, 2, 4, 5, 6, 12, 13, 14, 31, 31, 31, 8, 8];
  const g = S.winGroups(tiles, 5, { shape: 'standard', items: {} });
  check(J(g.groups) === J([[0, 1, 2], [4, 5, 6], [12, 13, 14], [31, 31, 31], [8, 8]]), 'sets in suit order, pair last: ' + J(g.groups));
  check(g.at === 1, 'the winning 6 Characters sits in 5-6-7 Characters, group ' + g.at);
}
{ // 1-1-1 2-2-2 3-3-3: all pungs when the fan list says so, chows otherwise
  const tiles = [0, 0, 0, 1, 1, 1, 2, 2, 2, 20, 20, 20, 9, 9];
  const p = S.winGroups(tiles, 1, { shape: 'standard', items: { all_pungs: 3 } });
  check(J(p.groups.slice(0, 3)) === J([[0, 0, 0], [1, 1, 1], [2, 2, 2]]), 'all pungs shows pungs: ' + J(p.groups));
  const c = S.winGroups([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 4, 5, 9, 9], 1, { shape: 'standard', items: { all_chows: 1 } });
  check(c.groups.filter((x) => x[0] !== x[1]).length === 4, 'all chows shows chows: ' + J(c.groups));
}
{ // winning on the pair
  const g = S.winGroups([0, 1, 2, 3, 4, 5, 6, 7, 8, 27, 27, 27, 33, 33], 33, { shape: 'standard', items: {} });
  check(g.at === g.groups.length - 1 && J(g.groups[g.at]) === J([33, 33]), 'winning on the pair highlights the pair');
}
{ // seven pairs: one pair per group
  const g = S.winGroups([0, 0, 4, 4, 10, 10, 14, 14, 20, 20, 27, 27, 31, 31], 31, { shape: 'seven_pairs', items: { seven_pairs: 4 } });
  check(g.groups.length === 7 && g.groups.every((x) => x.length === 2 && x[0] === x[1]) && J(g.groups[g.at]) === J([31, 31]), 'seven pairs as pairs: ' + J(g.groups));
}
{ // thirteen orphans: no split (the page lists them sorted)
  check(S.winGroups([0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33, 33], 33, { shape: 'limit_orphans', items: {} }) === null, 'thirteen orphans is not split');
}
{ // exposed melds are not part of the concealed tiles: 2 sets + pair after a pung and a chow
  const g = S.winGroups([4, 5, 6, 22, 22, 22, 9, 9], 22, { shape: 'standard', items: {} });
  check(J(g.groups) === J([[4, 5, 6], [22, 22, 22], [9, 9]]) && g.at === 1, 'concealed part with melds out: ' + J(g.groups));
}
{ // every real winning hand from a few quick games splits, with the winning tile placed
  let n = 0;
  for (let i = 0; i < 40; i++) {
    const m = new H.Match({ rules: RULES, mode: 'quick', seed: 'wg' + i, players: [0, 1, 2, 3].map(() => ({ type: 'ev', difficulty: 1 })) });
    m.play();
    const rec = m.hands[0];
    if (rec.outcome !== 'win' || rec.result.winTile === null || rec.result.winTile >= 34) continue;
    const p = m.game.players[rec.winner];
    const tiles = [];
    p.counts.forEach((c, k) => { for (let j = 0; j < c; j++) tiles.push(k); });
    if (!rec.selfDraw && tiles.length % 3 === 1) tiles.push(rec.result.winTile);
    const g = S.winGroups(tiles, rec.result.winTile, rec);
    if (rec.shape && rec.shape.indexOf('orphans') >= 0) { check(g === null, 'orphans not split'); continue; }
    n++;
    check(g && g.at >= 0 && g.groups.reduce((a, x) => a + x.length, 0) === tiles.length,
      'seed wg' + i + ': winning hand ' + J(tiles) + ' splits with the winning tile placed, got ' + J(g));
  }
  check(n >= 10, 'enough winning hands checked: ' + n);
}

console.log(`win-groups-test: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
