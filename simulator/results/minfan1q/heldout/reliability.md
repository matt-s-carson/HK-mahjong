# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 95181 in 2000 rounds
- Mean predicted 23.49%, actual 23.28%
- Brier score 0.1562 (always guessing the average rate scores 0.1786; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 51; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 4.2 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 11221 (1976) | 50.3% | 48.5% | 46.8 to 50.4% | +1.8 pp | yes |
| 1 | 20807 (1984) | 28.3% | 27.6% | 26.7 to 28.6% | +0.7 pp | yes |
| 2 | 21512 (1993) | 21.8% | 21.7% | 20.9 to 22.5% | +0.1 pp | yes |
| 3 | 17114 (1982) | 17.0% | 17.0% | 16.3 to 17.9% | -0.1 pp | yes |
| 4 | 24527 (1992) | 13.2% | 13.9% | 13.2 to 14.7% | -0.7 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 5453 (574) | 17.3% | 16.6% | 15.4 to 17.8% | +0.7 pp | yes |
| 5-8 | 15742 (1323) | 23.9% | 22.1% | 21.6 to 22.5% | +1.8 pp | yes |
| 9-12 | 27449 (1881) | 24.7% | 23.8% | 23.5 to 24.1% | +0.9 pp | yes |
| 13+ | 46537 (2000) | 23.4% | 24.2% | 23.9 to 24.4% | -0.8 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2088 (473) | 0.6% | 1.8% | 0.9 to 2.9% | -1.2 pp | yes |
| 2 to 5% | 3143 (872) | 3.7% | 4.0% | 3.0 to 5.1% | -0.4 pp | yes |
| 5 to 10% | 8337 (1578) | 7.8% | 7.7% | 6.8 to 8.8% | +0.1 pp | yes |
| 10 to 15% | 19381 (1955) | 12.7% | 12.7% | 11.9 to 13.5% | +0.0 pp | yes |
| 15 to 20% | 16421 (1970) | 17.3% | 17.0% | 16.2 to 17.9% | +0.2 pp | yes |
| 20 to 30% | 20685 (1983) | 24.5% | 24.4% | 23.5 to 25.2% | +0.1 pp | yes |
| 30 to 40% | 11279 (1860) | 34.8% | 34.9% | 33.6 to 36.2% | -0.1 pp | yes |
| 40 to 60% | 10650 (1841) | 48.0% | 46.6% | 45.1 to 48.4% | +1.3 pp | yes |
| 60 to 100% | 3197 (1093) | 68.2% | 67.4% | 64.5 to 70.2% | +0.8 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 2 to 5% | 3 (2) | 4.3% | 33.3% | 0.0 to 100.0% | -29.0 pp | yes |
| 5 to 10% | 39 (27) | 8.0% | 17.9% | 5.7 to 30.8% | -10.0 pp | yes |
| 10 to 15% | 106 (71) | 12.9% | 13.2% | 7.4 to 20.8% | -0.3 pp | yes |
| 15 to 20% | 170 (103) | 17.4% | 11.8% | 6.4 to 17.6% | +5.6 pp | yes |
| 20 to 30% | 767 (332) | 25.4% | 21.3% | 17.3 to 25.0% | +4.2 pp | **no** |
| 30 to 40% | 1736 (635) | 35.8% | 36.1% | 32.8 to 39.5% | -0.3 pp | yes |
| 40 to 60% | 5278 (1382) | 50.1% | 47.4% | 45.4 to 49.6% | +2.6 pp | yes |
| 60 to 100% | 3122 (1087) | 68.3% | 67.4% | 64.5 to 70.2% | +1.0 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 390 (157) | 0.2% | 1.5% | 0.3 to 3.0% | -1.3 pp | yes |
| 2 to 5% | 415 (236) | 3.6% | 3.1% | 1.6 to 4.8% | +0.5 pp | yes |
| 5 to 10% | 904 (419) | 7.7% | 6.3% | 4.6 to 8.1% | +1.4 pp | yes |
| 10 to 15% | 1546 (654) | 12.7% | 11.4% | 9.3 to 13.5% | +1.3 pp | yes |
| 15 to 20% | 2333 (923) | 17.6% | 15.3% | 13.6 to 17.1% | +2.4 pp | yes |
| 20 to 30% | 6086 (1453) | 24.9% | 24.2% | 22.7 to 25.6% | +0.7 pp | yes |
| 30 to 40% | 4983 (1496) | 34.6% | 34.2% | 32.4 to 35.9% | +0.5 pp | yes |
| 40 to 60% | 4075 (1253) | 46.8% | 46.8% | 44.4 to 49.1% | +0.0 pp | yes |
| 60 to 100% | 75 (48) | 62.8% | 68.0% | 53.5 to 80.9% | -5.2 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 524 (201) | 0.9% | 1.1% | 0.2 to 2.4% | -0.3 pp | yes |
| 2 to 5% | 939 (418) | 3.6% | 3.9% | 2.5 to 5.6% | -0.4 pp | yes |
| 5 to 10% | 1759 (770) | 7.7% | 7.0% | 5.4 to 8.6% | +0.6 pp | yes |
| 10 to 15% | 3524 (1241) | 12.7% | 11.9% | 10.6 to 13.5% | +0.7 pp | yes |
| 15 to 20% | 3193 (1371) | 17.3% | 17.7% | 16.2 to 19.1% | -0.3 pp | yes |
| 20 to 30% | 6148 (1700) | 24.8% | 24.3% | 23.0 to 25.6% | +0.6 pp | yes |
| 30 to 40% | 4146 (1442) | 34.8% | 35.5% | 33.7 to 37.6% | -0.8 pp | yes |
| 40 to 60% | 1279 (664) | 43.0% | 42.8% | 39.5 to 46.2% | +0.1 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 466 (217) | 0.8% | 2.4% | 0.8 to 4.1% | -1.6 pp | yes |
| 2 to 5% | 766 (382) | 3.5% | 3.8% | 2.1 to 5.5% | -0.3 pp | yes |
| 5 to 10% | 2020 (921) | 8.0% | 8.0% | 6.3 to 9.5% | -0.0 pp | yes |
| 10 to 15% | 3795 (1426) | 12.6% | 12.3% | 10.8 to 14.0% | +0.3 pp | yes |
| 15 to 20% | 3605 (1491) | 17.3% | 16.8% | 15.6 to 18.4% | +0.5 pp | yes |
| 20 to 30% | 6078 (1765) | 24.4% | 24.9% | 23.5 to 26.2% | -0.5 pp | yes |
| 30 to 40% | 366 (265) | 33.3% | 32.8% | 26.7 to 39.1% | +0.6 pp | yes |
| 40 to 60% | 18 (13) | 42.0% | 50.0% | 20.0 to 80.0% | -8.0 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 708 (240) | 0.4% | 2.0% | 0.7 to 3.7% | -1.6 pp | yes |
| 2 to 5% | 1020 (468) | 3.9% | 4.6% | 3.0 to 6.5% | -0.7 pp | yes |
| 5 to 10% | 3615 (1175) | 7.8% | 8.1% | 6.9 to 9.5% | -0.4 pp | yes |
| 10 to 15% | 10410 (1827) | 12.8% | 13.3% | 12.1 to 14.2% | -0.5 pp | yes |
| 15 to 20% | 7120 (1845) | 17.1% | 17.5% | 16.4 to 18.7% | -0.4 pp | yes |
| 20 to 30% | 1606 (985) | 21.6% | 24.8% | 22.3 to 27.1% | -3.2 pp | **no** |
| 30 to 40% | 48 (39) | 32.3% | 31.2% | 16.7 to 47.1% | +1.1 pp | yes |

