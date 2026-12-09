# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 100915 in 2000 rounds
- Mean predicted 22.25%, actual 22.55%
- Brier score 0.1531 (always guessing the average rate scores 0.1747; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 53; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 9.4 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10929 (1968) | 48.0% | 47.8% | 46.1 to 49.5% | +0.2 pp | yes |
| 1 | 20884 (1966) | 26.3% | 26.3% | 25.3 to 27.3% | -0.0 pp | yes |
| 2 | 22551 (1993) | 20.3% | 20.1% | 19.3 to 20.9% | +0.2 pp | yes |
| 3 | 19966 (1991) | 17.1% | 18.0% | 17.3 to 18.7% | -0.8 pp | yes |
| 4 | 26585 (1997) | 14.0% | 14.8% | 14.2 to 15.6% | -0.8 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 7685 (739) | 14.4% | 15.7% | 14.6 to 16.7% | -1.2 pp | yes |
| 5-8 | 18413 (1474) | 22.1% | 21.7% | 21.2 to 22.1% | +0.4 pp | yes |
| 9-12 | 28448 (1916) | 23.6% | 23.1% | 22.8 to 23.5% | +0.5 pp | yes |
| 13+ | 46369 (2000) | 22.8% | 23.7% | 23.5 to 24.0% | -0.9 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 2583 (578) | 0.6% | 1.0% | 0.5 to 1.7% | -0.4 pp | yes |
| 2 to 5% | 3927 (1029) | 3.6% | 4.6% | 3.4 to 5.6% | -0.9 pp | yes |
| 5 to 10% | 10996 (1654) | 7.8% | 7.6% | 6.9 to 8.6% | +0.2 pp | yes |
| 10 to 15% | 18620 (1947) | 12.6% | 12.6% | 11.8 to 13.4% | +0.1 pp | yes |
| 15 to 20% | 18505 (1984) | 17.5% | 17.6% | 16.8 to 18.3% | -0.1 pp | yes |
| 20 to 30% | 23970 (1988) | 24.3% | 25.1% | 24.4 to 25.9% | -0.8 pp | yes |
| 30 to 40% | 9492 (1817) | 34.7% | 35.9% | 34.2 to 37.3% | -1.2 pp | yes |
| 40 to 60% | 9863 (1771) | 48.1% | 48.3% | 46.6 to 50.0% | -0.2 pp | yes |
| 60 to 100% | 2959 (1060) | 67.4% | 65.3% | 62.5 to 68.4% | +2.1 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 5 (4) | 0.0% | 0.0% | 0.0 to 0.0% | +0.0 pp | yes |
| 2 to 5% | 9 (8) | 4.5% | 11.1% | 0.0 to 37.5% | -6.6 pp | yes |
| 5 to 10% | 53 (38) | 6.8% | 15.1% | 5.4 to 26.8% | -8.3 pp | yes |
| 10 to 15% | 340 (182) | 13.3% | 17.9% | 13.3 to 23.0% | -4.6 pp | yes |
| 15 to 20% | 309 (201) | 17.3% | 19.4% | 14.6 to 24.6% | -2.1 pp | yes |
| 20 to 30% | 910 (410) | 25.9% | 27.3% | 23.8 to 30.8% | -1.3 pp | yes |
| 30 to 40% | 1637 (690) | 35.7% | 37.1% | 34.3 to 39.8% | -1.3 pp | yes |
| 40 to 60% | 4870 (1340) | 49.9% | 49.4% | 47.5 to 51.5% | +0.5 pp | yes |
| 60 to 100% | 2796 (1042) | 67.7% | 65.5% | 62.5 to 68.5% | +2.2 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 566 (220) | 0.0% | 1.4% | 0.5 to 2.4% | -1.4 pp | yes |
| 2 to 5% | 737 (339) | 3.8% | 5.0% | 3.2 to 7.0% | -1.2 pp | yes |
| 5 to 10% | 1467 (579) | 7.5% | 7.6% | 6.2 to 9.3% | -0.1 pp | yes |
| 10 to 15% | 2219 (842) | 12.4% | 12.4% | 10.8 to 14.2% | -0.1 pp | yes |
| 15 to 20% | 2321 (1020) | 17.7% | 16.1% | 14.3 to 17.7% | +1.7 pp | yes |
| 20 to 30% | 5846 (1501) | 24.8% | 25.1% | 23.8 to 26.6% | -0.3 pp | yes |
| 30 to 40% | 3783 (1344) | 34.8% | 35.0% | 33.3 to 37.1% | -0.3 pp | yes |
| 40 to 60% | 3782 (1197) | 47.3% | 47.2% | 44.6 to 49.6% | +0.1 pp | yes |
| 60 to 100% | 163 (99) | 63.4% | 62.6% | 51.7 to 73.0% | +0.9 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 801 (268) | 0.7% | 0.6% | 0.1 to 1.3% | +0.0 pp | yes |
| 2 to 5% | 1379 (572) | 3.5% | 3.5% | 2.3 to 4.9% | +0.0 pp | yes |
| 5 to 10% | 2536 (980) | 7.8% | 6.5% | 5.4 to 7.8% | +1.3 pp | yes |
| 10 to 15% | 3405 (1327) | 12.5% | 11.5% | 10.3 to 12.6% | +1.0 pp | yes |
| 15 to 20% | 3356 (1411) | 17.6% | 17.0% | 15.4 to 18.6% | +0.6 pp | yes |
| 20 to 30% | 6414 (1729) | 24.9% | 24.4% | 23.1 to 25.6% | +0.5 pp | yes |
| 30 to 40% | 3459 (1336) | 34.3% | 35.0% | 32.9 to 37.2% | -0.6 pp | yes |
| 40 to 60% | 1201 (662) | 43.2% | 47.3% | 43.1 to 51.0% | -4.1 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 736 (278) | 0.8% | 0.8% | 0.0 to 2.1% | -0.1 pp | yes |
| 2 to 5% | 889 (502) | 3.7% | 4.9% | 3.3 to 7.1% | -1.2 pp | yes |
| 5 to 10% | 2686 (1087) | 7.8% | 8.1% | 6.8 to 9.5% | -0.3 pp | yes |
| 10 to 15% | 3740 (1443) | 12.5% | 12.4% | 11.2 to 13.9% | +0.1 pp | yes |
| 15 to 20% | 3610 (1542) | 17.5% | 17.2% | 15.8 to 18.6% | +0.3 pp | yes |
| 20 to 30% | 7727 (1858) | 24.3% | 25.6% | 24.6 to 26.8% | -1.3 pp | yes |
| 30 to 40% | 568 (373) | 33.4% | 42.8% | 37.2 to 48.3% | -9.4 pp | **no** |
| 40 to 60% | 10 (9) | 40.9% | 70.0% | 40.0 to 91.7% | -29.1 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 475 (191) | 0.7% | 1.3% | 0.0 to 3.1% | -0.6 pp | yes |
| 2 to 5% | 913 (468) | 3.6% | 5.4% | 3.3 to 7.5% | -1.8 pp | yes |
| 5 to 10% | 4254 (1241) | 7.9% | 7.9% | 6.9 to 9.4% | -0.0 pp | yes |
| 10 to 15% | 8916 (1824) | 12.8% | 12.8% | 11.8 to 13.9% | -0.1 pp | yes |
| 15 to 20% | 8909 (1909) | 17.3% | 18.2% | 17.2 to 19.3% | -0.9 pp | yes |
| 20 to 30% | 3073 (1456) | 21.7% | 24.8% | 23.0 to 26.3% | -3.1 pp | **no** |
| 30 to 40% | 45 (45) | 30.7% | 46.7% | 31.1 to 60.0% | -15.9 pp | **no** |

