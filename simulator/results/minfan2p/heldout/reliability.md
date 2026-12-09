# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 106515 in 2000 rounds
- Mean predicted 20.60%, actual 21.06%
- Brier score 0.1428 (always guessing the average rate scores 0.1662; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 4.2 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10568 (1941) | 47.3% | 47.0% | 45.2 to 49.0% | +0.3 pp | yes |
| 1 | 21662 (1983) | 26.2% | 26.2% | 25.3 to 27.2% | -0.0 pp | yes |
| 2 | 23470 (1994) | 19.2% | 19.8% | 19.1 to 20.5% | -0.6 pp | yes |
| 3 | 21997 (1995) | 15.8% | 16.4% | 15.8 to 17.2% | -0.6 pp | yes |
| 4 | 28818 (1997) | 11.4% | 12.3% | 11.5 to 12.9% | -0.8 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 10216 (888) | 13.2% | 13.4% | 12.5 to 14.5% | -0.2 pp | yes |
| 5-8 | 20495 (1565) | 20.7% | 20.4% | 19.9 to 21.0% | +0.2 pp | yes |
| 9-12 | 29357 (1951) | 21.9% | 22.1% | 21.7 to 22.5% | -0.1 pp | yes |
| 13+ | 46447 (2000) | 21.4% | 22.4% | 22.0 to 22.7% | -1.0 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 7117 (1004) | 0.5% | 0.5% | 0.3 to 0.8% | +0.0 pp | yes |
| 2 to 5% | 6091 (1388) | 3.6% | 3.0% | 2.4 to 3.8% | +0.6 pp | yes |
| 5 to 10% | 15953 (1843) | 7.8% | 7.1% | 6.3 to 8.0% | +0.6 pp | yes |
| 10 to 15% | 16575 (1947) | 12.6% | 13.6% | 12.8 to 14.4% | -1.0 pp | yes |
| 15 to 20% | 14955 (1966) | 17.3% | 18.6% | 17.7 to 19.5% | -1.2 pp | yes |
| 20 to 30% | 22253 (1992) | 24.8% | 25.6% | 24.6 to 26.6% | -0.9 pp | yes |
| 30 to 40% | 12149 (1873) | 34.3% | 35.5% | 34.1 to 36.7% | -1.2 pp | yes |
| 40 to 60% | 8557 (1717) | 48.3% | 47.9% | 45.8 to 49.7% | +0.4 pp | yes |
| 60 to 100% | 2865 (973) | 68.3% | 66.9% | 64.0 to 69.9% | +1.4 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 11 (8) | 0.0% | 0.0% | 0.0 to 0.0% | +0.0 pp | yes |
| 2 to 5% | 5 (3) | 4.0% | 0.0% | 0.0 to 0.0% | +4.0 pp | **no** |
| 5 to 10% | 95 (66) | 8.2% | 10.5% | 4.0 to 18.0% | -2.3 pp | yes |
| 10 to 15% | 276 (172) | 13.4% | 17.0% | 12.3 to 22.4% | -3.7 pp | yes |
| 15 to 20% | 486 (275) | 17.5% | 15.8% | 12.4 to 20.0% | +1.6 pp | yes |
| 20 to 30% | 990 (475) | 25.2% | 25.7% | 22.3 to 29.3% | -0.4 pp | yes |
| 30 to 40% | 1702 (715) | 35.6% | 39.1% | 36.2 to 42.0% | -3.5 pp | **no** |
| 40 to 60% | 4330 (1278) | 50.3% | 48.7% | 46.1 to 51.1% | +1.6 pp | yes |
| 60 to 100% | 2673 (957) | 68.7% | 67.5% | 64.2 to 70.7% | +1.2 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 911 (337) | 0.1% | 0.5% | 0.0 to 1.1% | -0.5 pp | yes |
| 2 to 5% | 618 (367) | 3.7% | 4.2% | 2.6 to 6.0% | -0.5 pp | yes |
| 5 to 10% | 1714 (712) | 7.9% | 8.2% | 6.7 to 9.8% | -0.4 pp | yes |
| 10 to 15% | 2034 (899) | 12.7% | 12.7% | 11.1 to 14.1% | -0.1 pp | yes |
| 15 to 20% | 2471 (1077) | 17.4% | 17.5% | 15.7 to 19.3% | -0.1 pp | yes |
| 20 to 30% | 5059 (1443) | 25.2% | 25.9% | 24.3 to 27.6% | -0.6 pp | yes |
| 30 to 40% | 5148 (1484) | 34.6% | 33.9% | 32.0 to 35.6% | +0.8 pp | yes |
| 40 to 60% | 3517 (1106) | 46.9% | 47.0% | 44.3 to 49.3% | -0.1 pp | yes |
| 60 to 100% | 190 (99) | 63.5% | 59.5% | 48.1 to 70.4% | +4.0 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1553 (470) | 0.6% | 0.8% | 0.3 to 1.3% | -0.2 pp | yes |
| 2 to 5% | 1546 (689) | 3.4% | 3.0% | 1.9 to 4.0% | +0.4 pp | yes |
| 5 to 10% | 3099 (1108) | 7.7% | 7.4% | 6.2 to 8.6% | +0.3 pp | yes |
| 10 to 15% | 3251 (1345) | 12.5% | 13.0% | 11.5 to 14.4% | -0.5 pp | yes |
| 15 to 20% | 2956 (1404) | 17.4% | 17.8% | 16.2 to 19.5% | -0.4 pp | yes |
| 20 to 30% | 6079 (1704) | 25.1% | 25.2% | 23.8 to 26.5% | -0.1 pp | yes |
| 30 to 40% | 4279 (1479) | 34.1% | 36.1% | 34.1 to 37.9% | -2.1 pp | yes |
| 40 to 60% | 705 (421) | 42.8% | 47.0% | 42.7 to 51.4% | -4.2 pp | yes |
| 60 to 100% | 2 (2) | 61.6% | 50.0% | 0.0 to 100.0% | +11.6 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2111 (585) | 0.6% | 0.5% | 0.1 to 1.1% | +0.1 pp | yes |
| 2 to 5% | 1550 (735) | 3.6% | 3.3% | 2.2 to 4.4% | +0.3 pp | yes |
| 5 to 10% | 3251 (1229) | 7.6% | 7.2% | 5.9 to 8.5% | +0.4 pp | yes |
| 10 to 15% | 3425 (1424) | 12.5% | 13.2% | 11.7 to 14.7% | -0.7 pp | yes |
| 15 to 20% | 3522 (1504) | 17.5% | 18.0% | 16.5 to 19.5% | -0.5 pp | yes |
| 20 to 30% | 7113 (1859) | 25.1% | 26.2% | 25.0 to 27.4% | -1.1 pp | yes |
| 30 to 40% | 1020 (645) | 31.4% | 35.4% | 32.0 to 38.9% | -4.0 pp | **no** |
| 40 to 60% | 5 (5) | 41.0% | 20.0% | 0.0 to 60.0% | +21.0 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2531 (589) | 0.6% | 0.3% | 0.1 to 0.6% | +0.3 pp | yes |
| 2 to 5% | 2372 (949) | 3.7% | 2.6% | 1.7 to 3.6% | +1.1 pp | yes |
| 5 to 10% | 7794 (1614) | 7.8% | 6.7% | 5.9 to 7.6% | +1.1 pp | yes |
| 10 to 15% | 7589 (1777) | 12.6% | 14.2% | 13.0 to 15.4% | -1.6 pp | yes |
| 15 to 20% | 5520 (1778) | 17.2% | 20.1% | 19.0 to 21.4% | -2.9 pp | yes |
| 20 to 30% | 3012 (1398) | 22.6% | 24.9% | 23.2 to 26.8% | -2.3 pp | yes |

