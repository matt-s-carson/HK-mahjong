# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 101916 in 2000 rounds
- Mean predicted 21.90%, actual 22.48%
- Brier score 0.1541 (always guessing the average rate scores 0.1743; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 1 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 8.9 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10955 (1953) | 47.5% | 46.1% | 44.4 to 48.0% | +1.4 pp | yes |
| 1 | 21457 (1970) | 26.1% | 26.5% | 25.5 to 27.6% | -0.4 pp | yes |
| 2 | 22280 (1984) | 20.0% | 20.3% | 19.5 to 21.0% | -0.3 pp | yes |
| 3 | 19449 (1983) | 17.2% | 18.3% | 17.5 to 19.0% | -1.1 pp | yes |
| 4 | 27775 (1999) | 13.4% | 14.7% | 14.1 to 15.4% | -1.3 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 8157 (769) | 16.0% | 16.1% | 15.0 to 17.1% | -0.1 pp | yes |
| 5-8 | 18669 (1466) | 22.3% | 21.7% | 21.2 to 22.2% | +0.6 pp | yes |
| 9-12 | 28276 (1904) | 23.2% | 23.1% | 22.8 to 23.4% | +0.1 pp | yes |
| 13+ | 46814 (2000) | 22.0% | 23.5% | 23.3 to 23.8% | -1.6 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 3580 (677) | 0.5% | 1.3% | 0.8 to 1.9% | -0.9 pp | yes |
| 2 to 5% | 3884 (1092) | 3.7% | 4.3% | 3.2 to 5.3% | -0.6 pp | yes |
| 5 to 10% | 11460 (1719) | 7.8% | 8.5% | 7.7 to 9.5% | -0.7 pp | yes |
| 10 to 15% | 17991 (1956) | 12.6% | 13.7% | 12.8 to 14.5% | -1.0 pp | yes |
| 15 to 20% | 18745 (1981) | 17.4% | 18.0% | 17.2 to 18.8% | -0.7 pp | yes |
| 20 to 30% | 23795 (1986) | 24.6% | 24.8% | 24.0 to 25.5% | -0.3 pp | yes |
| 30 to 40% | 10293 (1850) | 34.4% | 36.2% | 34.7 to 37.7% | -1.8 pp | yes |
| 40 to 60% | 9359 (1763) | 47.9% | 47.5% | 45.6 to 49.2% | +0.4 pp | yes |
| 60 to 100% | 2809 (1003) | 67.0% | 64.9% | 61.6 to 67.9% | +2.1 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 12 (10) | 0.1% | 0.0% | 0.0 to 0.0% | +0.1 pp | yes |
| 2 to 5% | 13 (7) | 3.5% | 0.0% | 0.0 to 0.0% | +3.5 pp | **no** |
| 5 to 10% | 74 (46) | 7.6% | 12.2% | 4.9 to 20.0% | -4.6 pp | yes |
| 10 to 15% | 97 (74) | 13.2% | 13.4% | 6.7 to 21.2% | -0.2 pp | yes |
| 15 to 20% | 429 (229) | 17.7% | 20.5% | 16.5 to 24.5% | -2.8 pp | yes |
| 20 to 30% | 1001 (408) | 25.2% | 22.3% | 19.4 to 26.1% | +2.9 pp | yes |
| 30 to 40% | 1626 (642) | 35.6% | 34.5% | 31.4 to 37.5% | +1.1 pp | yes |
| 40 to 60% | 5096 (1336) | 49.5% | 48.1% | 46.2 to 50.2% | +1.5 pp | yes |
| 60 to 100% | 2607 (981) | 67.2% | 65.6% | 62.4 to 68.5% | +1.6 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 632 (243) | 0.2% | 0.3% | 0.0 to 0.8% | -0.1 pp | yes |
| 2 to 5% | 669 (352) | 3.7% | 4.3% | 2.7 to 6.3% | -0.6 pp | yes |
| 5 to 10% | 1573 (655) | 7.6% | 7.9% | 6.3 to 9.7% | -0.3 pp | yes |
| 10 to 15% | 1890 (843) | 12.5% | 13.5% | 11.7 to 15.3% | -1.0 pp | yes |
| 15 to 20% | 2549 (1068) | 17.6% | 17.7% | 16.2 to 19.6% | -0.1 pp | yes |
| 20 to 30% | 6226 (1506) | 25.2% | 24.6% | 23.1 to 26.0% | +0.6 pp | yes |
| 30 to 40% | 4427 (1413) | 34.5% | 36.5% | 34.4 to 38.1% | -2.0 pp | yes |
| 40 to 60% | 3289 (1078) | 46.7% | 47.8% | 45.0 to 51.0% | -1.1 pp | yes |
| 60 to 100% | 202 (105) | 63.8% | 55.0% | 44.4 to 65.2% | +8.9 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 836 (337) | 0.7% | 2.6% | 1.2 to 4.4% | -1.9 pp | yes |
| 2 to 5% | 1051 (563) | 3.7% | 4.1% | 2.7 to 5.7% | -0.4 pp | yes |
| 5 to 10% | 2767 (1005) | 7.6% | 8.6% | 7.3 to 10.0% | -1.0 pp | yes |
| 10 to 15% | 3250 (1294) | 12.6% | 13.9% | 12.5 to 15.3% | -1.4 pp | yes |
| 15 to 20% | 3858 (1476) | 17.4% | 16.7% | 15.3 to 18.0% | +0.7 pp | yes |
| 20 to 30% | 5969 (1711) | 24.9% | 23.8% | 22.5 to 25.2% | +1.0 pp | yes |
| 30 to 40% | 3622 (1358) | 34.1% | 36.1% | 34.0 to 38.1% | -2.0 pp | yes |
| 40 to 60% | 927 (537) | 42.9% | 42.8% | 38.5 to 46.7% | +0.1 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1125 (395) | 0.6% | 1.5% | 0.7 to 2.3% | -1.0 pp | yes |
| 2 to 5% | 1051 (570) | 3.5% | 4.6% | 3.0 to 6.2% | -1.0 pp | yes |
| 5 to 10% | 2117 (1003) | 7.7% | 8.5% | 7.0 to 10.0% | -0.8 pp | yes |
| 10 to 15% | 2920 (1323) | 12.7% | 14.4% | 12.9 to 16.1% | -1.8 pp | yes |
| 15 to 20% | 4416 (1607) | 17.5% | 17.1% | 15.7 to 18.5% | +0.4 pp | yes |
| 20 to 30% | 7170 (1820) | 24.9% | 26.2% | 24.9 to 27.3% | -1.3 pp | yes |
| 30 to 40% | 603 (435) | 31.9% | 39.3% | 34.9 to 43.9% | -7.4 pp | **no** |
| 40 to 60% | 47 (35) | 42.4% | 51.1% | 31.8 to 66.7% | -8.7 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 975 (320) | 0.3% | 0.7% | 0.2 to 1.4% | -0.4 pp | yes |
| 2 to 5% | 1100 (522) | 3.8% | 4.2% | 2.9 to 5.9% | -0.4 pp | yes |
| 5 to 10% | 4929 (1382) | 8.0% | 8.5% | 7.2 to 9.7% | -0.5 pp | yes |
| 10 to 15% | 9834 (1874) | 12.6% | 13.4% | 12.3 to 14.3% | -0.7 pp | yes |
| 15 to 20% | 7493 (1875) | 17.2% | 19.2% | 18.1 to 20.3% | -2.0 pp | yes |
| 20 to 30% | 3429 (1524) | 22.0% | 25.0% | 23.4 to 26.6% | -2.9 pp | yes |
| 30 to 40% | 15 (15) | 32.8% | 53.3% | 26.7 to 73.3% | -20.5 pp | yes |

