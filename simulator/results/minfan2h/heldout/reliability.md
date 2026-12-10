# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 105950 in 2000 rounds
- Mean predicted 21.28%, actual 22.16%
- Brier score 0.1522 (always guessing the average rate scores 0.1725; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 6.6 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10826 (1957) | 47.9% | 47.6% | 46.0 to 49.3% | +0.3 pp | yes |
| 1 | 23536 (1981) | 25.0% | 24.7% | 23.7 to 25.6% | +0.3 pp | yes |
| 2 | 24023 (1991) | 19.1% | 19.4% | 18.7 to 20.1% | -0.3 pp | yes |
| 3 | 20994 (1994) | 16.2% | 17.9% | 17.3 to 18.7% | -1.7 pp | yes |
| 4 | 26571 (1996) | 13.1% | 15.4% | 14.7 to 16.1% | -2.3 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 9422 (868) | 15.3% | 15.9% | 15.0 to 16.9% | -0.6 pp | yes |
| 5-8 | 20483 (1579) | 21.8% | 21.5% | 21.0 to 21.9% | +0.3 pp | yes |
| 9-12 | 29182 (1932) | 22.7% | 22.9% | 22.5 to 23.2% | -0.2 pp | yes |
| 13+ | 46863 (2000) | 21.4% | 23.3% | 22.9 to 23.5% | -1.9 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 3426 (690) | 0.6% | 1.8% | 1.1 to 2.5% | -1.2 pp | yes |
| 2 to 5% | 5356 (1230) | 3.6% | 4.6% | 3.7 to 5.6% | -1.0 pp | yes |
| 5 to 10% | 13344 (1803) | 7.7% | 9.1% | 8.2 to 9.9% | -1.4 pp | yes |
| 10 to 15% | 19463 (1962) | 12.6% | 13.9% | 13.2 to 14.6% | -1.3 pp | yes |
| 15 to 20% | 18518 (1988) | 17.3% | 18.6% | 17.8 to 19.5% | -1.3 pp | yes |
| 20 to 30% | 23673 (1993) | 24.5% | 24.8% | 24.0 to 25.7% | -0.3 pp | yes |
| 30 to 40% | 10094 (1860) | 34.4% | 35.7% | 34.4 to 37.0% | -1.2 pp | yes |
| 40 to 60% | 9197 (1773) | 47.7% | 47.3% | 45.4 to 49.2% | +0.4 pp | yes |
| 60 to 100% | 2879 (978) | 68.8% | 68.5% | 65.2 to 71.6% | +0.3 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 9 (7) | 0.3% | 0.0% | 0.0 to 0.0% | +0.3 pp | yes |
| 2 to 5% | 5 (3) | 4.4% | 0.0% | 0.0 to 0.0% | +4.4 pp | **no** |
| 5 to 10% | 35 (26) | 8.8% | 14.3% | 0.0 to 36.1% | -5.5 pp | yes |
| 10 to 15% | 247 (155) | 13.0% | 11.3% | 7.3 to 16.0% | +1.7 pp | yes |
| 15 to 20% | 400 (234) | 17.6% | 16.0% | 12.5 to 20.2% | +1.6 pp | yes |
| 20 to 30% | 1040 (464) | 24.8% | 27.6% | 24.5 to 30.7% | -2.7 pp | yes |
| 30 to 40% | 1469 (684) | 35.7% | 38.0% | 34.9 to 41.2% | -2.3 pp | yes |
| 40 to 60% | 4890 (1323) | 49.4% | 47.9% | 45.5 to 50.0% | +1.4 pp | yes |
| 60 to 100% | 2731 (965) | 69.1% | 68.4% | 65.4 to 71.3% | +0.7 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 785 (301) | 0.1% | 1.4% | 0.5 to 2.4% | -1.3 pp | yes |
| 2 to 5% | 778 (398) | 3.6% | 4.1% | 2.6 to 5.8% | -0.5 pp | yes |
| 5 to 10% | 2044 (736) | 7.7% | 8.2% | 6.6 to 9.7% | -0.5 pp | yes |
| 10 to 15% | 2388 (929) | 12.6% | 12.7% | 10.9 to 14.4% | -0.1 pp | yes |
| 15 to 20% | 3279 (1191) | 17.3% | 17.0% | 15.4 to 18.7% | +0.3 pp | yes |
| 20 to 30% | 6133 (1547) | 25.2% | 23.9% | 22.5 to 25.2% | +1.3 pp | yes |
| 30 to 40% | 4395 (1422) | 34.7% | 34.3% | 32.7 to 36.2% | +0.3 pp | yes |
| 40 to 60% | 3586 (1140) | 46.5% | 46.3% | 43.6 to 49.4% | +0.2 pp | yes |
| 60 to 100% | 148 (87) | 63.3% | 70.9% | 60.7 to 80.9% | -7.6 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1154 (401) | 0.8% | 2.7% | 1.6 to 4.1% | -1.9 pp | yes |
| 2 to 5% | 1333 (639) | 3.5% | 4.8% | 3.6 to 6.4% | -1.3 pp | yes |
| 5 to 10% | 3026 (1124) | 7.7% | 8.8% | 7.5 to 10.2% | -1.1 pp | yes |
| 10 to 15% | 3826 (1384) | 12.6% | 11.7% | 10.5 to 12.9% | +0.9 pp | yes |
| 15 to 20% | 3777 (1500) | 17.3% | 17.3% | 15.9 to 18.6% | +0.1 pp | yes |
| 20 to 30% | 6717 (1767) | 25.0% | 24.1% | 22.9 to 25.2% | +1.0 pp | yes |
| 30 to 40% | 3478 (1339) | 34.1% | 35.7% | 33.6 to 37.8% | -1.6 pp | yes |
| 40 to 60% | 712 (435) | 42.8% | 48.3% | 43.6 to 53.2% | -5.5 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 812 (289) | 0.7% | 1.1% | 0.4 to 2.0% | -0.4 pp | yes |
| 2 to 5% | 1417 (652) | 3.6% | 4.0% | 2.8 to 5.2% | -0.4 pp | yes |
| 5 to 10% | 3045 (1197) | 7.6% | 9.3% | 8.0 to 10.8% | -1.7 pp | yes |
| 10 to 15% | 4332 (1552) | 12.6% | 14.2% | 12.8 to 15.4% | -1.5 pp | yes |
| 15 to 20% | 3870 (1548) | 17.5% | 19.5% | 18.2 to 20.9% | -2.0 pp | yes |
| 20 to 30% | 6762 (1824) | 24.5% | 26.0% | 24.7 to 27.4% | -1.6 pp | yes |
| 30 to 40% | 747 (479) | 32.1% | 38.7% | 34.7 to 43.3% | -6.6 pp | **no** |
| 40 to 60% | 9 (7) | 42.3% | 33.3% | 0.0 to 72.7% | +9.0 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 666 (225) | 0.6% | 1.5% | 0.3 to 2.9% | -0.9 pp | yes |
| 2 to 5% | 1823 (673) | 3.8% | 5.2% | 3.5 to 7.1% | -1.4 pp | yes |
| 5 to 10% | 5194 (1457) | 7.9% | 9.5% | 8.4 to 10.7% | -1.6 pp | yes |
| 10 to 15% | 8670 (1852) | 12.5% | 15.1% | 14.1 to 16.1% | -2.6 pp | yes |
| 15 to 20% | 7192 (1892) | 17.1% | 19.8% | 18.7 to 20.8% | -2.6 pp | yes |
| 20 to 30% | 3021 (1400) | 22.2% | 24.9% | 23.1 to 26.8% | -2.7 pp | yes |
| 30 to 40% | 5 (5) | 32.1% | 80.0% | 40.0 to 100.0% | -47.9 pp | **no** |

