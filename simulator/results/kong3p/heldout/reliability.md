# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 107307 in 2000 rounds
- Mean predicted 20.14%, actual 21.47%
- Brier score 0.1442 (always guessing the average rate scores 0.1686; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 54; failed: 4 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 10.7 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 11171 (1944) | 44.9% | 46.3% | 44.5 to 48.0% | -1.4 pp | yes |
| 1 | 22551 (1989) | 25.4% | 25.7% | 24.8 to 26.8% | -0.3 pp | yes |
| 2 | 22573 (1991) | 19.0% | 21.0% | 20.2 to 21.8% | -2.1 pp | yes |
| 3 | 20236 (1993) | 15.2% | 16.4% | 15.8 to 17.1% | -1.2 pp | yes |
| 4 | 30776 (1997) | 11.4% | 12.9% | 12.3 to 13.7% | -1.5 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 10157 (897) | 13.6% | 14.4% | 13.5 to 15.4% | -0.8 pp | yes |
| 5-8 | 20564 (1602) | 20.1% | 20.7% | 20.1 to 21.2% | -0.6 pp | yes |
| 9-12 | 29417 (1918) | 21.3% | 22.3% | 22.0 to 22.8% | -1.0 pp | yes |
| 13+ | 47169 (2000) | 20.8% | 22.8% | 22.5 to 23.1% | -2.0 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 7596 (1034) | 0.6% | 1.0% | 0.6 to 1.4% | -0.4 pp | yes |
| 2 to 5% | 6850 (1455) | 3.6% | 4.4% | 3.6 to 5.3% | -0.8 pp | yes |
| 5 to 10% | 14377 (1811) | 7.5% | 7.6% | 6.8 to 8.5% | -0.1 pp | yes |
| 10 to 15% | 17888 (1943) | 12.6% | 13.6% | 12.8 to 14.4% | -1.0 pp | yes |
| 15 to 20% | 16239 (1954) | 17.3% | 19.1% | 18.2 to 19.9% | -1.8 pp | yes |
| 20 to 30% | 21742 (1987) | 24.4% | 26.2% | 25.2 to 27.1% | -1.7 pp | yes |
| 30 to 40% | 11120 (1875) | 34.3% | 36.4% | 34.8 to 37.9% | -2.1 pp | yes |
| 40 to 60% | 8909 (1717) | 48.1% | 50.1% | 48.2 to 51.9% | -2.0 pp | yes |
| 60 to 100% | 2586 (896) | 68.5% | 70.8% | 67.3 to 74.0% | -2.2 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 76 (40) | 0.5% | 0.0% | 0.0 to 0.0% | +0.5 pp | yes |
| 2 to 5% | 90 (43) | 3.7% | 6.7% | 0.0 to 15.9% | -3.0 pp | yes |
| 5 to 10% | 202 (107) | 7.4% | 5.9% | 3.1 to 9.2% | +1.4 pp | yes |
| 10 to 15% | 380 (203) | 12.9% | 13.2% | 9.2 to 17.5% | -0.3 pp | yes |
| 15 to 20% | 526 (301) | 17.6% | 15.2% | 11.7 to 18.8% | +2.4 pp | yes |
| 20 to 30% | 1095 (506) | 25.0% | 24.9% | 21.8 to 28.4% | +0.1 pp | yes |
| 30 to 40% | 1867 (764) | 35.6% | 39.9% | 37.1 to 43.0% | -4.3 pp | **no** |
| 40 to 60% | 4519 (1275) | 49.9% | 51.2% | 48.9 to 53.4% | -1.3 pp | yes |
| 60 to 100% | 2416 (881) | 68.9% | 70.3% | 67.4 to 73.5% | -1.4 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1286 (411) | 0.6% | 1.4% | 0.8 to 2.2% | -0.8 pp | yes |
| 2 to 5% | 842 (425) | 3.6% | 4.5% | 3.1 to 6.3% | -0.9 pp | yes |
| 5 to 10% | 1778 (751) | 7.5% | 6.8% | 5.4 to 8.4% | +0.7 pp | yes |
| 10 to 15% | 1968 (904) | 12.7% | 11.9% | 10.4 to 13.5% | +0.7 pp | yes |
| 15 to 20% | 2611 (1094) | 17.4% | 16.7% | 15.1 to 18.6% | +0.7 pp | yes |
| 20 to 30% | 5561 (1493) | 25.1% | 26.2% | 24.5 to 27.7% | -1.1 pp | yes |
| 30 to 40% | 4575 (1448) | 34.6% | 33.9% | 31.9 to 35.7% | +0.7 pp | yes |
| 40 to 60% | 3760 (1177) | 46.8% | 48.2% | 45.7 to 50.8% | -1.4 pp | yes |
| 60 to 100% | 170 (100) | 63.7% | 77.6% | 69.4 to 85.7% | -13.9 pp | **no** |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1340 (432) | 0.6% | 1.3% | 0.4 to 2.5% | -0.7 pp | yes |
| 2 to 5% | 1313 (627) | 3.5% | 3.9% | 2.5 to 5.2% | -0.4 pp | yes |
| 5 to 10% | 3235 (1128) | 7.5% | 8.5% | 7.1 to 9.8% | -0.9 pp | yes |
| 10 to 15% | 2954 (1299) | 12.4% | 14.7% | 13.2 to 16.2% | -2.2 pp | yes |
| 15 to 20% | 3195 (1381) | 17.4% | 19.5% | 17.9 to 21.3% | -2.1 pp | yes |
| 20 to 30% | 6322 (1705) | 25.0% | 27.0% | 25.6 to 28.7% | -2.0 pp | yes |
| 30 to 40% | 3588 (1382) | 33.8% | 36.2% | 34.1 to 38.4% | -2.5 pp | yes |
| 40 to 60% | 626 (370) | 43.0% | 53.7% | 48.4 to 58.9% | -10.7 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1887 (517) | 0.6% | 0.8% | 0.3 to 1.5% | -0.2 pp | yes |
| 2 to 5% | 1328 (666) | 3.5% | 2.6% | 1.6 to 3.6% | +1.0 pp | yes |
| 5 to 10% | 3099 (1184) | 7.7% | 6.9% | 5.7 to 8.2% | +0.8 pp | yes |
| 10 to 15% | 3518 (1414) | 12.5% | 12.8% | 11.5 to 14.3% | -0.3 pp | yes |
| 15 to 20% | 3765 (1545) | 17.6% | 20.1% | 18.6 to 21.6% | -2.5 pp | yes |
| 20 to 30% | 5548 (1745) | 23.9% | 25.5% | 24.0 to 26.8% | -1.5 pp | yes |
| 30 to 40% | 1087 (647) | 32.3% | 40.8% | 37.4 to 44.4% | -8.5 pp | **no** |
| 40 to 60% | 4 (4) | 40.9% | 50.0% | 0.0 to 100.0% | -9.1 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 3007 (629) | 0.6% | 0.8% | 0.4 to 1.3% | -0.2 pp | yes |
| 2 to 5% | 3277 (1103) | 3.7% | 5.2% | 4.2 to 6.4% | -1.6 pp | yes |
| 5 to 10% | 6063 (1529) | 7.5% | 7.8% | 6.7 to 9.1% | -0.3 pp | yes |
| 10 to 15% | 9068 (1825) | 12.6% | 13.9% | 12.9 to 15.1% | -1.4 pp | yes |
| 15 to 20% | 6142 (1760) | 17.0% | 19.7% | 18.6 to 20.8% | -2.7 pp | yes |
| 20 to 30% | 3216 (1395) | 22.8% | 26.2% | 24.2 to 27.9% | -3.3 pp | **no** |
| 30 to 40% | 3 (3) | 30.9% | 33.3% | 0.0 to 66.7% | -2.5 pp | yes |

