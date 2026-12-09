# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 106890 in 2000 rounds
- Mean predicted 20.69%, actual 21.15%
- Brier score 0.1442 (always guessing the average rate scores 0.1668; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 1 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 7.9 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10997 (1952) | 46.8% | 47.3% | 45.8 to 49.0% | -0.5 pp | yes |
| 1 | 24844 (1987) | 24.0% | 23.4% | 22.5 to 24.2% | +0.6 pp | yes |
| 2 | 24802 (1993) | 18.4% | 18.8% | 18.1 to 19.5% | -0.4 pp | yes |
| 3 | 20148 (1994) | 15.5% | 16.3% | 15.6 to 17.0% | -0.8 pp | yes |
| 4 | 26099 (1993) | 12.7% | 13.9% | 13.2 to 14.7% | -1.2 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 10798 (899) | 13.3% | 14.4% | 13.4 to 15.4% | -1.1 pp | yes |
| 5-8 | 20261 (1569) | 20.8% | 20.2% | 19.7 to 20.7% | +0.5 pp | yes |
| 9-12 | 28961 (1924) | 22.3% | 22.1% | 21.7 to 22.4% | +0.2 pp | yes |
| 13+ | 46870 (2000) | 21.4% | 22.5% | 22.2 to 22.9% | -1.2 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 6156 (931) | 0.6% | 1.9% | 1.2 to 2.6% | -1.3 pp | yes |
| 2 to 5% | 4565 (1256) | 3.5% | 4.5% | 3.6 to 5.4% | -1.0 pp | yes |
| 5 to 10% | 15460 (1819) | 7.9% | 8.3% | 7.5 to 9.1% | -0.4 pp | yes |
| 10 to 15% | 19069 (1962) | 12.4% | 13.1% | 12.4 to 13.9% | -0.7 pp | yes |
| 15 to 20% | 17008 (1975) | 17.3% | 17.2% | 16.3 to 17.9% | +0.2 pp | yes |
| 20 to 30% | 21775 (1983) | 24.3% | 24.9% | 24.1 to 25.9% | -0.7 pp | yes |
| 30 to 40% | 11454 (1866) | 34.5% | 35.2% | 33.7 to 36.5% | -0.7 pp | yes |
| 40 to 60% | 8232 (1680) | 47.5% | 47.8% | 45.8 to 49.8% | -0.2 pp | yes |
| 60 to 100% | 3171 (1067) | 70.3% | 69.5% | 66.7 to 72.3% | +0.8 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 118 (37) | 0.5% | 2.5% | 0.0 to 10.6% | -2.0 pp | yes |
| 2 to 5% | 40 (22) | 3.7% | 2.5% | 0.0 to 10.3% | +1.2 pp | yes |
| 5 to 10% | 144 (85) | 7.7% | 13.9% | 7.0 to 22.5% | -6.2 pp | yes |
| 10 to 15% | 272 (174) | 12.8% | 16.2% | 11.3 to 21.2% | -3.3 pp | yes |
| 15 to 20% | 705 (343) | 17.5% | 20.9% | 17.1 to 24.6% | -3.3 pp | yes |
| 20 to 30% | 985 (496) | 25.2% | 27.8% | 24.4 to 31.3% | -2.6 pp | yes |
| 30 to 40% | 1679 (723) | 35.5% | 38.6% | 35.1 to 41.8% | -3.1 pp | yes |
| 40 to 60% | 4026 (1169) | 49.6% | 48.9% | 46.3 to 51.5% | +0.6 pp | yes |
| 60 to 100% | 3028 (1058) | 70.6% | 69.3% | 66.5 to 72.2% | +1.3 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1830 (475) | 0.4% | 2.1% | 1.1 to 3.2% | -1.6 pp | yes |
| 2 to 5% | 762 (471) | 3.2% | 4.7% | 3.0 to 6.9% | -1.6 pp | yes |
| 5 to 10% | 1844 (759) | 7.9% | 6.5% | 5.1 to 7.8% | +1.4 pp | yes |
| 10 to 15% | 2437 (944) | 12.4% | 12.1% | 10.5 to 13.9% | +0.3 pp | yes |
| 15 to 20% | 3016 (1159) | 17.6% | 15.1% | 13.6 to 16.5% | +2.5 pp | yes |
| 20 to 30% | 6824 (1547) | 24.9% | 24.2% | 22.6 to 25.6% | +0.7 pp | yes |
| 30 to 40% | 4528 (1432) | 34.6% | 33.8% | 32.2 to 35.5% | +0.8 pp | yes |
| 40 to 60% | 3460 (1140) | 46.3% | 45.9% | 43.0 to 48.7% | +0.4 pp | yes |
| 60 to 100% | 143 (83) | 63.3% | 72.7% | 61.3 to 83.6% | -9.4 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1683 (497) | 0.7% | 1.8% | 1.0 to 2.8% | -1.1 pp | yes |
| 2 to 5% | 1627 (732) | 3.4% | 5.0% | 3.8 to 6.5% | -1.5 pp | yes |
| 5 to 10% | 3469 (1213) | 7.6% | 8.4% | 7.2 to 9.5% | -0.8 pp | yes |
| 10 to 15% | 3626 (1391) | 12.4% | 11.5% | 10.1 to 13.0% | +0.9 pp | yes |
| 15 to 20% | 3594 (1467) | 17.4% | 16.6% | 15.3 to 18.2% | +0.8 pp | yes |
| 20 to 30% | 6256 (1697) | 24.5% | 24.4% | 23.1 to 25.8% | +0.1 pp | yes |
| 30 to 40% | 3804 (1392) | 34.2% | 35.6% | 33.8 to 37.4% | -1.4 pp | yes |
| 40 to 60% | 743 (465) | 42.3% | 50.2% | 45.8 to 54.8% | -7.9 pp | **no** |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1470 (466) | 0.8% | 1.8% | 0.9 to 2.8% | -1.0 pp | yes |
| 2 to 5% | 1132 (616) | 3.6% | 4.0% | 2.7 to 5.3% | -0.4 pp | yes |
| 5 to 10% | 3260 (1182) | 7.7% | 8.0% | 6.8 to 9.2% | -0.3 pp | yes |
| 10 to 15% | 4214 (1538) | 12.4% | 13.2% | 11.9 to 14.6% | -0.8 pp | yes |
| 15 to 20% | 3601 (1494) | 17.5% | 17.2% | 15.8 to 18.8% | +0.3 pp | yes |
| 20 to 30% | 5192 (1697) | 23.8% | 25.8% | 24.4 to 27.4% | -2.0 pp | yes |
| 30 to 40% | 1276 (684) | 34.0% | 34.6% | 31.1 to 38.6% | -0.7 pp | yes |
| 40 to 60% | 3 (3) | 40.4% | 66.7% | 0.0 to 100.0% | -26.2 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1055 (321) | 0.4% | 1.6% | 0.6 to 3.3% | -1.2 pp | yes |
| 2 to 5% | 1004 (575) | 3.7% | 4.1% | 2.6 to 5.8% | -0.4 pp | yes |
| 5 to 10% | 6743 (1475) | 8.2% | 8.8% | 7.6 to 10.0% | -0.6 pp | yes |
| 10 to 15% | 8520 (1821) | 12.4% | 13.9% | 12.9 to 15.1% | -1.5 pp | yes |
| 15 to 20% | 6092 (1740) | 17.0% | 18.0% | 16.8 to 19.3% | -1.0 pp | yes |
| 20 to 30% | 2518 (1208) | 22.5% | 25.5% | 23.3 to 27.8% | -3.0 pp | yes |
| 30 to 40% | 167 (105) | 33.7% | 32.3% | 23.1 to 42.1% | +1.4 pp | yes |

