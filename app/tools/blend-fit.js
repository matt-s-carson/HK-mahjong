// Fit the multi-target win chance from blend-data.js records (2026-12-08).
//
//   P_any = 1 - (1 - p1) * prod_{i>=2} (1 - beta * p_i)
//
// p1: the chosen target's calibrated win chance (targets sorted by EV score);
// p_i: the other targets in the window. In 'family' mode only the best target
// of each other family counts (targets in one family share most tiles).
// beta is fitted per stage (turns left) by maximum likelihood on "won with
// any hand"; beta = 0 is the single-target estimate used until now.
//
//   node app/tools/blend-fit.js <fit files...> -- <held-out files...>
'use strict';
const fs = require('fs');
const STAGE_EDGES = [4, 8, 12];
const stageOf = (t) => { for (let i = 0; i < 3; i++) if (t <= STAGE_EDGES[i]) return i; return 3; };

const args = process.argv.slice(2), cut = args.indexOf('--');
const load = (fs_) => fs_.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
const fit = load(args.slice(0, cut)), hold = load(args.slice(cut + 1));

function others(r, mode) {
  const x = r.x, f1 = x[0][4], best = {};
  const rest = x.slice(1);
  if (mode === 'all') return rest.map((y) => y[1]);
  for (const y of rest) {
    if (mode === 'family' && y[4] === f1) continue;
    if (!(y[4] in best) || y[1] > best[y[4]]) best[y[4]] = y[1];
  }
  return Object.values(best);
}
function pAny(r, beta, mode) {
  let q = 1 - r.x[0][1];
  for (const p of others(r, mode)) q *= 1 - beta * p;
  return Math.min(0.999, Math.max(1e-4, 1 - q));
}
function ll(rs, betaOf, mode) {
  let s = 0, br = 0;
  for (const r of rs) {
    const p = pAny(r, betaOf(r), mode);
    s += r.won ? Math.log(p) : Math.log(1 - p);
    br += (p - r.won) ** 2;
  }
  return { ll: s / rs.length, brier: br / rs.length };
}
const ok = (r) => r.x && r.x.length;
const F = fit.filter(ok), Ho = hold.filter(ok);
console.log(`records: fit ${F.length}, held out ${Ho.length}`);

const report = {};
for (const mode of ['all', 'family']) {
  const betas = [];
  for (let s = 0; s < 4; s++) {
    const rs = F.filter((r) => stageOf(r.t) === s);
    let bestB = 0, bestL = -Infinity;
    for (let b = 0; b <= 1.0001; b += 0.01) {
      const v = ll(rs, () => b, mode).ll;
      if (v > bestL) { bestL = v; bestB = +b.toFixed(2); }
    }
    betas.push(bestB);
  }
  const bOf = (r) => betas[stageOf(r.t)];
  const h0 = ll(Ho, () => 0, mode), h1 = ll(Ho, bOf, mode);
  console.log(`${mode}: beta by stage ${betas.join(', ')}; held-out log-lik ${h0.ll.toFixed(4)} -> ${h1.ll.toFixed(4)}, Brier ${h0.brier.toFixed(4)} -> ${h1.brier.toFixed(4)}`);
  report[mode] = { betas, h0, h1 };
}

// Reliability on held-out: by predicted bucket, and for decisions where a
// backup has a higher win chance than the chosen target (hands 21-25).
function table(name, rs, pred) {
  const edges = [0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1.01];
  const rows = [];
  for (let k = 0; k < edges.length - 1; k++) {
    const b = rs.filter((r) => { const p = pred(r); return p >= edges[k] && p < edges[k + 1]; });
    if (!b.length) continue;
    const mp = b.reduce((a, r) => a + pred(r), 0) / b.length, mw = b.reduce((a, r) => a + r.won, 0) / b.length;
    const se = Math.sqrt(Math.max(mw * (1 - mw), 1e-4) / b.length);
    rows.push(`  ${(100 * edges[k]).toFixed(0)}-${(100 * edges[k + 1]).toFixed(0)}%: n ${b.length}, predicted ${(100 * mp).toFixed(1)}%, won ${(100 * mw).toFixed(1)}% ± ${(196 * se).toFixed(1)}`);
  }
  const all = rs.reduce((a, r) => a + pred(r), 0) / rs.length, won = rs.reduce((a, r) => a + r.won, 0) / rs.length;
  console.log(`${name}: n ${rs.length}, predicted ${(100 * all).toFixed(1)}%, won ${(100 * won).toFixed(1)}%`);
  rows.forEach((x) => console.log(x));
}
const fam = report.family.betas, allB = report.all.betas;
const single = (r) => r.x[0][1];
const multiF = (r) => pAny(r, fam[stageOf(r.t)], 'family');
const multiA = (r) => pAny(r, allB[stageOf(r.t)], 'all');
table('single target, all decisions', Ho, single);
table('family blend, all decisions', Ho, multiF);
table('all-target blend, all decisions', Ho, multiA);
const strongBackup = Ho.filter((r) => r.x.slice(1).some((y) => y[1] > r.x[0][1] + 0.05));
table('single target, a backup 5+ pp likelier than the target', strongBackup, single);
table('family blend, same decisions', strongBackup, multiF);
table('all-target blend, same decisions', strongBackup, multiA);
const many = Ho.filter((r) => others(r, 'family').filter((p) => p > 0.1).length >= 3);
table('single target, 3+ other families above 10%', many, single);
table('family blend, same decisions', many, multiF);
