# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 108335 in 2000 rounds
- Mean predicted 21.21%, actual 21.30%
- Brier score 0.1477 (always guessing the average rate scores 0.1676; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 1 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 3.1 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 11334 (1966) | 46.6% | 44.7% | 42.9 to 46.5% | +1.9 pp | yes |
| 1 | 24276 (1984) | 24.4% | 23.6% | 22.6 to 24.6% | +0.8 pp | yes |
| 2 | 23546 (1986) | 18.7% | 18.7% | 18.0 to 19.6% | -0.0 pp | yes |
| 3 | 22191 (1997) | 16.5% | 17.1% | 16.5 to 17.9% | -0.6 pp | yes |
| 4 | 26988 (1997) | 13.8% | 15.1% | 14.3 to 15.8% | -1.3 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 10424 (921) | 15.1% | 13.8% | 12.9 to 14.6% | +1.3 pp | yes |
| 5-8 | 20902 (1599) | 21.6% | 20.9% | 20.4 to 21.3% | +0.7 pp | yes |
| 9-12 | 29714 (1936) | 22.6% | 22.2% | 21.9 to 22.6% | +0.4 pp | yes |
| 13+ | 47295 (2000) | 21.5% | 22.6% | 22.2 to 22.9% | -1.0 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 4496 (814) | 0.6% | 0.9% | 0.5 to 1.3% | -0.4 pp | yes |
| 2 to 5% | 5390 (1265) | 3.6% | 4.5% | 3.6 to 5.5% | -1.0 pp | yes |
| 5 to 10% | 13761 (1785) | 7.8% | 8.8% | 7.8 to 9.7% | -1.0 pp | yes |
| 10 to 15% | 18064 (1954) | 12.6% | 13.0% | 12.2 to 13.8% | -0.4 pp | yes |
| 15 to 20% | 18928 (1984) | 17.3% | 18.0% | 17.2 to 18.7% | -0.7 pp | yes |
| 20 to 30% | 24450 (1986) | 24.5% | 24.3% | 23.5 to 25.2% | +0.1 pp | yes |
| 30 to 40% | 11713 (1876) | 34.4% | 33.2% | 31.9 to 34.6% | +1.2 pp | yes |
| 40 to 60% | 8795 (1754) | 48.2% | 46.5% | 44.7 to 48.4% | +1.6 pp | yes |
| 60 to 100% | 2738 (970) | 68.8% | 69.5% | 66.3 to 73.0% | -0.7 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 46 (22) | 0.7% | 4.3% | 0.0 to 12.9% | -3.6 pp | yes |
| 2 to 5% | 46 (23) | 3.2% | 13.0% | 0.0 to 31.9% | -9.8 pp | yes |
| 5 to 10% | 138 (80) | 7.9% | 4.3% | 1.4 to 8.4% | +3.5 pp | yes |
| 10 to 15% | 252 (154) | 12.6% | 10.7% | 6.7 to 15.3% | +1.9 pp | yes |
| 15 to 20% | 674 (329) | 17.7% | 16.2% | 12.9 to 20.1% | +1.5 pp | yes |
| 20 to 30% | 1021 (488) | 24.8% | 22.3% | 19.3 to 25.9% | +2.5 pp | yes |
| 30 to 40% | 1630 (717) | 35.8% | 33.5% | 30.4 to 36.4% | +2.3 pp | yes |
| 40 to 60% | 4843 (1319) | 50.2% | 47.0% | 44.8 to 49.3% | +3.1 pp | **no** |
| 60 to 100% | 2684 (965) | 69.0% | 69.3% | 66.3 to 72.3% | -0.4 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1048 (363) | 0.2% | 0.9% | 0.3 to 1.6% | -0.7 pp | yes |
| 2 to 5% | 922 (444) | 3.5% | 4.7% | 2.8 to 6.9% | -1.1 pp | yes |
| 5 to 10% | 2177 (766) | 7.6% | 7.8% | 6.3 to 9.2% | -0.1 pp | yes |
| 10 to 15% | 2763 (1017) | 12.6% | 11.6% | 10.0 to 13.2% | +1.0 pp | yes |
| 15 to 20% | 2964 (1164) | 17.4% | 17.6% | 16.0 to 19.2% | -0.2 pp | yes |
| 20 to 30% | 5901 (1524) | 25.1% | 23.7% | 22.3 to 25.1% | +1.3 pp | yes |
| 30 to 40% | 4909 (1475) | 34.7% | 32.4% | 30.7 to 34.4% | +2.3 pp | yes |
| 40 to 60% | 3538 (1138) | 46.2% | 46.2% | 43.4 to 49.1% | +0.0 pp | yes |
| 60 to 100% | 54 (34) | 62.9% | 77.8% | 58.1 to 93.8% | -14.8 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1185 (390) | 0.7% | 0.6% | 0.2 to 1.1% | +0.1 pp | yes |
| 2 to 5% | 1787 (721) | 3.4% | 3.4% | 2.2 to 4.7% | +0.0 pp | yes |
| 5 to 10% | 2955 (1095) | 7.6% | 7.5% | 6.1 to 8.7% | +0.2 pp | yes |
| 10 to 15% | 3426 (1387) | 12.5% | 11.6% | 10.3 to 12.8% | +0.9 pp | yes |
| 15 to 20% | 3635 (1475) | 17.5% | 18.0% | 16.5 to 19.5% | -0.6 pp | yes |
| 20 to 30% | 6378 (1731) | 24.9% | 24.9% | 23.5 to 26.3% | -0.0 pp | yes |
| 30 to 40% | 3769 (1402) | 34.1% | 34.5% | 32.5 to 36.5% | -0.4 pp | yes |
| 40 to 60% | 411 (267) | 42.2% | 43.8% | 38.0 to 50.1% | -1.6 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1293 (433) | 0.8% | 1.5% | 0.7 to 2.5% | -0.7 pp | yes |
| 2 to 5% | 1365 (657) | 3.5% | 4.1% | 2.8 to 5.4% | -0.6 pp | yes |
| 5 to 10% | 2982 (1218) | 7.7% | 8.9% | 7.7 to 10.2% | -1.2 pp | yes |
| 10 to 15% | 4071 (1518) | 12.5% | 12.9% | 11.8 to 14.3% | -0.4 pp | yes |
| 15 to 20% | 4279 (1610) | 17.5% | 17.6% | 16.4 to 19.1% | -0.2 pp | yes |
| 20 to 30% | 6803 (1814) | 24.3% | 25.4% | 24.1 to 26.6% | -1.1 pp | yes |
| 30 to 40% | 1395 (796) | 32.7% | 32.0% | 29.0 to 34.9% | +0.7 pp | yes |
| 40 to 60% | 3 (3) | 41.3% | 100.0% | 100.0 to 100.0% | -58.7 pp | **no** |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 924 (297) | 0.5% | 0.5% | 0.1 to 1.2% | -0.1 pp | yes |
| 2 to 5% | 1270 (594) | 3.8% | 6.1% | 4.1 to 8.3% | -2.3 pp | yes |
| 5 to 10% | 5509 (1443) | 8.0% | 9.9% | 8.6 to 11.1% | -2.0 pp | yes |
| 10 to 15% | 7552 (1798) | 12.7% | 14.3% | 13.2 to 15.2% | -1.6 pp | yes |
| 15 to 20% | 7376 (1871) | 17.1% | 18.4% | 17.4 to 19.7% | -1.3 pp | yes |
| 20 to 30% | 4347 (1584) | 23.2% | 23.0% | 21.5 to 24.6% | +0.2 pp | yes |
| 30 to 40% | 10 (7) | 32.0% | 40.0% | 8.3 to 76.9% | -8.0 pp | yes |

