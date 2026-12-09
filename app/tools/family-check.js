// Is a target family rated too high? (2026-12-08, Jade gap in hand 21)
// From blend-data.js records: for decisions whose EV-best target is in the
// family, predicted chance (target alone and any-target blend) vs the share
// of hands won, by stage and by distance.
//
//   node app/tools/family-check.js <family> <files...>
'use strict';
const fs = require('fs');
const path = require('path');
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const est = B.modelsFor(RULES).ev;
const [fam, ...files] = process.argv.slice(2);
const rs = [];
for (const f of files) for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
  if (!l) continue;
  const r = JSON.parse(l);
  if (!r.x.length || r.x[0][4] !== fam) continue;
  const x0 = r.x[0];
  rs.push({ t: r.t, d: x0[3], p: x0[1], name: x0[5],
    any: est.anyTarget(x0[1], B.blendGroup(x0[5], x0[4]), r.x.slice(1).map((y) => [y[1], B.blendGroup(y[5], y[4])]), r.t), won: r.won });
}
function line(name, xs) {
  if (xs.length < 30) return;
  const m = (f) => xs.reduce((a, r) => a + f(r), 0) / xs.length;
  const w = m((r) => r.won), se = Math.sqrt(Math.max(w * (1 - w), 1e-4) / xs.length);
  console.log(`${name.padEnd(22)} n ${String(xs.length).padStart(6)}  alone ${(100 * m((r) => r.p)).toFixed(1).padStart(5)}%  any ${(100 * m((r) => r.any)).toFixed(1).padStart(5)}%  won ${(100 * w).toFixed(1).padStart(5)}% ± ${(196 * se).toFixed(1)}`);
}
console.log(`EV-best target in family ${fam}`);
line('all', rs);
for (const [a, b] of [[0, 4], [5, 8], [9, 12], [13, 99]]) line(`turns left ${a}-${b}`, rs.filter((r) => r.t >= a && r.t <= b));
for (let d = 0; d <= 5; d++) line(`${d} away`, rs.filter((r) => r.d === d));
for (const [a, b] of [[0, 0.1], [0.1, 0.2], [0.2, 0.3], [0.3, 0.4], [0.4, 0.6], [0.6, 1]]) line(`alone ${100 * a}-${100 * b}%`, rs.filter((r) => r.p >= a && r.p < b));
const names = [...new Set(rs.map((r) => r.name))];
for (const nm of names) line('target ' + nm, rs.filter((r) => r.name === nm));
