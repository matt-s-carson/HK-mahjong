# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 102012 in 2000 rounds
- Mean predicted 21.88%, actual 22.06%
- Brier score 0.1458 (always guessing the average rate scores 0.1719; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 52; failed: 4 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 7.7 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10471 (1944) | 49.6% | 50.5% | 48.8 to 52.3% | -0.9 pp | yes |
| 1 | 22131 (1978) | 26.6% | 27.1% | 26.1 to 28.0% | -0.5 pp | yes |
| 2 | 22845 (1984) | 20.4% | 20.2% | 19.4 to 21.0% | +0.2 pp | yes |
| 3 | 20055 (1987) | 16.5% | 16.6% | 15.8 to 17.3% | -0.1 pp | yes |
| 4 | 26510 (1994) | 12.4% | 12.4% | 11.8 to 13.1% | -0.1 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 8271 (780) | 14.3% | 14.3% | 13.2 to 15.3% | +0.1 pp | yes |
| 5-8 | 19005 (1522) | 21.9% | 21.3% | 20.9 to 21.9% | +0.5 pp | yes |
| 9-12 | 28674 (1923) | 23.2% | 22.9% | 22.6 to 23.3% | +0.2 pp | yes |
| 13+ | 46062 (2000) | 22.5% | 23.2% | 22.9 to 23.5% | -0.8 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 4946 (803) | 0.7% | 0.2% | 0.1 to 0.5% | +0.4 pp | yes |
| 2 to 5% | 5481 (1290) | 3.5% | 2.6% | 1.9 to 3.2% | +0.9 pp | yes |
| 5 to 10% | 12602 (1741) | 7.7% | 6.0% | 5.3 to 6.8% | +1.6 pp | yes |
| 10 to 15% | 14530 (1901) | 12.7% | 12.6% | 11.7 to 13.5% | +0.1 pp | yes |
| 15 to 20% | 16769 (1975) | 17.4% | 17.6% | 16.6 to 18.4% | -0.2 pp | yes |
| 20 to 30% | 24015 (1986) | 24.6% | 24.7% | 23.9 to 25.5% | -0.1 pp | yes |
| 30 to 40% | 10837 (1861) | 34.6% | 36.5% | 35.3 to 37.9% | -2.0 pp | yes |
| 40 to 60% | 9914 (1772) | 47.8% | 48.6% | 46.9 to 50.3% | -0.8 pp | yes |
| 60 to 100% | 2918 (1013) | 68.2% | 72.0% | 68.8 to 74.6% | -3.9 pp | **no** |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 8 (6) | 0.0% | 0.0% | 0.0 to 0.0% | +0.0 pp | yes |
| 2 to 5% | 1 (1) | 4.6% | 0.0% | 0.0 to 0.0% | +4.6 pp | **no** |
| 5 to 10% | 62 (36) | 8.1% | 4.8% | 0.0 to 12.9% | +3.3 pp | yes |
| 10 to 15% | 100 (77) | 13.3% | 14.0% | 7.8 to 21.4% | -0.7 pp | yes |
| 15 to 20% | 305 (195) | 17.9% | 16.7% | 11.8 to 22.6% | +1.1 pp | yes |
| 20 to 30% | 816 (377) | 24.4% | 26.3% | 22.7 to 29.7% | -1.9 pp | yes |
| 30 to 40% | 1341 (583) | 35.7% | 36.8% | 33.7 to 40.2% | -1.2 pp | yes |
| 40 to 60% | 4966 (1349) | 50.1% | 49.0% | 46.8 to 51.2% | +1.1 pp | yes |
| 60 to 100% | 2872 (1010) | 68.3% | 72.3% | 69.6 to 75.4% | -4.0 pp | **no** |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 634 (240) | 0.1% | 0.5% | 0.0 to 1.0% | -0.4 pp | yes |
| 2 to 5% | 471 (280) | 3.8% | 3.8% | 2.1 to 5.9% | -0.0 pp | yes |
| 5 to 10% | 1555 (592) | 7.8% | 6.4% | 5.1 to 8.1% | +1.3 pp | yes |
| 10 to 15% | 1963 (823) | 12.4% | 12.6% | 10.7 to 14.3% | -0.1 pp | yes |
| 15 to 20% | 2634 (1071) | 17.6% | 17.4% | 15.4 to 19.2% | +0.2 pp | yes |
| 20 to 30% | 6326 (1532) | 25.1% | 25.0% | 23.5 to 26.5% | +0.1 pp | yes |
| 30 to 40% | 4492 (1441) | 34.7% | 36.0% | 34.3 to 37.8% | -1.3 pp | yes |
| 40 to 60% | 4010 (1181) | 46.3% | 48.4% | 46.0 to 50.7% | -2.0 pp | yes |
| 60 to 100% | 46 (28) | 62.6% | 56.5% | 38.5 to 77.1% | +6.1 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 968 (330) | 0.6% | 0.3% | 0.0 to 0.7% | +0.3 pp | yes |
| 2 to 5% | 1710 (662) | 3.4% | 2.8% | 1.6 to 4.0% | +0.6 pp | yes |
| 5 to 10% | 2517 (998) | 7.5% | 7.0% | 5.7 to 8.2% | +0.5 pp | yes |
| 10 to 15% | 2796 (1229) | 12.6% | 11.9% | 10.3 to 13.6% | +0.7 pp | yes |
| 15 to 20% | 2964 (1366) | 17.4% | 16.5% | 15.0 to 18.0% | +1.0 pp | yes |
| 20 to 30% | 6713 (1731) | 25.1% | 23.5% | 22.2 to 24.8% | +1.6 pp | yes |
| 30 to 40% | 4239 (1435) | 34.4% | 36.1% | 34.2 to 38.1% | -1.7 pp | yes |
| 40 to 60% | 938 (539) | 42.0% | 48.0% | 43.8 to 52.4% | -6.0 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1507 (433) | 0.8% | 0.1% | 0.0 to 0.2% | +0.7 pp | yes |
| 2 to 5% | 1348 (625) | 3.4% | 1.3% | 0.6 to 2.1% | +2.1 pp | yes |
| 5 to 10% | 2497 (1044) | 7.5% | 5.9% | 4.6 to 7.2% | +1.6 pp | yes |
| 10 to 15% | 2948 (1291) | 12.7% | 11.1% | 9.5 to 12.6% | +1.6 pp | yes |
| 15 to 20% | 3586 (1474) | 17.5% | 17.7% | 16.6 to 19.2% | -0.2 pp | yes |
| 20 to 30% | 7456 (1830) | 24.6% | 25.6% | 24.5 to 26.8% | -1.0 pp | yes |
| 30 to 40% | 713 (477) | 32.7% | 40.4% | 35.9 to 44.9% | -7.7 pp | **no** |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1829 (460) | 0.8% | 0.3% | 0.0 to 0.7% | +0.5 pp | yes |
| 2 to 5% | 1951 (878) | 3.6% | 2.9% | 2.0 to 3.8% | +0.7 pp | yes |
| 5 to 10% | 5971 (1421) | 7.7% | 5.6% | 4.7 to 6.5% | +2.2 pp | yes |
| 10 to 15% | 6723 (1652) | 12.8% | 13.7% | 12.4 to 14.9% | -0.8 pp | yes |
| 15 to 20% | 7280 (1841) | 17.2% | 18.1% | 17.0 to 19.2% | -0.9 pp | yes |
| 20 to 30% | 2704 (1297) | 22.2% | 23.6% | 21.7 to 25.4% | -1.4 pp | yes |
| 30 to 40% | 52 (51) | 31.0% | 48.1% | 35.8 to 63.5% | -17.1 pp | **no** |

