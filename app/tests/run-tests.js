// Node runner: node app/tests/run-tests.js [--engine-only | --bots-only] [--ties N]
//   --ties N   also run the wall-game smoke test: N hands per bot type on fresh JS walls
'use strict';
const fs = require('fs');
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const { runParity } = require('./parity-suite.js');
const { runBotParity, tieRate } = require('./bot-suite.js');

const args = process.argv.slice(2);
const report = (r) => {
  const ok = r.pass === r.total;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.pass}/${r.total}  ${r.name}  (${r.ms} ms)`);
  r.failures.forEach((f) => console.log('      ' + f));
};

let results = [];
if (!args.includes('--bots-only')) {
  const FX = require(path.join(__dirname, '..', 'fixtures', 'parity-fixtures.js'));
  console.log('== Milestone 1: engine and scorer');
  results = results.concat(runParity(H, RULES, FX, report));
}
if (!args.includes('--engine-only')) {
  const bf = path.join(__dirname, '..', 'fixtures', 'bot-fixtures.js');
  const BFX = fs.existsSync(bf) ? require(bf) : null;
  console.log('\n== Milestone 2: bots' + (BFX ? '' : ' (bot fixtures missing: run simulator/export_bot_fixtures.py)'));
  results = results.concat(runBotParity(H, B, RULES, BFX, report));
}
const ti = args.indexOf('--ties');
if (ti >= 0) {
  const n = +args[ti + 1] || 200;
  console.log(`\n== Wall-game smoke test, ${n} hands per type, difficulty 0 (bands: standard 18-22%, EV 22-25%)`);
  for (const t of ['standard', 'ev', 'gambler']) {
    const t0 = Date.now(), r = tieRate(H, RULES, t, n, 0);
    console.log(`${t.padEnd(9)} ties ${(100 * r.tieRate).toFixed(1)}%  points per win ${r.pointsPerWin.toFixed(1)}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
}
const failed = results.filter((r) => r.pass !== r.total);
console.log(failed.length ? `\n${failed.length} suite(s) failed` : '\nAll parity suites passed');
process.exit(failed.length ? 1 : 0);
