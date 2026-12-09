# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 106555 in 2000 rounds
- Mean predicted 20.26%, actual 21.28%
- Brier score 0.1418 (always guessing the average rate scores 0.1675; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 8 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 10.1 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10762 (1948) | 46.4% | 48.2% | 46.3 to 50.1% | -1.8 pp | yes |
| 1 | 22358 (1979) | 24.7% | 25.6% | 24.6 to 26.6% | -0.9 pp | yes |
| 2 | 22726 (1991) | 19.3% | 20.6% | 19.8 to 21.4% | -1.3 pp | yes |
| 3 | 20404 (1992) | 15.4% | 16.8% | 16.0 to 17.5% | -1.4 pp | yes |
| 4 | 30305 (1996) | 11.7% | 12.1% | 11.5 to 12.6% | -0.3 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 10181 (880) | 13.0% | 13.9% | 13.0 to 14.9% | -0.9 pp | yes |
| 5-8 | 20260 (1572) | 19.9% | 20.5% | 19.9 to 21.0% | -0.5 pp | yes |
| 9-12 | 29218 (1931) | 21.6% | 22.2% | 21.8 to 22.7% | -0.6 pp | yes |
| 13+ | 46896 (2000) | 21.1% | 22.6% | 22.3 to 23.0% | -1.5 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 6040 (938) | 0.5% | 0.7% | 0.4 to 1.1% | -0.2 pp | yes |
| 2 to 5% | 6405 (1380) | 3.7% | 3.1% | 2.5 to 4.0% | +0.5 pp | yes |
| 5 to 10% | 16629 (1840) | 7.5% | 7.0% | 6.3 to 7.7% | +0.5 pp | yes |
| 10 to 15% | 16999 (1959) | 12.6% | 12.7% | 11.9 to 13.6% | -0.1 pp | yes |
| 15 to 20% | 16153 (1972) | 17.3% | 17.8% | 16.9 to 18.8% | -0.6 pp | yes |
| 20 to 30% | 22068 (1984) | 24.7% | 26.7% | 25.8 to 27.6% | -2.0 pp | yes |
| 30 to 40% | 11364 (1855) | 34.5% | 37.5% | 36.1 to 38.9% | -3.0 pp | **no** |
| 40 to 60% | 8207 (1668) | 47.5% | 50.7% | 48.8 to 52.8% | -3.2 pp | **no** |
| 60 to 100% | 2690 (959) | 69.8% | 71.3% | 67.9 to 74.1% | -1.5 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 52 (31) | 0.7% | 0.0% | 0.0 to 0.0% | +0.7 pp | yes |
| 2 to 5% | 65 (39) | 3.7% | 4.6% | 0.0 to 12.0% | -1.0 pp | yes |
| 5 to 10% | 151 (94) | 7.6% | 7.9% | 3.8 to 13.5% | -0.3 pp | yes |
| 10 to 15% | 285 (182) | 13.0% | 15.4% | 10.8 to 20.4% | -2.5 pp | yes |
| 15 to 20% | 537 (289) | 17.9% | 19.2% | 15.2 to 23.0% | -1.2 pp | yes |
| 20 to 30% | 1174 (516) | 24.5% | 27.3% | 23.7 to 30.8% | -2.8 pp | yes |
| 30 to 40% | 1441 (677) | 35.6% | 37.3% | 34.2 to 40.5% | -1.7 pp | yes |
| 40 to 60% | 4451 (1252) | 49.8% | 51.7% | 49.5 to 53.9% | -1.9 pp | yes |
| 60 to 100% | 2606 (951) | 70.0% | 71.5% | 68.6 to 74.7% | -1.5 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1236 (381) | 0.3% | 0.7% | 0.2 to 1.4% | -0.4 pp | yes |
| 2 to 5% | 865 (429) | 3.7% | 4.7% | 2.8 to 6.7% | -1.1 pp | yes |
| 5 to 10% | 1946 (721) | 7.5% | 7.1% | 5.7 to 8.7% | +0.3 pp | yes |
| 10 to 15% | 2035 (896) | 12.6% | 13.6% | 11.7 to 15.5% | -1.0 pp | yes |
| 15 to 20% | 2558 (1073) | 17.4% | 17.7% | 16.1 to 19.4% | -0.3 pp | yes |
| 20 to 30% | 5282 (1451) | 25.3% | 25.2% | 23.7 to 26.7% | +0.1 pp | yes |
| 30 to 40% | 5088 (1447) | 34.8% | 35.8% | 34.1 to 37.7% | -1.0 pp | yes |
| 40 to 60% | 3266 (1080) | 45.1% | 49.3% | 46.3 to 51.9% | -4.1 pp | **no** |
| 60 to 100% | 82 (51) | 63.8% | 63.4% | 48.8 to 76.3% | +0.4 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1346 (435) | 0.6% | 0.7% | 0.3 to 1.4% | -0.1 pp | yes |
| 2 to 5% | 1474 (692) | 3.6% | 3.8% | 2.5 to 5.2% | -0.2 pp | yes |
| 5 to 10% | 2959 (1098) | 7.5% | 7.6% | 6.1 to 9.1% | -0.0 pp | yes |
| 10 to 15% | 3034 (1279) | 12.6% | 13.2% | 11.7 to 14.8% | -0.6 pp | yes |
| 15 to 20% | 2915 (1332) | 17.5% | 16.7% | 15.2 to 18.4% | +0.8 pp | yes |
| 20 to 30% | 6539 (1694) | 25.3% | 26.3% | 25.0 to 27.8% | -1.1 pp | yes |
| 30 to 40% | 3970 (1433) | 33.9% | 38.7% | 36.6 to 40.8% | -4.8 pp | **no** |
| 40 to 60% | 487 (310) | 42.2% | 51.5% | 45.6 to 57.3% | -9.3 pp | **no** |
| 60 to 100% | 2 (2) | 61.2% | 100.0% | 100.0 to 100.0% | -38.8 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1652 (489) | 0.6% | 1.0% | 0.4 to 1.6% | -0.4 pp | yes |
| 2 to 5% | 1570 (741) | 3.7% | 3.0% | 1.9 to 4.1% | +0.7 pp | yes |
| 5 to 10% | 3374 (1209) | 7.5% | 7.3% | 6.1 to 8.5% | +0.2 pp | yes |
| 10 to 15% | 3132 (1382) | 12.5% | 12.5% | 10.9 to 13.9% | +0.0 pp | yes |
| 15 to 20% | 3683 (1522) | 17.5% | 17.3% | 16.0 to 18.9% | +0.1 pp | yes |
| 20 to 30% | 6218 (1788) | 24.4% | 28.1% | 26.7 to 29.4% | -3.7 pp | **no** |
| 30 to 40% | 772 (467) | 33.4% | 43.5% | 38.2 to 48.4% | -10.1 pp | **no** |
| 40 to 60% | 3 (3) | 40.3% | 66.7% | 0.0 to 100.0% | -26.4 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1754 (492) | 0.6% | 0.5% | 0.1 to 1.0% | +0.1 pp | yes |
| 2 to 5% | 2431 (895) | 3.7% | 2.2% | 1.4 to 3.0% | +1.5 pp | yes |
| 5 to 10% | 8199 (1591) | 7.5% | 6.6% | 5.8 to 7.6% | +0.9 pp | yes |
| 10 to 15% | 8513 (1825) | 12.6% | 12.3% | 11.3 to 13.3% | +0.4 pp | yes |
| 15 to 20% | 6460 (1789) | 16.9% | 18.6% | 17.3 to 19.7% | -1.7 pp | yes |
| 20 to 30% | 2855 (1319) | 22.7% | 27.2% | 25.2 to 29.1% | -4.5 pp | **no** |
| 30 to 40% | 93 (71) | 31.3% | 32.3% | 21.8 to 43.2% | -0.9 pp | yes |

