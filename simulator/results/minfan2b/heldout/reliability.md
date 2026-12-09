# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 104806 in 2000 rounds
- Mean predicted 19.37%, actual 21.06%
- Brier score 0.1394 (always guessing the average rate scores 0.1662; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 52; failed: 13 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 12.0 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10844 (1958) | 46.4% | 48.8% | 47.2 to 50.7% | -2.4 pp | yes |
| 1 | 21020 (1971) | 24.3% | 26.9% | 25.7 to 28.0% | -2.6 pp | yes |
| 2 | 21591 (1979) | 18.6% | 20.2% | 19.3 to 21.1% | -1.6 pp | yes |
| 3 | 18388 (1970) | 14.3% | 15.8% | 15.1 to 16.6% | -1.5 pp | yes |
| 4 | 32963 (1996) | 10.7% | 11.7% | 11.1 to 12.3% | -1.0 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 9944 (863) | 12.8% | 13.3% | 12.4 to 14.3% | -0.5 pp | yes |
| 5-8 | 19564 (1525) | 18.8% | 20.2% | 19.6 to 20.7% | -1.4 pp | yes |
| 9-12 | 28762 (1911) | 20.7% | 22.0% | 21.6 to 22.4% | -1.3 pp | yes |
| 13+ | 46536 (2000) | 20.2% | 22.5% | 22.1 to 22.9% | -2.3 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 6560 (977) | 0.6% | 0.7% | 0.4 to 1.0% | -0.1 pp | yes |
| 2 to 5% | 6817 (1380) | 3.6% | 3.5% | 2.8 to 4.3% | +0.1 pp | yes |
| 5 to 10% | 18358 (1884) | 7.6% | 7.6% | 6.8 to 8.3% | -0.0 pp | yes |
| 10 to 15% | 18594 (1970) | 12.5% | 13.8% | 13.0 to 14.7% | -1.3 pp | yes |
| 15 to 20% | 14495 (1971) | 17.3% | 19.0% | 18.2 to 20.0% | -1.7 pp | yes |
| 20 to 30% | 19340 (1969) | 24.3% | 26.6% | 25.6 to 27.5% | -2.2 pp | yes |
| 30 to 40% | 10485 (1800) | 34.6% | 38.3% | 36.7 to 39.8% | -3.7 pp | **no** |
| 40 to 60% | 7320 (1600) | 47.9% | 52.0% | 50.1 to 54.2% | -4.1 pp | **no** |
| 60 to 100% | 2837 (948) | 68.9% | 73.9% | 70.9 to 76.4% | -5.0 pp | **no** |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 26 (17) | 0.2% | 0.0% | 0.0 to 0.0% | +0.2 pp | yes |
| 2 to 5% | 20 (7) | 4.1% | 0.0% | 0.0 to 0.0% | +4.1 pp | **no** |
| 5 to 10% | 126 (70) | 8.2% | 4.8% | 1.5 to 8.8% | +3.4 pp | yes |
| 10 to 15% | 101 (78) | 13.1% | 17.8% | 10.9 to 27.2% | -4.7 pp | yes |
| 15 to 20% | 425 (233) | 18.2% | 16.0% | 12.1 to 19.9% | +2.2 pp | yes |
| 20 to 30% | 1323 (540) | 24.9% | 24.7% | 21.8 to 28.0% | +0.2 pp | yes |
| 30 to 40% | 2140 (793) | 35.6% | 36.6% | 34.1 to 39.3% | -1.0 pp | yes |
| 40 to 60% | 4015 (1187) | 49.6% | 53.0% | 50.4 to 55.6% | -3.4 pp | **no** |
| 60 to 100% | 2668 (938) | 69.2% | 73.7% | 70.6 to 76.6% | -4.4 pp | **no** |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 866 (310) | 0.2% | 1.2% | 0.2 to 2.3% | -1.0 pp | yes |
| 2 to 5% | 794 (395) | 3.8% | 5.5% | 3.5 to 7.6% | -1.8 pp | yes |
| 5 to 10% | 1984 (745) | 7.3% | 9.7% | 8.0 to 11.5% | -2.4 pp | yes |
| 10 to 15% | 2467 (963) | 12.4% | 14.3% | 12.5 to 16.2% | -1.9 pp | yes |
| 15 to 20% | 2149 (1026) | 17.6% | 19.0% | 17.2 to 20.9% | -1.5 pp | yes |
| 20 to 30% | 5659 (1467) | 24.8% | 27.5% | 25.9 to 29.2% | -2.6 pp | yes |
| 30 to 40% | 4218 (1351) | 34.6% | 37.8% | 35.8 to 39.7% | -3.2 pp | **no** |
| 40 to 60% | 2714 (942) | 46.6% | 50.1% | 47.2 to 53.1% | -3.5 pp | **no** |
| 60 to 100% | 169 (82) | 63.5% | 77.5% | 66.5 to 88.3% | -14.0 pp | **no** |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1323 (414) | 0.6% | 0.9% | 0.2 to 1.8% | -0.3 pp | yes |
| 2 to 5% | 1564 (651) | 3.6% | 3.6% | 2.2 to 5.3% | +0.0 pp | yes |
| 5 to 10% | 3176 (1093) | 7.5% | 8.0% | 6.8 to 9.3% | -0.6 pp | yes |
| 10 to 15% | 2833 (1208) | 12.4% | 13.2% | 11.6 to 14.6% | -0.8 pp | yes |
| 15 to 20% | 2558 (1311) | 17.5% | 17.7% | 16.1 to 19.4% | -0.2 pp | yes |
| 20 to 30% | 6373 (1691) | 24.9% | 25.5% | 23.8 to 26.8% | -0.5 pp | yes |
| 30 to 40% | 3176 (1242) | 34.1% | 40.1% | 37.9 to 42.5% | -6.0 pp | **no** |
| 40 to 60% | 588 (361) | 42.4% | 54.4% | 49.3 to 60.5% | -12.0 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1846 (543) | 0.6% | 0.6% | 0.2 to 1.0% | +0.0 pp | yes |
| 2 to 5% | 1457 (711) | 3.6% | 3.6% | 2.6 to 4.9% | -0.1 pp | yes |
| 5 to 10% | 3405 (1187) | 7.6% | 8.1% | 6.8 to 9.5% | -0.5 pp | yes |
| 10 to 15% | 3063 (1325) | 12.4% | 13.5% | 11.8 to 14.9% | -1.0 pp | yes |
| 15 to 20% | 3187 (1392) | 17.5% | 17.9% | 16.2 to 19.5% | -0.4 pp | yes |
| 20 to 30% | 4653 (1593) | 23.7% | 27.4% | 25.9 to 29.1% | -3.7 pp | **no** |
| 30 to 40% | 774 (403) | 34.1% | 40.3% | 35.4 to 45.5% | -6.2 pp | **no** |
| 40 to 60% | 3 (3) | 40.5% | 33.3% | 0.0 to 66.7% | +7.1 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2499 (587) | 0.7% | 0.4% | 0.1 to 0.8% | +0.3 pp | yes |
| 2 to 5% | 2982 (1032) | 3.6% | 3.0% | 2.0 to 3.8% | +0.6 pp | yes |
| 5 to 10% | 9667 (1711) | 7.6% | 6.8% | 6.0 to 7.7% | +0.8 pp | yes |
| 10 to 15% | 10130 (1897) | 12.6% | 13.9% | 12.9 to 15.0% | -1.4 pp | yes |
| 15 to 20% | 6176 (1781) | 16.9% | 20.3% | 19.1 to 21.6% | -3.4 pp | **no** |
| 20 to 30% | 1332 (816) | 21.4% | 27.2% | 24.5 to 29.9% | -5.8 pp | **no** |
| 30 to 40% | 177 (99) | 33.6% | 31.6% | 22.6 to 41.9% | +1.9 pp | yes |

