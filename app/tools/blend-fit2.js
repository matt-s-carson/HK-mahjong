// Multi-target win chance, logistic form (2026-12-08). The single-target
// calibration already counts the backups an average hand has, so a plain
// union of target chances double counts them (blend-fit.js: overall 22.7%
// predicted vs 21.8% won) while still undercounting hands whose backups are
// unusually strong. This fits, per stage,
//
//   logit P_any = a0 + a1 * logit(p1) + a2 * U + a3 * max(0, pmax - p1)
//
// p1: the chosen target's calibrated chance; U: 1 - prod(1 - p) over the best
// target of every other family; pmax: the best chance among all other targets.
//
//   node app/tools/blend-fit2.js <fit files...> -- <held-out files...> [--out coef.json]
'use strict';
const fs = require('fs');
const STAGE_EDGES = [4, 8, 12];
const stageOf = (t) => { for (let i = 0; i < 3; i++) if (t <= STAGE_EDGES[i]) return i; return 3; };
let args = process.argv.slice(2), outFile = null;
const oi = args.indexOf('--out');
if (oi >= 0) { outFile = args[oi + 1]; args = args.slice(0, oi); }
const cut = args.indexOf('--');
const load = (fs_) => fs_.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));

const clamp = (p) => Math.min(0.995, Math.max(0.002, p));
const logit = (p) => Math.log(clamp(p) / (1 - clamp(p)));
// targets grouped as in the app (same-suit hands are one group, 2026-12-08)
const G = require('path').join(__dirname, '..', 'engine', 'hkmj-bots.js');
const blendGroup = require(G).blendGroup;
function feats(r) {
  const x = r.x, p1 = x[0][1], f1 = blendGroup(x[0][5], x[0][4]), best = {};
  let pmax = 0;
  for (const y of x.slice(1)) {
    if (y[1] > pmax) pmax = y[1];
    const gy = blendGroup(y[5], y[4]);
    if (gy === f1) continue;
    if (!(gy in best) || y[1] > best[gy]) best[gy] = y[1];
  }
  let q = 1;
  for (const p of Object.values(best)) q *= 1 - p;
  return [1, logit(p1), 1 - q, Math.max(0, pmax - p1)];
}
const slim = (rs) => rs.filter((r) => r.x && r.x.length).map((r) => ({ s: stageOf(r.t), f: feats(r), won: r.won, p1: r.x[0][1], x: r.x }));
const F = slim(load(args.slice(0, cut))), Ho = slim(load(args.slice(cut + 1)));
console.log(`records: fit ${F.length}, held out ${Ho.length}`);

function solve(A, b) {           // small dense Gauss-Jordan
  const n = b.length, M = A.map((row, i) => row.concat([b[i]]));
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  return M.map((row, i) => row[n] / M[i][i]);
}
const sig = (z) => 1 / (1 + Math.exp(-z));
function fitLogit(rs) {
  let w = [0, 1, 0, 0];
  for (let it = 0; it < 25; it++) {
    const H = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], g = [0, 0, 0, 0];
    for (const r of rs) {
      const p = sig(r.f.reduce((a, v, i) => a + v * w[i], 0)), e = r.won - p, h = p * (1 - p);
      for (let i = 0; i < 4; i++) { g[i] += e * r.f[i]; for (let j = 0; j < 4; j++) H[i][j] += h * r.f[i] * r.f[j]; }
    }
    for (let i = 0; i < 4; i++) H[i][i] += 1e-6;
    const step = solve(H, g);
    w = w.map((v, i) => v + step[i]);
    if (Math.max(...step.map(Math.abs)) < 1e-7) break;
  }
  return w;
}
const coef = [0, 1, 2, 3].map((s) => fitLogit(F.filter((r) => r.s === s)));
coef.forEach((w, s) => console.log(`stage T${s}: ` + w.map((v) => v.toFixed(4)).join(', ')));
const pred = (r) => sig(r.f.reduce((a, v, i) => a + v * coef[r.s][i], 0));
const single = (r) => r.p1;

function scores(rs, f) {
  let ll = 0, br = 0;
  for (const r of rs) { const p = clamp(f(r)); ll += r.won ? Math.log(p) : Math.log(1 - p); br += (p - r.won) ** 2; }
  return `log-lik ${(ll / rs.length).toFixed(4)}, Brier ${(br / rs.length).toFixed(4)}`;
}
function table(name, rs, f) {
  const edges = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1.01];
  const all = rs.reduce((a, r) => a + f(r), 0) / rs.length, won = rs.reduce((a, r) => a + r.won, 0) / rs.length;
  console.log(`${name}: n ${rs.length}, predicted ${(100 * all).toFixed(1)}%, won ${(100 * won).toFixed(1)}%; ${scores(rs, f)}`);
  for (let k = 0; k < edges.length - 1; k++) {
    const b = rs.filter((r) => { const p = f(r); return p >= edges[k] && p < edges[k + 1]; });
    if (b.length < 20) continue;
    const mp = b.reduce((a, r) => a + f(r), 0) / b.length, mw = b.reduce((a, r) => a + r.won, 0) / b.length;
    const se = Math.sqrt(Math.max(mw * (1 - mw), 1e-4) / b.length);
    console.log(`  ${(100 * edges[k]).toFixed(0)}-${(100 * edges[k + 1]).toFixed(0)}%: n ${b.length}, predicted ${(100 * mp).toFixed(1)}%, won ${(100 * mw).toFixed(1)}% ± ${(196 * se).toFixed(1)}, gap ${(100 * (mp - mw)).toFixed(1)} pp`);
  }
}
const groups = [
  ['all decisions', Ho],
  ['a backup 5+ pp likelier than the target', Ho.filter((r) => r.f[3] > 0.05)],
  ['3+ other families above 10%', Ho.filter((r) => r.x.slice(1).filter((y) => y[4] !== r.x[0][4] && y[1] > 0.1).length >= 3)],
  ['no other family above 5%', Ho.filter((r) => !r.x.slice(1).some((y) => y[4] !== r.x[0][4] && y[1] > 0.05))]
];
for (const [n, rs] of groups) { table('single, ' + n, rs, single); table('blend,  ' + n, rs, pred); }
for (let s = 0; s < 4; s++) { const rs = Ho.filter((r) => r.s === s); table(`single, stage T${s}`, rs, single); table(`blend,  stage T${s}`, rs, pred); }
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ form: 'logit(P) = a0 + a1*logit(p1) + a2*U + a3*max(0,pmax-p1)', stage_edges: STAGE_EDGES, coef: coef.map((w) => w.map((v) => +v.toFixed(5))) }, null, 1));
