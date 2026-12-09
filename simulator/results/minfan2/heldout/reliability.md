# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 98990 in 2000 rounds
- Mean predicted 24.40%, actual 22.69%
- Brier score 0.1538 (always guessing the average rate scores 0.1754; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 52; failed: 10 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 4.9 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10926 (1950) | 50.3% | 48.2% | 46.3 to 50.0% | +2.2 pp | yes |
| 1 | 22270 (1974) | 29.0% | 26.4% | 25.6 to 27.4% | +2.6 pp | yes |
| 2 | 25451 (1991) | 22.3% | 19.0% | 18.3 to 19.7% | +3.2 pp | **no** |
| 3 | 20902 (1997) | 18.6% | 17.1% | 16.5 to 17.7% | +1.4 pp | yes |
| 4 | 19441 (1985) | 13.6% | 14.8% | 14.1 to 15.7% | -1.2 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 7061 (692) | 16.6% | 15.4% | 14.3 to 16.4% | +1.2 pp | yes |
| 5-8 | 17262 (1430) | 24.6% | 21.7% | 21.3 to 22.3% | +2.9 pp | yes |
| 9-12 | 28117 (1904) | 25.8% | 23.3% | 23.0 to 23.7% | +2.5 pp | yes |
| 13+ | 46550 (2000) | 24.7% | 23.7% | 23.5 to 24.1% | +0.9 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2140 (529) | 0.5% | 1.7% | 0.8 to 3.0% | -1.2 pp | yes |
| 2 to 5% | 2864 (892) | 3.7% | 4.4% | 3.1 to 5.7% | -0.7 pp | yes |
| 5 to 10% | 9687 (1623) | 7.8% | 7.4% | 6.4 to 8.4% | +0.4 pp | yes |
| 10 to 15% | 15267 (1928) | 12.6% | 11.2% | 10.4 to 12.0% | +1.4 pp | yes |
| 15 to 20% | 16159 (1976) | 17.4% | 16.2% | 15.3 to 17.0% | +1.1 pp | yes |
| 20 to 30% | 23957 (1989) | 24.8% | 21.8% | 21.1 to 22.6% | +3.0 pp | yes |
| 30 to 40% | 13934 (1942) | 34.6% | 32.1% | 30.9 to 33.2% | +2.6 pp | yes |
| 40 to 60% | 11782 (1866) | 47.7% | 45.7% | 43.9 to 47.4% | +2.0 pp | yes |
| 60 to 100% | 3200 (1119) | 67.9% | 68.1% | 65.2 to 70.7% | -0.2 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 8 (7) | 0.4% | 0.0% | 0.0 to 0.0% | +0.4 pp | yes |
| 2 to 5% | 1 (1) | 3.0% | 0.0% | 0.0 to 0.0% | +3.0 pp | yes |
| 5 to 10% | 13 (9) | 8.3% | 7.7% | 0.0 to 27.3% | +0.6 pp | yes |
| 10 to 15% | 137 (86) | 13.3% | 8.0% | 3.4 to 12.6% | +5.2 pp | **no** |
| 15 to 20% | 447 (224) | 17.6% | 20.1% | 15.3 to 25.9% | -2.5 pp | yes |
| 20 to 30% | 584 (314) | 25.0% | 24.7% | 20.5 to 28.9% | +0.3 pp | yes |
| 30 to 40% | 1426 (588) | 36.4% | 33.1% | 29.9 to 36.1% | +3.3 pp | **no** |
| 40 to 60% | 5198 (1307) | 50.4% | 46.8% | 44.7 to 49.1% | +3.6 pp | **no** |
| 60 to 100% | 3112 (1115) | 68.1% | 67.8% | 64.9 to 70.9% | +0.2 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 525 (218) | 0.0% | 1.1% | 0.2 to 2.3% | -1.1 pp | yes |
| 2 to 5% | 317 (215) | 4.3% | 3.8% | 1.9 to 6.2% | +0.6 pp | yes |
| 5 to 10% | 1000 (460) | 7.9% | 6.4% | 4.6 to 8.7% | +1.5 pp | yes |
| 10 to 15% | 1588 (674) | 12.5% | 8.6% | 6.9 to 10.1% | +3.9 pp | **no** |
| 15 to 20% | 2310 (906) | 17.7% | 12.8% | 11.0 to 14.4% | +4.9 pp | **no** |
| 20 to 30% | 6049 (1443) | 25.0% | 21.7% | 20.2 to 23.1% | +3.3 pp | **no** |
| 30 to 40% | 5496 (1551) | 34.8% | 32.7% | 31.1 to 34.3% | +2.2 pp | yes |
| 40 to 60% | 4897 (1459) | 46.3% | 44.8% | 42.9 to 47.1% | +1.5 pp | yes |
| 60 to 100% | 88 (52) | 62.7% | 76.1% | 63.6 to 86.4% | -13.4 pp | **no** |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 636 (249) | 0.6% | 1.6% | 0.2 to 4.4% | -1.0 pp | yes |
| 2 to 5% | 973 (449) | 3.6% | 3.0% | 1.5 to 4.6% | +0.6 pp | yes |
| 5 to 10% | 2440 (893) | 7.8% | 5.7% | 4.4 to 7.0% | +2.1 pp | yes |
| 10 to 15% | 3515 (1309) | 12.6% | 8.6% | 7.5 to 9.9% | +3.9 pp | **no** |
| 15 to 20% | 3737 (1489) | 17.4% | 14.2% | 13.0 to 15.6% | +3.2 pp | **no** |
| 20 to 30% | 7063 (1776) | 24.9% | 20.6% | 19.5 to 21.8% | +4.3 pp | **no** |
| 30 to 40% | 5426 (1641) | 34.6% | 30.4% | 28.8 to 31.9% | +4.2 pp | **no** |
| 40 to 60% | 1661 (849) | 43.0% | 44.1% | 40.9 to 47.3% | -1.0 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 543 (229) | 0.8% | 1.8% | 0.6 to 3.7% | -1.1 pp | yes |
| 2 to 5% | 689 (389) | 3.7% | 4.9% | 2.5 to 7.5% | -1.2 pp | yes |
| 5 to 10% | 2546 (1010) | 7.8% | 6.4% | 5.2 to 7.7% | +1.4 pp | yes |
| 10 to 15% | 3714 (1445) | 12.5% | 11.4% | 10.1 to 12.5% | +1.1 pp | yes |
| 15 to 20% | 3850 (1536) | 17.5% | 16.1% | 14.7 to 17.5% | +1.4 pp | yes |
| 20 to 30% | 8009 (1882) | 25.1% | 22.3% | 21.2 to 23.5% | +2.7 pp | yes |
| 30 to 40% | 1525 (931) | 32.5% | 34.4% | 31.5 to 37.3% | -1.8 pp | yes |
| 40 to 60% | 26 (23) | 41.3% | 73.1% | 51.9 to 95.7% | -31.8 pp | **no** |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 428 (170) | 0.7% | 2.6% | 0.4 to 5.7% | -1.9 pp | yes |
| 2 to 5% | 884 (451) | 3.6% | 5.7% | 3.4 to 7.8% | -2.1 pp | yes |
| 5 to 10% | 3688 (1187) | 7.9% | 9.5% | 7.9 to 11.2% | -1.6 pp | yes |
| 10 to 15% | 6313 (1689) | 12.7% | 13.2% | 12.0 to 14.5% | -0.5 pp | yes |
| 15 to 20% | 5815 (1801) | 17.1% | 18.7% | 17.4 to 19.9% | -1.6 pp | yes |
| 20 to 30% | 2252 (1157) | 22.6% | 23.4% | 21.6 to 25.4% | -0.7 pp | yes |
| 30 to 40% | 61 (54) | 31.1% | 44.3% | 31.2 to 57.8% | -13.1 pp | **no** |

