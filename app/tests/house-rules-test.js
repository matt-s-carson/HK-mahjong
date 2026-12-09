// House rules menu (chunk 4, 2026-12-08): node app/tests/house-rules-test.js
//   The options a player picks in the loader (minimum fan 1-3, kong +1 fan,
//   missing suit, seven pairs, Jade/Ruby/Pearl dragons) must reach scoring,
//   the bots, the coach and saved games, and leave the base rules untouched.
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'engine', 'hkmj-engine.js'));
const B = require(path.join(__dirname, '..', 'engine', 'hkmj-bots.js'));
const RULES = require(path.join(__dirname, '..', 'fixtures', 'rules.js'));
const S = require(path.join(__dirname, '..', 'ui', 'session.js'));
const C = require(path.join(__dirname, '..', 'ui', 'coach.js'));
const TABLES = require(path.join(__dirname, '..', 'data', 'correction-tables.js'));

let pass = 0, fail = 0;
function check(ok, msg) { if (ok) pass++; else { fail++; console.log('  FAIL ' + msg); } }
function attempt(fn, msg) { try { return fn(); } catch (e) { check(false, msg + ': threw ' + e.message); return undefined; } }
const counts = (tiles) => { const c = new Array(34).fill(0); tiles.forEach((t) => { c[t]++; }); return c; };
const BASE = S.houseOf(RULES);
const baseJson = JSON.stringify(RULES);

// 1. defaults and normalising
check(JSON.stringify(BASE) === JSON.stringify({ min_fan: 3, kong_fan: false, voided_suit: true, seven_pairs: true, jade_dragons: true }),
  'base house options are 3-fan, no kong bonus, all optional hands on: ' + JSON.stringify(BASE));
check(S.isBaseHouse(undefined, RULES) && S.isBaseHouse({}, RULES), 'missing options mean the base rules');
check(S.normHouse({ min_fan: 7 }, RULES).min_fan === 3 && S.normHouse({ min_fan: 0 }, RULES).min_fan === 3 && S.normHouse({ min_fan: '2' }, RULES).min_fan === 2,
  'minimum fan is clamped to 1-3 (0 and junk fall back to the base): ' + [7, 0, '2'].map((m) => S.normHouse({ min_fan: m }, RULES).min_fan));
check(S.normHouse({ min_fan: -4 }, RULES).min_fan === 1, 'a negative minimum clamps to 1');

// 2. rulesWith: applies options, leaves the base alone
const all = { min_fan: 1, kong_fan: true, voided_suit: false, seven_pairs: false, jade_dragons: false };
const R1 = S.rulesWith(RULES, all);
check(R1.table.min_fan === 1 && R1.house_rules.kong_fan.enabled && R1.house_rules.kong_fan.fan === 1 &&
  !R1.house_rules.voided_suit.enabled && !R1.house_rules.seven_pairs.enabled && !R1.house_rules.jade_dragons.enabled, 'rulesWith applies every option');
check(JSON.stringify(RULES) === baseJson, 'rulesWith does not change the base rules');
check(R1._source && R1._source.sha256_12 === RULES._source.sha256_12, 'rules with house options keep the base rules source (saves check it)');
check(!S.isBaseHouse(all, RULES) && !S.isBaseHouse({ kong_fan: true }, RULES), 'any change from the base is not the base');

// 3. scoring under the options
{
  // 1 fan hand: all chows, open (one exposed chow), flowers off-seat
  const c = counts([3, 4, 5, 12, 13, 14, 21, 22, 23, 8, 8]);
  const ctx = H.makeCtx(8, { seat: 0, prevailing: 27, flowers: [35] });
  const melds = [['chow', 0, false]];
  const s3 = H.score(c, melds, ctx, RULES), s1 = H.score(c, melds, ctx, S.rulesWith(RULES, { min_fan: 1 }));
  check(s3 && s3.fan >= 1 && s3.fan < 3, 'test hand scores 1-2 fan, got ' + (s3 && s3.fan));
  check(!H.isLegalWin(s3, RULES) && H.isLegalWin(s1, S.rulesWith(RULES, { min_fan: 1 })), 'a 1-2 fan hand wins only with a lower minimum');
  check(H.isLegalWin(s1, S.rulesWith(RULES, { min_fan: 2 })) === (s1.fan >= 2), 'minimum 2 follows the fan count');
}
{
  // seven pairs on vs off
  const c = counts([0, 0, 4, 4, 10, 10, 14, 14, 20, 20, 27, 27, 31, 31]);
  const ctx = H.makeCtx(31, { seat: 0, prevailing: 27, flowers: [] });
  const on = H.score(c, [], ctx, RULES), off = H.score(c, [], ctx, S.rulesWith(RULES, { seven_pairs: false }));
  check(on && on.items.seven_pairs, 'seven pairs scores with the rule on');
  check(!off || !off.items.seven_pairs, 'seven pairs does not score with the rule off');
}
{
  // jade dragon on vs off: Bamboo only plus a Green pung
  const c = counts([18, 19, 20, 21, 22, 23, 24, 24, 24, 25, 25, 32, 32, 32]);
  const ctx = H.makeCtx(25, { seat: 0, prevailing: 27, flowers: [], selfDraw: true });
  const on = H.score(c, [], ctx, RULES), off = H.score(c, [], ctx, S.rulesWith(RULES, { jade_dragons: false }));
  check(on && on.items.jade_dragon === 10, 'Jade dragon scores 10 with the rule on, got ' + JSON.stringify(on && on.items));
  check(off && !off.items.jade_dragon && off.items.half_flush, 'with the rule off the same hand scores as a half flush, got ' + JSON.stringify(off && off.items));
}
{
  // missing suit on vs off: Characters and Dots only, two chows and pungs
  const c = counts([0, 1, 2, 9, 10, 11, 4, 4, 4, 13, 13, 13, 6, 6]);
  const ctx = H.makeCtx(6, { seat: 0, prevailing: 27, flowers: [35] });
  const on = H.score(c, [], ctx, RULES), off = H.score(c, [], ctx, S.rulesWith(RULES, { voided_suit: false }));
  check(on && on.items.voided_suit === 1, 'missing suit scores 1 with the rule on');
  check(off && !off.items.voided_suit && off.fan === on.fan - 1, 'missing suit drops out with the rule off');
}

// 3b. table keys: the kong rule is part of the key only when it is on, so the standard tables still match
check(!('kong_fan' in B.rulesKey(RULES)) && B.rulesKey(S.rulesWith(RULES, { kong_fan: true })).kong_fan === 1, 'kong rule keys the tables only when on');
check(B.pickTables(RULES).exact && B.pickTables(RULES).name === 'standard', 'standard rules use the standard tables');
{
  const mix = B.pickTables(S.rulesWith(RULES, { min_fan: 1, kong_fan: true }));
  check(!mix.exact, 'a mix with no fitted set is flagged, closest set ' + mix.name);
}

// 4. bots and coach under every option set: no table errors, untuned flagged
const SETS = [BASE, { min_fan: 1 }, { min_fan: 2 }, { kong_fan: true }, { seven_pairs: false }, all];
for (const h of SETS) {
  const r = S.isBaseHouse(h, RULES) ? RULES : S.rulesWith(RULES, h);
  const m = attempt(() => B.modelsFor(r), 'models for ' + JSON.stringify(h));
  if (m) {
    const pick = B.pickTables(r);
    check(m.untuned === !pick.exact && m.tableSet === pick.name,
      'models use the picked table set and flag it untuned when not exact, ' + JSON.stringify(h) + ': ' + m.tableSet + ' untuned ' + m.untuned);
    const fitted = ['standard'].concat(((TABLES && TABLES.variants) || []).map((v) => v.name));
    const want = h === BASE ? 'standard' : h.min_fan === 1 && Object.keys(h).length === 1 ? 'minfan1' :
      h.min_fan === 2 && Object.keys(h).length === 1 ? 'minfan2' : h.kong_fan && Object.keys(h).length === 1 ? 'kong3' :
      h.seven_pairs === false && Object.keys(h).length === 1 ? null : undefined;
    if (want && fitted.includes(want)) check(pick.exact && pick.name === want, 'rules ' + JSON.stringify(h) + ' use their own tables ' + want + ', got ' + pick.name);
    if (want && !fitted.includes(want)) check(!pick.exact, 'rules ' + JSON.stringify(h) + ' have no tables yet and are flagged untuned');
    if (want === null) check(!pick.exact && pick.name === 'standard', 'seven pairs off has no tables; the closest set is the standard one, got ' + pick.name);
  }
  attempt(() => {
    const match = new H.Match({ rules: r, mode: 'quick', seed: 'house:' + JSON.stringify(h), checkInvariants: true,
      players: [{ type: 'ev', difficulty: 0 }, { type: 'standard', difficulty: 1 }, { type: 'gambler', difficulty: 2 }, { type: 'ev', difficulty: 3 }] });
    match.play();
    check(match.hands.length >= 1 && match.scores.reduce((a, b) => a + b, 0) === 0, 'a quick game plays to the end, zero-sum, ' + JSON.stringify(h));
    const won = match.hands.filter((x) => x.outcome === 'win');
    check(won.every((x) => x.fan >= r.table.min_fan), 'every win reaches the minimum fan ' + r.table.min_fan);
  }, 'quick game under ' + JSON.stringify(h));
}

// 5. sessions and saves
function playSome(s, n) {
  const bot = B.makeBot({ type: 'ev', difficulty: 0 }, new H.Rng('human'), s.rules);
  let k = 0;
  while (!s.isDone() && k < n) {
    if (s.humanToAct()) { s.answerHuman(S.botAnswer(bot, s.game(), s.request())); k++; } else s.stepBot();
    while (s.unackedHand()) s.ack();
  }
}
const bots = { 1: { type: 'ev', difficulty: 2 }, 2: { type: 'ev', difficulty: 2 }, 3: { type: 'standard', difficulty: 1 } };
{
  const s = new S.Session({ rules: RULES, house: { min_fan: 2, kong_fan: true }, mode: 'wind_round', seed: 'hr1', human: 0, bots });
  check(s.rules.table.min_fan === 2 && s.rules.house_rules.kong_fan.enabled, 'the session plays under the chosen options');
  check(s.match.rules === s.rules, 'the match uses the session rules');
  playSome(s, 25);
  const save = JSON.parse(JSON.stringify(s.toSave()));
  check(save.house && save.house.min_fan === 2 && save.house.kong_fan === true, 'the save records the options');
  const r = attempt(() => S.restore(save, RULES), 'restore a house-rules save');
  if (r) {
    check(r.rules.table.min_fan === 2 && r.rules.house_rules.kong_fan.enabled, 'the restored game has the same options');
    check(JSON.stringify(r.match.scores) === JSON.stringify(s.match.scores) && r.answers.length === s.answers.length && r.match.handNo === s.match.handNo,
      'the restored game reaches the same position');
  }
  // the coach works under these rules
  const g = s.game();
  if (s.humanToAct() && s.request().type === 'discard') attempt(() => C.analyse(g, s.request().seat, s.rules), 'coach under house rules');
}
{
  // a save from before the menu (no house field) restores with the base rules
  const s = new S.Session({ rules: RULES, mode: 'quick', seed: 'hr2', human: 1, bots: { 0: bots[1], 2: bots[2], 3: bots[3] } });
  playSome(s, 5);
  const save = JSON.parse(JSON.stringify(s.toSave()));
  delete save.house;
  const r = attempt(() => S.restore(save, RULES), 'restore an old save');
  if (r) check(r.rules === RULES && S.isBaseHouse(r.house, RULES), 'an old save plays under the base rules');
}

console.log(`house-rules-test: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
