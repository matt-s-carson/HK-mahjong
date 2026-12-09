# HK Mahjong simulation: all pairs vs 3-fan minimum

Python 3, standard library only. Rules and fan values live in `config.yaml`.

```
python3 -m unittest discover -s tests -t .          # 83 tests: scorer fixtures, shanten brute force, engine invariants, adaptive bot
python3 experiment.py --deals 10000  --seed-start 1      --workers 2 --out results/deals_10k.csv
python3 experiment.py --deals 100000 --seed-start 100001 --workers 2 --out results/deals.csv
python3 experiment.py --deals 1000000 --seed-start 1000001 --workers 8 --out results/deals_1m.csv   # not run here
python3 analysis.py results/deals.csv --out results/summary.md
```

Options: `--tiers 1 2 3`, `--policies A B`, `--config path`, `--check` (tile-conservation asserts every turn).
Each run writes `<out>_meta.json` with seed range, config hash and code version.
Same seed + config gives byte-identical CSV regardless of worker count.

| File | Role |
|---|---|
| `tiles.py` | Tile kinds, 144-tile wall, seeded shuffle, front/back draws |
| `hand.py` | Shanten (standard, seven pairs, thirteen orphans), ukeire, decomposition, target plans |
| `scoring.py` | Fan calculator from `config.yaml`; `min_fan` legality; no cap |
| `game.py` | One-hand state machine: deal, flowers, draws, calls (win > pung/kong > chow), kongs, robbing, wall game |
| `bots/` | `random_bot.py` (tier 1), `greedy_bot.py` (tier 2), `target_bot.py` (tier 3) |
| `experiment.py` | Paired runs on shared walls; CSV output |
| `analysis.py` | Wilson CIs, paired A−B differences, summary markdown |
| `yaml_lite.py` | Minimal YAML reader (PyYAML is not standard library) |

Tile notation in tests: `123m` characters, `456p` dots, `789s` bamboo, `1z-4z` E S W N, `5z` Red, `6z` Green, `7z` White, `1f-4f` flowers, `1x-4x` seasons.

## Adaptive table (four identical bots; see DESIGN.md)

```
python3 calibrate.py --deals 500 --passes 2 --seed-start 900001   # pilot -> results/calibration.json
python3 table_sim.py --deals 10000 --seed-start 1       # -> results/table/rounds.csv, players.csv
python3 table_analysis.py results/table                 # -> results/table/summary.md
```

| File | Role |
|---|---|
| `estimator.py` | Win-chance estimate per target; calibration lookup |
| `safety.py` | Public-information reads for high-fan threats |
| `bots/adaptive_bot.py` | Target choice, hysteresis, safety withholding, claims, kongs |
| `labels.py` | Main label and combination for each winning hand |
| `calibrate.py`, `table_sim.py`, `table_analysis.py` | Pilot, main run, summary |
