# HK Mahjong

Single-player Hong Kong mahjong against bots, plus the Python simulator it is ported from.

```
simulator/   Python simulator (from hk_mahjong_current.zip; 93 tests) + export_fixtures.py
app/
  engine/hkmj-engine.js     JS engine and scorer (milestone 1)
  fixtures/rules.js|json    rules, generated from simulator/config.yaml (one rules source)
  fixtures/parity-fixtures.js  parity data exported from the simulator
  tests/parity-suite.js     parity checks (shared by Node and the test page)
  tests/run-tests.js        Node runner
  test.html                 test page: open it in a browser, no server needed
```

## Running the checks

```
node app/tests/run-tests.js          # JS parity suite (Node 18+)
node app/tests/session-test.js       # full sessions with a scripted human
node app/tests/m4-test.js            # coach, undo, stats, danger
node app/tests/estimator-test.js     # discard ranking: reported hand, 252 replay positions, 28 coach screenshots
cd simulator && python -m unittest discover -s tests -t .   # Python suite
```

Coach stress test (slow; one worker per core, then the report):

```
node app/tools/stress-coach.js 100001 60 40 simulator/results/stress/w0.jsonl   # seed start, games, replays per option
node app/tools/stress-report.js simulator/results/stress simulator/results/stress/w*.jsonl
```

It compares the coach's win % and expected points with replays of every option, by bin, situation, target and distance. See simulator/DESIGN.md, "Stress test".

After any change to `simulator/config.yaml` or the Python rules code, regenerate the
rules and fixtures, then rerun the JS suite:

```
cd simulator && python export_fixtures.py
cd simulator && python export_bot_fixtures.py     # bot fixtures (also after bot or table changes)
node app/tools/build-tables.js                    # after a correction table changes
```

The test page refuses to pass if `rules.js` and the fixtures came from different
versions of `config.yaml`.

## Milestone 1: what the parity suite covers

| Suite | Cases |
|---|---|
| The 37 Python scoring tests (fan, items, legality) | 37 |
| Random complete and broken hands, random contexts, flowers on and off | 2,999 |
| Shanten (standard, seven pairs, orphans, combined, restricted modes), waits, decompositions | 500 hands |
| Base points and settlement vs `payouts.py`, zero-sum | 257 |
| 50 exported walls: same deal and flowers | 50 |
| Whole hands with deterministic scripted bots, final state identical to Python | 2,800 |
| Random-bot full games, wind rounds and quick rounds (144 tiles checked every turn) | 12 |
| Round progression with a simple winning test bot | 30 |

Walls: the JS engine uses its own seeded RNG (`buildWall(seed)`); Python's Mersenne Twister
is not ported, so parity uses exported walls.

## Engine API (short)

```js
const m = new HKMJ.Match({ rules: HKMJ_RULES, mode: 'full' /* 'wind_round' | 'quick' */,
  seed: 'any', players: [{type: 'random'}, {type: 'random'}, {type: 'random'}, {type: 'random'}] });
m.play();            // bots answer everything
// or, for a human seat: iterate m.steps(); each yielded request
// {player, seat, type: 'discard'|'call'|'kong'|'win', options...} takes its answer via next(answer)
```

Seats take `{type, difficulty}`: `random`, plus `standard`, `ev` and `gambler` once
`engine/hkmj-bots.js` is loaded (milestone 2).

## Milestone 2: bots

```
app/engine/hkmj-bots.js        standard (adaptive), EV and gambler bots, noise option
app/data/correction-tables.js  the simulator's correction tables (node app/tools/build-tables.js)
app/fixtures/bot-fixtures.js   Python bot decisions and traces (python simulator/export_bot_fixtures.py)
app/tests/bot-suite.js         bot parity checks (Node runner and test page)
```

- `standard`: the win-maximising adaptive bot (`results/calibration.json`, policy WIN).
- `ev`: EV = P x V - P_opp x L (`results/ev/calib_P_A.json`, `calib_V_A.json`, policy EV-A). L is
  fitted with the V table and stored in it (40.9 since the 2026-12-07 refits); `ev.L` = 22.9 in config.yaml is the fallback.
- `gambler`: P x V^1.5 - P_opp x L. Reuses the EV-A tables (no table of its own yet).
  `simulator/bots/ev_bot.py` takes the same `alpha` so the two stay in parity.
- The rules-and-policy guard is kept: a table fitted under other rules or for another policy is refused (P and V tables).
- Defence is not ported (off by decision); the bots refuse rules that turn it on.
- `difficulty` is the noise setting: 0 exact (σ 0), 1 σ 0.15, 2 σ 0.25 (default), 3 σ 0.30.
  Each target's P (and V for EV/gambler) is multiplied by exp(σ·z), drawn once per target per
  decision; levels 1-3 pass up 3% of profitable claims; wins are never declined.
  `{sigma, missClaims}` also works.

| Bot suite | Cases |
|---|---|
| Discard decisions from real Python hands: every candidate tile's score, P, distance, fan and target | 1,863 |
| Pung/chow/kong claims, kong declarations | 469 + 11 |
| Whole hands, ties to the first option, same final state, targets and switches as Python | 200 |
| Noise, guard, tables, matches in all three modes, robbed-kong tile accounting | 231 |

Fixed during milestone 2 (both engines): a win by robbing a kong dropped the robbed tile
from the tile count (143 of 144). It now goes to the robbed player's discards, like a
discard win. The milestone 1 fixtures were regenerated; all suites still pass.

Wall-game smoke test: `node app/tests/run-tests.js --bots-only --ties 800`.

## Milestone 3: the playable page

Open `app/index.html` in a browser (double-click it; no server needed). Pick a game
mode and each opponent's bot type and difficulty, then play.

```
app/index.html        the game page (layout and styles)
app/ui/session.js     one human seat against three bots on top of HKMJ.Match; save and restore
app/ui/tiles.js       original tiles drawn as inline SVG (no Unicode mahjong glyphs)
app/ui/app.js         setup, table, claim buttons, end-of-hand and final screens
app/tests/session-test.js   save/restore checks: node app/tests/session-test.js
```

- You sit at a random place, so who deals first varies. Right plays after you; you chow from Left.
- Discard by clicking a tile (the drawn tile sits apart on the right). Claims use the
  Win, Pung, Chow, Kong and Pass buttons (keys W, P, C, K, Esc). With several chows or
  kongs to choose from, the options appear below the buttons. On your own turn,
  clicking a tile while a self-draw win or kong is offered declines it and discards.
- Auto-pass claims passes every pung, chow and kong offer; you are still asked about wins.
  No timer. Speed sets the pause after each bot move.
- Saves go to browser storage (`localStorage`, key `hkmj.save.v1`) after every move. A
  save holds the seed, settings and your answers; Continue replays them (a few seconds
  late in a full game). A save made under other rules is refused.
- Saves are per browser and per device.

## Milestone 4: coach, undo, stats, tile art

```
app/ui/coach.js       the coach: the noise-free EV bot's view of each candidate discard
app/ui/stats.js       lifetime stats (pure functions; the page keeps them in localStorage)
app/tiles.html        the whole tile set, large and small
app/tests/m4-test.js  coach and stats checks: node app/tests/m4-test.js
```

- **Coach** (toggle beside Auto-pass, off by default): for each tile you could discard,
  the win chance, the expected payout if that target wins, the EV (win chance x payout
  - chance an opponent wins first x L) and the target hand, from the same estimator and
  value model as the EV bot at difficulty 0. It sees only what you can see. The small
  percentages under your tiles are the win chances; green marks the best EV. On claims
  and kong offers it says what the EV bot would do. Click a row to discard that tile.
- **Danger** (red, under each tile and in the coach table): an estimate of the chance the
  discard hands an opponent a win, from what you can see. Per opponent: how likely they are
  ready (exposed sets, discards made) times how many wait shapes the tile could complete,
  scaled by unseen copies (the last copy of a tile can't complete a pair or pung wait;
  chow waits need the neighbours), adjusted for reads (their own discards, an open flush,
  all pungs, two dragon or three wind pungs). The scale is calibrated on 6,282 bot discards
  (`calibrateRisk` in coach.js). Display only: the bots ignore it, and among equal EVs the
  coach lists the safer tile first.
- **Undo**: a discard waits a moment before the next player acts (about 1.4 s at Normal
  speed, 0.8 s at Instant); Undo or Z takes it back. Nothing else can be taken back. If
  the click also declined a self-drawn win or a kong, undo brings that offer back too.
- **Stats** (top bar, setup and final screens): games, hands, win rate, self-draw share,
  points per game and per hand, deal-ins, finishing places, average winning fan, best hand
  and the most common winning hands. Key `hkmj.stats.v1`; each hand counts once, even
  after a reload or restore.
- **Tiles**: every face is original art drawn in the page as SVG, so no font, image or
  Unicode mahjong glyph is needed: tapered brush-stroke numerals, winds and dragons, shaded
  dot medallions, bamboo sticks with nodes, a songbird on 1 bamboo, plum / orchid /
  chrysanthemum / bamboo flowers and spring / summer / autumn / winter seasons. The tile body
  (ivory face, bevel, green back) is CSS in index.html and tiles.html.
- **Keys**: arrows move along your hand, Enter or Up discards, Z undoes.
- **Layout**: your hand panel stays pinned to the bottom on tall screens; bigger tiles on
  tablets; tap-friendly (no hover-only effects, no double-tap zoom).

## Payouts: half gun (changed 2026-12-03)

`config.yaml` has `payout_scheme: half_gun`: on a discard win the discarder pays 2 x base
and each of the other two pays 1 x base; on a self-draw each pays 2 x base. The winner
collects 4 x base (discard) or 6 x base (self-draw) as before, so the EV bot's value
model, its correction tables and L (a mean over all non-winners) are unchanged. The old
rule is `payout_scheme: full_gun` (the default when the key is missing). Every simulator
result before 2026-12-03 used full gun. Saves made before the change are refused (the
rules hash changed).

**Self-draw pays single (changed 2026-12-08).** `self_draw_pay: 1`: on a self-draw each other
player pays 1 x base, because the self-draw fan already raises the base (paying double as
well counted it twice). The winner collects 3 x base. The EV bot's value model used to have
6 x base built in for a self-draw; it now reads the rule (`winner_take` in `payouts.py`,
`H.winnerTake` in the engine). All four table sets were refitted under the new payment on
2026-12-08/09 (standard: `simulator/results/std1209c`; see `simulator/DESIGN.md` section 6).

**Scoring and How to Play (2026-12-10).** A Scoring button in the top bar (and "Scoring and
rules" on the start screen) opens a popup on the Scoring tab: what each hand and bonus is worth,
with example hands, built from the current game's rules and house rules (`app/ui/rules.js`). The
How to Play tab next to it explains the game. Test: `node app/tests/rules-card-test.js` (every
example hand is scored by the engine and must earn the item it shows).

**Low-fan points and multiplayer fixes (2026-12-10).** A 1-fan win pays 2 base points and a
2-fan win pays 4 (they paid 0 before); the 1- and 2-fan minimum tables were refitted
(`simulator/results/minfan1q`, `minfan2q`). Online play: claim questions are private (no
"waiting for" or highlight on a seat that could claim) and every discard pauses at least 1.5 s
while two or more people play; a friend whose browser lost its seat key gets their away seat back
by joining with the same name; a connection gets 30 s of silence before it counts as dropped, and
the keep-alive pings run in a worker so a background tab keeps them going. In games with a turn or claim
timer any person can pause (top-bar Pause); the clocks stop until 3 people, or everyone here if
fewer, press Play.

**Scarce tiles in the win chance (2026-12-10).** Steps that need specific scarce tiles (a jade
hand's Green dragons, value-honour pungs) use those tiles' live copies; all table sets refitted
(`simulator/results/std1210`, `minfan1h`, `minfan2h`, `kong3h`; see `simulator/DESIGN.md` section 2).

**End-of-hand screen (2026-12-09).** The winning hand is shown split into its sets, in suit
order with the pair last, and the highlighted winning tile sits inside the set it completed
(`winGroups` in `app/ui/session.js`; test `node app/tests/win-groups-test.js`). Saves made before the change are refused (the rules hash changed).
`self_draw_pay: 2` (the default when the key is missing) is the old rule.

## Discard estimate recalibrated (changed 2026-12-04)

The coach ranked breaking a 4-5 Characters pair of neighbours above dropping an isolated
6 Dots. The win-chance chain reused this hand's useful-tile count for every later step, so
scattered hands looked fast. Later steps now use a progress table measured from hands that
had just moved one step closer, and the correction curves are keyed by stage (turns left)
instead of distance. Tables were refitted (win bots 3 x 1000, EV bots 4 x 1000) and copied
into the app, so bots and coach use the same estimate. Details and the tests that guard it
(held-out reliability buckets, replay ranking) are in `simulator/DESIGN.md`, section 2.
Held-out report: `simulator/results/ev/heldout/reliability.md`.

Later the same day, the user's coach screenshots found two more problems, both now fixed:
- Claims were judged as if a draw still followed, so a chow that only swapped a concealed set
  for an exposed one looked free.
- The correction curves jumped between 12 and 13 turns left.

The positions are in `app/tests/coach-positions.json`.

The loss charged when an opponent wins is now fitted per target family and stage, not fixed (L = 39.03), and claims are compared to passing over the same targets. The coach's EV error in stress replays fell from +11.6 to +1.6 points. See `simulator/results/flush_fix_report.md`.

Since 2026-12-08:
- **Win chance.** The coach's win chance counts backup targets (any-target blend fitted from self-play, `simulator/results/ev/blend_A.json`). The target's own chance is in its own column.
- **Bot option.** The EV bot can score backups too, with `multiTarget` or the bot type `ev_multi`. This is off by default: decision replays found no clear gain. See `simulator/DESIGN.md` section 2.
- **Fan counter.** Your panel shows the fan you already have from extras: flowers, dragon and wind pungs (`node app/tests/fan-extras-test.js`).
- **Kong house rule.** Scoring supports a flat +1 fan per kong, on top of normal scoring, as `house_rules.kong_fan: {enabled, fan}` in both scorers. The key is not in `config.yaml`, so the rule is off by default and saves stay valid.
- **House rules menu.** The new-game screen picks the minimum fan (1, 2 or 3), the kong +1 fan rule, and whether missing suit, seven pairs and Jade/Ruby/Pearl dragons score. The choice is saved with the game and shown in the top bar. The 1-fan minimum, 2-fan minimum and kong +1 fan rules each have their own fitted tables, and the bots and the coach pick them automatically. A mix without its own tables (for example 1-fan plus kong) uses the closest set, and the menu says it is not fully tuned. How the sets are fitted: `simulator/DESIGN.md` section 6. Test: `node app/tests/house-rules-test.js`.

## Deal rotation (changed 2026-12-04)

`config.yaml` has `deal_rotation: every_hand`, so the deal passes after every hand. A wind
round is exactly 4 hands, and a full game is 16. The old rule is `deal_rotation: dealer_keeps`,
the default when the key is missing: the dealer keeps the deal on a dealer win or a wall game.
Saves made before the change are refused (the rules hash changed).

**Claim timer off (2026-12-10).** The host can set the claim window to Off in the lobby: each
discard then waits until everyone who can claim it has answered (bots answer at once). With both
timers off there is no Pause button.
