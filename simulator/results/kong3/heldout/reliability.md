# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 102350 in 2000 rounds
- Mean predicted 23.38%, actual 21.79%
- Brier score 0.1482 (always guessing the average rate scores 0.1704; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 11 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 8.3 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 12254 (1971) | 47.0% | 43.2% | 41.6 to 44.9% | +3.8 pp | **no** |
| 1 | 24249 (1985) | 26.3% | 24.1% | 23.2 to 25.0% | +2.3 pp | yes |
| 2 | 24948 (1993) | 20.3% | 18.0% | 17.3 to 18.7% | +2.4 pp | yes |
| 3 | 19772 (1995) | 18.1% | 17.3% | 16.6 to 18.0% | +0.8 pp | yes |
| 4 | 21127 (1989) | 14.9% | 15.5% | 14.8 to 16.2% | -0.6 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 8632 (794) | 15.7% | 14.2% | 13.1 to 15.2% | +1.6 pp | yes |
| 5-8 | 18605 (1495) | 22.8% | 20.8% | 20.3 to 21.3% | +1.9 pp | yes |
| 9-12 | 28494 (1908) | 25.2% | 22.5% | 22.2 to 22.9% | +2.6 pp | yes |
| 13+ | 46619 (2000) | 24.0% | 23.1% | 22.8 to 23.4% | +0.8 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2945 (636) | 0.5% | 0.9% | 0.3 to 1.5% | -0.4 pp | yes |
| 2 to 5% | 4700 (1074) | 3.8% | 2.7% | 2.0 to 3.6% | +1.1 pp | yes |
| 5 to 10% | 11209 (1677) | 7.6% | 7.2% | 6.4 to 8.2% | +0.4 pp | yes |
| 10 to 15% | 14424 (1918) | 12.6% | 11.5% | 10.6 to 12.4% | +1.1 pp | yes |
| 15 to 20% | 17171 (1977) | 17.4% | 16.2% | 15.4 to 16.9% | +1.2 pp | yes |
| 20 to 30% | 24393 (1993) | 24.6% | 22.1% | 21.3 to 22.9% | +2.5 pp | yes |
| 30 to 40% | 13297 (1935) | 34.5% | 32.3% | 31.1 to 33.6% | +2.2 pp | yes |
| 40 to 60% | 10895 (1820) | 47.6% | 45.4% | 43.8 to 47.1% | +2.2 pp | yes |
| 60 to 100% | 3316 (1106) | 69.4% | 68.2% | 65.5 to 71.2% | +1.1 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 47 (27) | 0.4% | 0.0% | 0.0 to 0.0% | +0.4 pp | yes |
| 2 to 5% | 56 (31) | 3.5% | 0.0% | 0.0 to 0.0% | +3.5 pp | **no** |
| 5 to 10% | 197 (113) | 7.9% | 5.1% | 2.0 to 9.0% | +2.8 pp | yes |
| 10 to 15% | 404 (214) | 12.3% | 8.7% | 5.6 to 12.0% | +3.7 pp | **no** |
| 15 to 20% | 233 (170) | 17.6% | 11.2% | 7.5 to 15.5% | +6.5 pp | **no** |
| 20 to 30% | 1514 (549) | 25.5% | 17.2% | 14.8 to 19.9% | +8.3 pp | **no** |
| 30 to 40% | 1501 (654) | 35.2% | 30.5% | 27.2 to 34.0% | +4.7 pp | **no** |
| 40 to 60% | 5185 (1328) | 49.4% | 45.7% | 43.4 to 48.0% | +3.7 pp | **no** |
| 60 to 100% | 3117 (1089) | 69.5% | 68.3% | 65.6 to 71.1% | +1.3 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 956 (328) | 0.2% | 0.7% | 0.1 to 1.5% | -0.6 pp | yes |
| 2 to 5% | 1019 (414) | 4.2% | 3.3% | 2.1 to 4.8% | +0.8 pp | yes |
| 5 to 10% | 2014 (730) | 7.2% | 6.8% | 5.4 to 8.3% | +0.4 pp | yes |
| 10 to 15% | 2260 (937) | 12.7% | 10.4% | 8.8 to 12.0% | +2.3 pp | yes |
| 15 to 20% | 2565 (1078) | 17.4% | 15.6% | 14.0 to 17.1% | +1.8 pp | yes |
| 20 to 30% | 5625 (1511) | 25.1% | 22.3% | 21.1 to 23.7% | +2.7 pp | yes |
| 30 to 40% | 4752 (1501) | 34.8% | 30.7% | 28.9 to 32.4% | +4.1 pp | **no** |
| 40 to 60% | 4859 (1383) | 46.6% | 44.7% | 42.5 to 46.9% | +1.8 pp | yes |
| 60 to 100% | 199 (110) | 66.8% | 67.8% | 56.3 to 76.2% | -1.1 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 835 (290) | 0.6% | 0.7% | 0.1 to 1.6% | -0.2 pp | yes |
| 2 to 5% | 1853 (674) | 3.7% | 2.6% | 1.8 to 3.7% | +1.1 pp | yes |
| 5 to 10% | 3052 (1066) | 7.4% | 6.3% | 5.2 to 7.5% | +1.1 pp | yes |
| 10 to 15% | 3405 (1321) | 12.7% | 10.7% | 9.5 to 12.0% | +1.9 pp | yes |
| 15 to 20% | 3242 (1421) | 17.4% | 14.2% | 12.8 to 15.6% | +3.2 pp | **no** |
| 20 to 30% | 6606 (1739) | 25.1% | 20.6% | 19.3 to 21.8% | +4.5 pp | **no** |
| 30 to 40% | 5114 (1627) | 34.4% | 32.4% | 30.9 to 34.1% | +2.0 pp | yes |
| 40 to 60% | 841 (505) | 42.1% | 46.6% | 42.3 to 50.5% | -4.5 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 597 (264) | 0.9% | 1.5% | 0.3 to 2.8% | -0.6 pp | yes |
| 2 to 5% | 1177 (531) | 3.6% | 2.8% | 1.6 to 4.3% | +0.8 pp | yes |
| 5 to 10% | 2524 (1022) | 7.6% | 6.8% | 5.5 to 8.2% | +0.8 pp | yes |
| 10 to 15% | 3101 (1347) | 12.6% | 11.2% | 9.9 to 12.7% | +1.4 pp | yes |
| 15 to 20% | 3890 (1583) | 17.5% | 16.1% | 14.7 to 17.6% | +1.3 pp | yes |
| 20 to 30% | 6578 (1792) | 24.7% | 23.1% | 21.7 to 24.4% | +1.6 pp | yes |
| 30 to 40% | 1895 (1002) | 33.6% | 37.5% | 34.8 to 40.4% | -4.0 pp | **no** |
| 40 to 60% | 10 (9) | 40.7% | 80.0% | 54.5 to 100.0% | -39.3 pp | **no** |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 510 (181) | 0.8% | 0.8% | 0.0 to 2.5% | -0.0 pp | yes |
| 2 to 5% | 595 (326) | 3.6% | 1.8% | 0.7 to 3.1% | +1.8 pp | yes |
| 5 to 10% | 3422 (1119) | 8.1% | 8.8% | 7.4 to 10.3% | -0.8 pp | yes |
| 10 to 15% | 5254 (1610) | 12.6% | 12.8% | 11.5 to 14.2% | -0.2 pp | yes |
| 15 to 20% | 7241 (1860) | 17.3% | 17.5% | 16.5 to 18.6% | -0.2 pp | yes |
| 20 to 30% | 4070 (1585) | 22.7% | 24.6% | 23.3 to 26.2% | -2.0 pp | yes |
| 30 to 40% | 35 (35) | 31.2% | 48.6% | 31.4 to 65.7% | -17.4 pp | **no** |

