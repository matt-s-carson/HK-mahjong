# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 104428 in 2000 rounds
- Mean predicted 22.38%, actual 22.05%
- Brier score 0.1519 (always guessing the average rate scores 0.1719; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 20.9 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10585 (1956) | 49.4% | 48.1% | 46.1 to 50.1% | +1.4 pp | yes |
| 1 | 21273 (1974) | 26.6% | 26.1% | 25.1 to 27.1% | +0.5 pp | yes |
| 2 | 21927 (1975) | 19.8% | 19.7% | 18.9 to 20.4% | +0.1 pp | yes |
| 3 | 21450 (1991) | 17.5% | 17.2% | 16.5 to 18.0% | +0.4 pp | yes |
| 4 | 29193 (1999) | 15.0% | 15.0% | 14.4 to 15.7% | -0.0 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 8697 (790) | 15.8% | 14.9% | 13.9 to 15.9% | +0.9 pp | yes |
| 5-8 | 19340 (1518) | 22.4% | 21.3% | 20.8 to 21.8% | +1.1 pp | yes |
| 9-12 | 29169 (1919) | 23.9% | 22.8% | 22.5 to 23.2% | +1.0 pp | yes |
| 13+ | 47222 (2000) | 22.7% | 23.2% | 22.9 to 23.5% | -0.5 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 3073 (631) | 0.5% | 0.8% | 0.5 to 1.2% | -0.4 pp | yes |
| 2 to 5% | 4344 (1085) | 3.5% | 3.8% | 2.9 to 4.7% | -0.2 pp | yes |
| 5 to 10% | 10749 (1722) | 7.7% | 8.5% | 7.7 to 9.5% | -0.8 pp | yes |
| 10 to 15% | 16557 (1950) | 12.7% | 13.0% | 12.2 to 13.8% | -0.3 pp | yes |
| 15 to 20% | 20652 (1990) | 17.5% | 17.9% | 17.2 to 18.7% | -0.4 pp | yes |
| 20 to 30% | 25174 (1990) | 24.4% | 23.9% | 23.1 to 24.7% | +0.6 pp | yes |
| 30 to 40% | 11674 (1873) | 34.4% | 31.5% | 30.3 to 32.8% | +2.8 pp | yes |
| 40 to 60% | 9079 (1760) | 47.7% | 46.6% | 44.7 to 48.5% | +1.2 pp | yes |
| 60 to 100% | 3126 (1067) | 69.7% | 69.2% | 66.0 to 71.8% | +0.5 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 16 (12) | 0.0% | 0.0% | 0.0 to 0.0% | +0.0 pp | yes |
| 5 to 10% | 75 (48) | 8.3% | 5.3% | 1.2 to 11.3% | +3.0 pp | yes |
| 10 to 15% | 170 (113) | 12.8% | 15.9% | 10.5 to 22.2% | -3.1 pp | yes |
| 15 to 20% | 312 (190) | 17.8% | 15.7% | 11.8 to 20.3% | +2.1 pp | yes |
| 20 to 30% | 814 (375) | 25.1% | 22.7% | 19.4 to 26.6% | +2.4 pp | yes |
| 30 to 40% | 1537 (644) | 35.8% | 34.4% | 31.6 to 37.5% | +1.4 pp | yes |
| 40 to 60% | 4688 (1288) | 49.4% | 47.9% | 45.2 to 50.0% | +1.5 pp | yes |
| 60 to 100% | 2973 (1056) | 70.0% | 69.0% | 65.8 to 71.8% | +1.0 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 619 (250) | 0.0% | 0.8% | 0.2 to 1.5% | -0.8 pp | yes |
| 2 to 5% | 451 (272) | 3.8% | 2.7% | 1.2 to 4.4% | +1.1 pp | yes |
| 5 to 10% | 1532 (598) | 7.6% | 7.5% | 5.9 to 9.0% | +0.1 pp | yes |
| 10 to 15% | 2005 (838) | 12.6% | 12.0% | 10.3 to 13.6% | +0.5 pp | yes |
| 15 to 20% | 2274 (1027) | 17.5% | 17.2% | 15.5 to 19.0% | +0.3 pp | yes |
| 20 to 30% | 6132 (1464) | 25.2% | 23.9% | 22.6 to 25.4% | +1.3 pp | yes |
| 30 to 40% | 4658 (1433) | 34.7% | 34.9% | 33.3 to 36.8% | -0.2 pp | yes |
| 40 to 60% | 3449 (1101) | 46.7% | 46.0% | 43.3 to 48.6% | +0.7 pp | yes |
| 60 to 100% | 153 (86) | 63.8% | 73.2% | 62.3 to 82.3% | -9.4 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 788 (311) | 0.7% | 1.4% | 0.5 to 2.5% | -0.7 pp | yes |
| 2 to 5% | 1447 (583) | 3.4% | 3.6% | 2.3 to 5.0% | -0.2 pp | yes |
| 5 to 10% | 2595 (1014) | 7.6% | 8.7% | 7.2 to 10.2% | -1.0 pp | yes |
| 10 to 15% | 2991 (1250) | 12.6% | 13.2% | 11.8 to 14.7% | -0.6 pp | yes |
| 15 to 20% | 3580 (1458) | 17.5% | 17.3% | 16.0 to 18.9% | +0.2 pp | yes |
| 20 to 30% | 6436 (1710) | 25.0% | 24.2% | 22.8 to 25.4% | +0.8 pp | yes |
| 30 to 40% | 3165 (1268) | 34.1% | 33.5% | 31.4 to 35.6% | +0.5 pp | yes |
| 40 to 60% | 925 (522) | 43.2% | 42.2% | 38.0 to 46.7% | +1.0 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 827 (327) | 0.7% | 0.7% | 0.1 to 1.5% | -0.1 pp | yes |
| 2 to 5% | 1239 (607) | 3.6% | 3.6% | 2.4 to 5.0% | -0.0 pp | yes |
| 5 to 10% | 2587 (1108) | 7.6% | 8.1% | 6.7 to 9.5% | -0.5 pp | yes |
| 10 to 15% | 3353 (1440) | 12.7% | 13.7% | 12.2 to 15.1% | -1.0 pp | yes |
| 15 to 20% | 4434 (1657) | 17.6% | 17.3% | 15.9 to 18.4% | +0.3 pp | yes |
| 20 to 30% | 7454 (1869) | 24.2% | 24.5% | 23.3 to 25.8% | -0.3 pp | yes |
| 30 to 40% | 1539 (809) | 32.7% | 23.6% | 21.1 to 25.9% | +9.1 pp | **no** |
| 40 to 60% | 17 (14) | 42.1% | 41.2% | 15.0 to 71.4% | +0.9 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 823 (262) | 0.4% | 0.5% | 0.0 to 1.1% | -0.1 pp | yes |
| 2 to 5% | 1207 (558) | 3.5% | 4.6% | 3.2 to 6.3% | -1.0 pp | yes |
| 5 to 10% | 3960 (1329) | 7.8% | 9.1% | 7.7 to 10.4% | -1.3 pp | yes |
| 10 to 15% | 8038 (1808) | 12.7% | 12.7% | 11.7 to 13.7% | -0.0 pp | yes |
| 15 to 20% | 10052 (1949) | 17.4% | 18.6% | 17.6 to 19.5% | -1.2 pp | yes |
| 20 to 30% | 4338 (1622) | 22.9% | 22.5% | 21.1 to 24.0% | +0.4 pp | yes |
| 30 to 40% | 775 (337) | 33.8% | 12.9% | 9.2 to 17.0% | +20.9 pp | **no** |

