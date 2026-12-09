# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 107225 in 2000 rounds
- Mean predicted 21.21%, actual 21.94%
- Brier score 0.1497 (always guessing the average rate scores 0.1713; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 54; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 5.0 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 11680 (1962) | 46.0% | 44.9% | 43.0 to 46.7% | +1.1 pp | yes |
| 1 | 23685 (1993) | 26.0% | 25.9% | 25.0 to 26.8% | +0.2 pp | yes |
| 2 | 22786 (1989) | 19.1% | 20.1% | 19.3 to 20.9% | -1.0 pp | yes |
| 3 | 19978 (1991) | 16.0% | 16.9% | 16.3 to 17.6% | -1.0 pp | yes |
| 4 | 29096 (1997) | 12.6% | 14.4% | 13.7 to 15.1% | -1.8 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 9156 (826) | 15.9% | 14.8% | 13.8 to 16.0% | +1.1 pp | yes |
| 5-8 | 19902 (1567) | 21.7% | 21.3% | 20.8 to 21.8% | +0.5 pp | yes |
| 9-12 | 29773 (1938) | 22.5% | 22.6% | 22.2 to 22.9% | -0.1 pp | yes |
| 13+ | 48394 (2000) | 21.2% | 23.2% | 22.9 to 23.5% | -2.0 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 4471 (839) | 0.7% | 1.7% | 1.1 to 2.5% | -1.0 pp | yes |
| 2 to 5% | 4997 (1211) | 3.5% | 4.3% | 3.4 to 5.4% | -0.8 pp | yes |
| 5 to 10% | 15738 (1836) | 7.8% | 8.5% | 7.7 to 9.2% | -0.7 pp | yes |
| 10 to 15% | 19145 (1982) | 12.5% | 13.5% | 12.7 to 14.2% | -1.0 pp | yes |
| 15 to 20% | 16767 (1986) | 17.3% | 18.5% | 17.7 to 19.4% | -1.2 pp | yes |
| 20 to 30% | 21128 (1988) | 24.6% | 25.6% | 24.7 to 26.6% | -1.0 pp | yes |
| 30 to 40% | 13074 (1918) | 34.6% | 35.0% | 33.6 to 36.0% | -0.5 pp | yes |
| 40 to 60% | 9083 (1740) | 48.3% | 47.3% | 45.5 to 48.9% | +1.1 pp | yes |
| 60 to 100% | 2822 (934) | 68.0% | 68.9% | 65.6 to 71.9% | -0.8 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 56 (36) | 0.5% | 1.8% | 0.0 to 5.7% | -1.2 pp | yes |
| 2 to 5% | 86 (33) | 3.3% | 12.8% | 1.4 to 28.2% | -9.5 pp | yes |
| 5 to 10% | 183 (99) | 7.7% | 6.0% | 2.1 to 11.5% | +1.6 pp | yes |
| 10 to 15% | 257 (154) | 13.3% | 17.5% | 11.8 to 23.9% | -4.3 pp | yes |
| 15 to 20% | 508 (268) | 17.4% | 21.5% | 16.8 to 26.7% | -4.1 pp | yes |
| 20 to 30% | 911 (426) | 25.3% | 21.1% | 17.8 to 24.7% | +4.2 pp | **no** |
| 30 to 40% | 2141 (783) | 36.0% | 34.1% | 30.8 to 36.9% | +1.9 pp | yes |
| 40 to 60% | 5056 (1355) | 50.1% | 47.8% | 45.7 to 50.0% | +2.4 pp | yes |
| 60 to 100% | 2482 (892) | 68.3% | 69.6% | 66.3 to 72.9% | -1.3 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1258 (389) | 0.7% | 2.0% | 1.0 to 3.3% | -1.3 pp | yes |
| 2 to 5% | 880 (414) | 3.4% | 5.7% | 3.8 to 7.9% | -2.3 pp | yes |
| 5 to 10% | 1746 (678) | 7.7% | 6.9% | 5.4 to 8.5% | +0.8 pp | yes |
| 10 to 15% | 1889 (881) | 12.5% | 12.2% | 10.2 to 14.5% | +0.3 pp | yes |
| 15 to 20% | 2440 (1053) | 17.7% | 17.7% | 15.9 to 19.4% | -0.0 pp | yes |
| 20 to 30% | 5946 (1494) | 25.1% | 24.6% | 23.2 to 26.0% | +0.5 pp | yes |
| 30 to 40% | 5669 (1556) | 34.7% | 34.6% | 32.8 to 36.3% | +0.2 pp | yes |
| 40 to 60% | 3517 (1133) | 46.5% | 46.4% | 43.6 to 49.1% | +0.1 pp | yes |
| 60 to 100% | 340 (181) | 66.3% | 63.5% | 55.6 to 71.5% | +2.7 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1127 (385) | 0.7% | 2.0% | 0.7 to 3.7% | -1.3 pp | yes |
| 2 to 5% | 1469 (659) | 3.5% | 3.0% | 2.1 to 4.1% | +0.5 pp | yes |
| 5 to 10% | 3181 (1133) | 7.6% | 7.2% | 6.1 to 8.4% | +0.3 pp | yes |
| 10 to 15% | 3286 (1330) | 12.5% | 12.7% | 11.2 to 14.2% | -0.1 pp | yes |
| 15 to 20% | 3320 (1426) | 17.4% | 18.7% | 17.0 to 20.1% | -1.3 pp | yes |
| 20 to 30% | 5841 (1700) | 25.1% | 26.6% | 25.2 to 27.9% | -1.4 pp | yes |
| 30 to 40% | 4058 (1446) | 34.0% | 35.9% | 33.9 to 37.9% | -1.9 pp | yes |
| 40 to 60% | 504 (321) | 43.0% | 48.0% | 42.3 to 53.5% | -5.0 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1081 (415) | 0.7% | 1.1% | 0.5 to 1.9% | -0.4 pp | yes |
| 2 to 5% | 1251 (658) | 3.5% | 4.2% | 2.6 to 5.7% | -0.6 pp | yes |
| 5 to 10% | 3340 (1228) | 7.7% | 8.2% | 7.0 to 9.5% | -0.5 pp | yes |
| 10 to 15% | 3521 (1432) | 12.5% | 12.4% | 11.1 to 13.6% | +0.2 pp | yes |
| 15 to 20% | 3987 (1566) | 17.5% | 18.1% | 16.8 to 19.6% | -0.5 pp | yes |
| 20 to 30% | 5588 (1766) | 24.1% | 26.1% | 24.5 to 27.2% | -2.0 pp | yes |
| 30 to 40% | 1204 (712) | 33.0% | 35.9% | 32.3 to 39.3% | -2.8 pp | yes |
| 40 to 60% | 6 (6) | 40.8% | 50.0% | 16.7 to 83.3% | -9.2 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 949 (343) | 0.7% | 1.6% | 0.7 to 2.7% | -0.8 pp | yes |
| 2 to 5% | 1311 (600) | 3.6% | 4.3% | 2.9 to 6.0% | -0.8 pp | yes |
| 5 to 10% | 7288 (1550) | 8.0% | 9.5% | 8.3 to 10.6% | -1.6 pp | yes |
| 10 to 15% | 10192 (1891) | 12.4% | 14.3% | 13.4 to 15.3% | -1.9 pp | yes |
| 15 to 20% | 6512 (1836) | 17.0% | 18.8% | 17.7 to 19.9% | -1.8 pp | yes |
| 20 to 30% | 2842 (1316) | 23.1% | 26.2% | 24.1 to 28.2% | -3.1 pp | **no** |
| 30 to 40% | 2 (2) | 30.2% | 0.0% | 0.0 to 0.0% | +30.2 pp | **no** |

