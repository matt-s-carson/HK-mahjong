// What is a backup's extra win chance worth in points? (2026-12-08, chunk 2b)
// Regresses the hand's net points on the chosen target's EV and the backup
// term (P_any - p1) x Vb, per stage, from blend-data.js records:
//
//   net = c0 + c1 * ev1 + c2 * (P_any - p1) * Vb
//
// Vb: the backups' win-weighted mean payout (sum p V / sum p); P_any from
// Estimator.anyTarget as the app uses it. k = c2 / c1 is the weight the bot
// should give the backup term relative to its own EV.
//
//   node app/tools/blend-value-fit.js <L> <fit files...> -- <held-out files...>
'use strict';
const fs = require('fs');
const path = require('path');
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const est = B.modelsFor(RULES).ev;
const STAGE_EDGES = [4, 8, 12];
const stageOf = (t) => { for (let i = 0; i < 3; i++) if (t <= STAGE_EDGES[i]) return i; return 3; };
const args = process.argv.slice(2), L = +args[0], cut = args.indexOf('--');
function load(files) {
  const out = [];
  for (const f of files) for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue;
    const r = JSON.parse(l);
    if (!r.x.length) continue;
    const x0 = r.x[0], rest = r.x.slice(1);
    const sp = rest.reduce((a, y) => a + y[1], 0), sg = rest.reduce((a, y) => a + y[2], 0);
    const pAny = est.anyTarget(x0[1], x0[4], rest.map((y) => [y[1], y[4]]), r.t);
    out.push({ s: stageOf(r.t), ev1: x0[0] - L, bt: (pAny - x0[1]) * (sp > 0 ? sg / sp : 0), net: r.net });
  }
  return out;
}
const F = load(args.slice(1, cut)), Ho = load(args.slice(cut + 1));
function ols(rs) {        // 3 features: 1, ev1, bt
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (const r of rs) { const f = [1, r.ev1, r.bt]; for (let i = 0; i < 3; i++) { b[i] += f[i] * r.net; for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; } }
  const M = A.map((row, i) => row.concat([b[i]]));
  for (let i = 0; i < 3; i++) { let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]];
    for (let k = 0; k < 3; k++) if (k !== i) { const q = M[k][i] / M[i][i]; for (let j = i; j <= 3; j++) M[k][j] -= q * M[i][j]; } }
  return M.map((row, i) => row[3] / M[i][i]);
}
const res = [];
for (let s = 0; s < 4; s++) {
  const c = ols(F.filter((r) => r.s === s));
  res.push(c);
  console.log(`stage T${s}: c0 ${c[0].toFixed(2)}, c1 ${c[1].toFixed(3)}, c2 ${c[2].toFixed(3)}, k = c2/c1 ${(c[2] / c[1]).toFixed(3)}; n ${F.filter((r) => r.s === s).length}`);
}
const all = ols(F);
console.log(`pooled: c0 ${all[0].toFixed(2)}, c1 ${all[1].toFixed(3)}, c2 ${all[2].toFixed(3)}, k ${(all[2] / all[1]).toFixed(3)}`);
// held-out: mean squared error of net with k = 0, the fitted k, and k = 1 (chunk 2a)
for (const k of [0, all[2] / all[1], 1]) {
  let se = 0, n = 0;
  for (const s of [0, 1, 2, 3]) {
    const rs = F.filter((r) => r.s === s);
    // refit c0, c1 with the backup term fixed at weight k
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const r of rs) { const x = r.ev1 + k * r.bt; sx += x; sy += r.net; sxx += x * x; sxy += x * r.net; }
    const m = rs.length, c1 = (m * sxy - sx * sy) / (m * sxx - sx * sx), c0 = (sy - c1 * sx) / m;
    for (const r of Ho.filter((q) => q.s === s)) { se += (r.net - c0 - c1 * (r.ev1 + k * r.bt)) ** 2; n++; }
  }
  console.log(`held-out RMSE with backup weight ${k.toFixed(3)}: ${Math.sqrt(se / n).toFixed(3)}`);
}
