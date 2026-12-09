// Coach stress test, part 2: pool the workers' files and write the report.
//   node app/tools/stress-report.js <out-dir> <in1.jsonl> [in2.jsonl ...]
'use strict';
const fs = require('fs');
const path = require('path');

const [outDir, ...inputs] = process.argv.slice(2);
const pos = [];
for (const f of inputs) for (const line of fs.readFileSync(f, 'utf8').split('\n')) if (line.trim()) pos.push(JSON.parse(line));
const name = (k) => (k < 27 ? (k % 9 + 1) + ' ' + ['Characters', 'Dots', 'Bamboo'][Math.floor(k / 9)] : ['East', 'South', 'West', 'North', 'Red', 'Green', 'White'][k - 27]);
const optName = (o) => (o === null ? 'pass' : Array.isArray(o) ? o[0] + ' ' + name(o[1]) + '-' + name(o[1] + 2) : typeof o === 'string' ? o : name(o));
const pct = (x) => (100 * x).toFixed(1) + '%';
const pp = (x) => (x >= 0 ? '+' : '') + (100 * x).toFixed(1) + ' pp';
const rate = (o) => o.wins / o.n;
const meanNet = (o) => o.net / o.n;
const seNet = (o) => Math.sqrt(Math.max(0, o.net2 / o.n - meanNet(o) ** 2) / o.n);

const discards = pos.filter((p) => p.type === 'discard'), claims = pos.filter((p) => p.type === 'call');
const opts = [];
discards.forEach((p) => p.options.forEach((o) => opts.push(Object.assign({ pos: p }, o))));

// ---- calibration by bin, position-clustered bootstrap for the interval
const EDGES = [0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1.0001];
function binOf(p) { for (let i = 0; i < EDGES.length - 1; i++) if (p < EDGES[i + 1]) return i; return EDGES.length - 2; }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function calTable(rows) {
  // rows: options; cluster by position
  const byPos = new Map();
  rows.forEach((o) => { if (!byPos.has(o.pos)) byPos.set(o.pos, []); byPos.get(o.pos).push(o); });
  const clusters = [...byPos.values()];
  const stat = (cl) => { let n = 0, pr = 0, w = 0; cl.forEach((c) => c.forEach((o) => { n += o.n; pr += o.p * o.n; w += o.wins; })); return { n, pred: pr / Math.max(1, n), act: w / Math.max(1, n) }; };
  const s = stat(clusters), rnd = mulberry(7), boots = [];
  for (let b = 0; b < 300; b++) { const cl = []; for (let i = 0; i < clusters.length; i++) cl.push(clusters[Math.floor(rnd() * clusters.length)]); boots.push(stat(cl).act); }
  boots.sort((a, b) => a - b);
  return { options: rows.length, positions: clusters.length, pred: s.pred, act: s.act, lo: boots[Math.floor(0.025 * boots.length)], hi: boots[Math.floor(0.975 * boots.length) - 1] };
}
function calRow(label, rows) {
  if (!rows.length) return null;
  const t = calTable(rows), gap = t.pred - t.act;
  const ok = (t.pred >= t.lo && t.pred <= t.hi) || Math.abs(gap) <= 0.03;
  return { label, ...t, gap, ok };
}
const fmtCal = (r) => `| ${r.label} | ${r.options} (${r.positions}) | ${pct(r.pred)} | ${pct(r.act)} | ${pct(r.lo)} to ${pct(r.hi)} | ${pp(r.gap)} | ${r.ok ? 'yes' : '**no**'} |`;
const calHead = '| Group | Options (positions) | Coach predicted | Replays won | 95% interval | Gap | Within 3 pp or interval |\n|---|---|---|---|---|---|---|';

const byBin = [];
for (let i = 0; i < EDGES.length - 1; i++) {
  const r = calRow(`${(100 * EDGES[i]).toFixed(0)} to ${Math.min(100, 100 * EDGES[i + 1]).toFixed(0)}%`, opts.filter((o) => binOf(o.p) === i));
  if (r) byBin.push(r);
}
const TAGS = ['early', 'mid', 'late', 'open', 'ready_option', 'dead_tile', 'near_dead_tile'];
const byTag = TAGS.map((t) => calRow(t.replace(/_/g, ' '), opts.filter((o) => o.pos.tags.includes(t)))).filter(Boolean);
const byDist = [0, 1, 2, 3, 4].map((d) => calRow(d === 4 ? '4+ away' : d === 0 ? 'ready' : d + ' away', opts.filter((o) => (d === 4 ? o.dist >= 4 && o.dist < 99 : o.dist === d)))).filter(Boolean);
const picked = calRow('coach\'s top pick only', opts.filter((o) => o.best));
const all = calRow('all options', opts);

// ---- expected points: the coach's EV against the points replays collected
// (added 2026-12-07: win % was right but EV ran 20-35 points high, most for
// far-off big hands, which exposed the stale loss figure and the payouts)
function evRow(label, rows) {
  if (!rows.length) return null;
  let n = 0, ev = 0, net = 0, net2 = 0;
  rows.forEach((o) => { if (!isFinite(o.ev)) return; n += o.n; ev += o.ev * o.n; net += o.net; net2 += o.net2; });
  if (!n) return null;
  const m = net / n, se = Math.sqrt(Math.max(0, net2 / n - m * m) / n);
  return { label, options: rows.length, ev: ev / n, net: m, se, gap: ev / n - m };
}
const famOf = (o) => (o.plan || 'none').replace(/_\d.*$/, '').replace(/^jade_.*/, 'jade');
const reach = (o) => (o.dist <= 1 ? 'ready or 1 away' : o.dist <= 3 ? '2-3 away' : '4+ away');
const evRows = [evRow('all options', opts)];
for (const r of ['ready or 1 away', '2-3 away', '4+ away']) evRows.push(evRow(r, opts.filter((o) => reach(o) === r)));
const fams = [...new Set(opts.map(famOf))].filter((f) => opts.filter((o) => famOf(o) === f).length >= 100).sort();
for (const f of fams) for (const r of ['ready or 1 away', '2-3 away', '4+ away']) evRows.push(evRow(f + ', ' + r, opts.filter((o) => famOf(o) === f && reach(o) === r && true)));
const evTable = evRows.filter((r) => r && r.options >= 40);

// ---- top pick vs the replay's best (by points, the coach's objective)
let agreeSig = 0, worseSig = 0, regretSum = 0, winAgree = 0;
const pickRows = [];
for (const p of discards) {
  const coach = p.options.reduce((a, b) => (b.ev > a.ev ? b : a));
  const best = p.options.reduce((a, b) => (meanNet(b) > meanNet(a) ? b : a));
  const bestWin = p.options.reduce((a, b) => (rate(b) > rate(a) ? b : a));
  const diff = meanNet(best) - meanNet(coach), se = Math.sqrt(seNet(best) ** 2 + seNet(coach) ** 2);
  regretSum += diff;
  if (rate(coach) >= rate(bestWin) - 1e-12) winAgree++;
  if (best === coach || diff <= 2.5 * se) agreeSig++; else { worseSig++; pickRows.push({ p, coach, best, diff, se }); }
}
pickRows.sort((a, b) => b.diff / b.se - a.diff / a.se);

// ---- claims
let claimAgree = 0, claimWorse = 0;
const claimRowsOut = [];
for (const p of claims) {
  const coach = p.options.reduce((a, b) => (b.score > a.score ? b : a));
  const best = p.options.reduce((a, b) => (meanNet(b) > meanNet(a) ? b : a));
  const diff = meanNet(best) - meanNet(coach), se = Math.sqrt(seNet(best) ** 2 + seNet(coach) ** 2);
  if (best === coach || diff <= 2.5 * se) claimAgree++; else { claimWorse++; claimRowsOut.push({ p, coach, best, diff, se }); }
}
const claimTaken = claims.filter((p) => p.options.reduce((a, b) => (b.score > a.score ? b : a)).opt !== null).length;
const claimCal = calRow('claim decisions, every option', claims.flatMap((p) => p.options.map((o) => Object.assign({ pos: p }, o))));

// ---- outliers: options whose prediction is far outside their replays
const outl = opts.map((o) => { const a = rate(o), se = Math.sqrt(Math.max(a * (1 - a), 0.01) / o.n); return { o, a, z: (o.p - a) / se }; })
  .filter((x) => Math.abs(x.o.p - x.a) > 0.1).sort((x, y) => Math.abs(y.z) - Math.abs(x.z)).slice(0, 15);

const R = pos.length ? pos[0].options[0].n : 0;
const lines = [];
lines.push('# Coach stress test', '');
lines.push(`Positions sampled from simulated games: ${pos.length} (${discards.length} discards, ${claims.length} claim decisions), ${opts.length} discard options in all. Every option was replayed ${R} times: same game up to that point, the option forced, then four noise-free EV bots play on with the undrawn wall reshuffled. "Replays won" is the share of replays the player went on to win.`, '');
lines.push('## How close is the coach\'s win %?', '', calHead, fmtCal(all), fmtCal(picked), '');
lines.push('### By predicted %', '', calHead, ...byBin.map(fmtCal), '');
lines.push('### By situation', '', calHead, ...byTag.map(fmtCal), ...byDist.map(fmtCal), '');
lines.push('## How close is the coach\'s expected points?', '', 'EV is the coach\'s expected points for the hand after the discard; replays give the points actually won or lost. A positive gap means the coach is too optimistic.', '',
  '| Group | Options | Coach EV | Replays (points) | Gap |', '|---|---|---|---|---|',
  ...evTable.map((r) => `| ${r.label} | ${r.options} | ${r.ev.toFixed(1)} | ${r.net.toFixed(1)} ± ${r.se.toFixed(1)} | ${(r.gap >= 0 ? '+' : '') + r.gap.toFixed(1)} |`), '');
lines.push('## Does the coach pick the best discard?', '');
lines.push(`- The coach's top pick (best EV) was as good as the replays' best discard in **${agreeSig} of ${discards.length}** positions. In ${worseSig}, another discard averaged significantly more points (by over 2.5 standard errors).`);
lines.push(`- By win rate alone, the coach's pick won at least as often as every other discard in ${winAgree} of ${discards.length} positions (noisy: ${R} replays each).`);
lines.push(`- Average points left on the table: ${(regretSum / Math.max(1, discards.length)).toFixed(1)} per decision (the replays' best is chosen after the fact, so noise alone makes this positive).`, '');
if (pickRows.length) {
  lines.push('| Position | Tags | Coach pick (EV, % / replays) | Replays\' best (points) | Gap (points) |', '|---|---|---|---|---|');
  pickRows.slice(0, 12).forEach((x) => lines.push(`| ${x.p.seed}:${x.p.k} | ${x.p.tags.join(', ')} | ${optName(x.coach.opt)} (${x.coach.plan}, ${pct(x.coach.p)} / ${pct(rate(x.coach))}, ${meanNet(x.coach).toFixed(1)} pts) | ${optName(x.best.opt)} (${pct(x.best.p)} / ${pct(rate(x.best))}, ${meanNet(x.best).toFixed(1)} pts) | ${x.diff.toFixed(1)} ± ${x.se.toFixed(1)} |`));
  lines.push('');
}
lines.push('## Claims', '');
lines.push(`- ${claims.length} claim decisions; the coach would claim in ${claimTaken}. Its choice matched the replays' best (or was within noise) in **${claimAgree}**; in ${claimWorse} the other choice averaged significantly more points.`);
if (claimCal) lines.push('', calHead, fmtCal(claimCal));
if (claimRowsOut.length) {
  lines.push('', '| Position | Tile | Coach | Replays\' best | Gap (points) |', '|---|---|---|---|---|');
  claimRowsOut.slice(0, 10).forEach((x) => lines.push(`| ${x.p.seed}:${x.p.k} | ${name(x.p.tile)} | ${optName(x.coach.opt)} (${meanNet(x.coach).toFixed(1)} pts) | ${optName(x.best.opt)} (${meanNet(x.best).toFixed(1)} pts) | ${x.diff.toFixed(1)} ± ${x.se.toFixed(1)} |`));
}
lines.push('', '## Largest single misses (prediction more than 10 pp from its replays)', '');
lines.push('| Position | Tags | Discard | Target | Coach | Replays | z |', '|---|---|---|---|---|---|---|');
outl.forEach((x) => lines.push(`| ${x.o.pos.seed}:${x.o.pos.k} | ${x.o.pos.tags.join(', ')} | ${optName(x.o.opt)} | ${x.o.plan} (${x.o.dist === 0 ? 'ready' : x.o.dist + ' away'}) | ${pct(x.o.p)} | ${pct(x.a)} | ${x.z.toFixed(1)} |`));
lines.push('', 'Positions are seed:request; rerun one with app/tools/stress-coach.js to inspect it.');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'report.md'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ positions: pos.length, discards: discards.length, claims: claims.length, options: opts.length, replays: R,
  all, picked, byBin, byTag, byDist, ev: evTable, pick: { agree: agreeSig, worse: worseSig, winAgree, meanRegret: regretSum / Math.max(1, discards.length) },
  claimsSummary: { agree: claimAgree, worse: claimWorse, taken: claimTaken } }, null, 1));
console.log(lines.slice(0, 40).join('\n'));
