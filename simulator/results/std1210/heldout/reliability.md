# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 108543 in 2000 rounds
- Mean predicted 21.69%, actual 21.75%
- Brier score 0.1498 (always guessing the average rate scores 0.1702; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 54; failed: 2 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 7.1 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 11233 (1959) | 47.4% | 45.0% | 43.2 to 46.6% | +2.4 pp | yes |
| 1 | 23507 (1980) | 25.6% | 25.2% | 24.3 to 26.2% | +0.4 pp | yes |
| 2 | 22981 (1989) | 19.9% | 20.1% | 19.4 to 20.9% | -0.2 pp | yes |
| 3 | 20504 (1991) | 17.1% | 17.5% | 16.8 to 18.3% | -0.4 pp | yes |
| 4 | 30318 (1998) | 13.5% | 14.5% | 13.9 to 15.2% | -1.0 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 9814 (883) | 16.4% | 15.1% | 14.1 to 16.1% | +1.3 pp | yes |
| 5-8 | 20945 (1595) | 22.2% | 21.1% | 20.7 to 21.7% | +1.1 pp | yes |
| 9-12 | 29930 (1933) | 22.9% | 22.6% | 22.2 to 23.0% | +0.3 pp | yes |
| 13+ | 47854 (2000) | 21.8% | 22.9% | 22.5 to 23.2% | -1.1 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 3867 (738) | 0.6% | 1.7% | 1.0 to 2.5% | -1.1 pp | yes |
| 2 to 5% | 5629 (1232) | 3.7% | 3.6% | 2.8 to 4.6% | +0.0 pp | yes |
| 5 to 10% | 12895 (1779) | 7.6% | 7.5% | 6.7 to 8.4% | +0.2 pp | yes |
| 10 to 15% | 18390 (1966) | 12.6% | 12.8% | 12.1 to 13.6% | -0.3 pp | yes |
| 15 to 20% | 18255 (1986) | 17.3% | 17.8% | 17.0 to 18.6% | -0.5 pp | yes |
| 20 to 30% | 24558 (1990) | 24.4% | 25.3% | 24.5 to 26.0% | -0.8 pp | yes |
| 30 to 40% | 12814 (1889) | 34.4% | 34.1% | 32.8 to 35.4% | +0.3 pp | yes |
| 40 to 60% | 9061 (1762) | 48.1% | 45.5% | 43.8 to 47.2% | +2.6 pp | yes |
| 60 to 100% | 3074 (1029) | 67.9% | 67.0% | 64.1 to 69.8% | +0.9 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 71 (39) | 0.7% | 9.9% | 0.0 to 21.1% | -9.2 pp | yes |
| 2 to 5% | 92 (39) | 3.5% | 4.3% | 0.0 to 10.2% | -0.8 pp | yes |
| 5 to 10% | 148 (92) | 7.7% | 7.4% | 2.7 to 13.0% | +0.2 pp | yes |
| 10 to 15% | 216 (149) | 12.7% | 11.1% | 7.1 to 15.8% | +1.6 pp | yes |
| 15 to 20% | 482 (267) | 17.5% | 16.0% | 12.4 to 20.1% | +1.6 pp | yes |
| 20 to 30% | 929 (443) | 25.2% | 23.4% | 20.3 to 26.6% | +1.8 pp | yes |
| 30 to 40% | 1551 (663) | 35.8% | 32.6% | 29.6 to 35.3% | +3.3 pp | **no** |
| 40 to 60% | 4918 (1343) | 50.6% | 46.7% | 44.5 to 48.9% | +3.9 pp | **no** |
| 60 to 100% | 2826 (1012) | 68.1% | 67.7% | 64.7 to 70.9% | +0.4 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1211 (360) | 0.5% | 1.2% | 0.3 to 3.1% | -0.8 pp | yes |
| 2 to 5% | 602 (337) | 3.8% | 4.0% | 2.0 to 6.1% | -0.2 pp | yes |
| 5 to 10% | 1900 (722) | 7.6% | 6.5% | 5.1 to 8.0% | +1.1 pp | yes |
| 10 to 15% | 2095 (896) | 12.5% | 12.6% | 11.0 to 14.1% | -0.1 pp | yes |
| 15 to 20% | 2635 (1088) | 17.6% | 16.2% | 14.5 to 17.9% | +1.3 pp | yes |
| 20 to 30% | 5827 (1496) | 25.1% | 25.7% | 24.3 to 27.1% | -0.6 pp | yes |
| 30 to 40% | 5506 (1530) | 34.7% | 34.3% | 32.5 to 36.0% | +0.5 pp | yes |
| 40 to 60% | 3483 (1163) | 45.6% | 44.3% | 41.5 to 46.6% | +1.3 pp | yes |
| 60 to 100% | 248 (116) | 65.6% | 58.5% | 47.2 to 69.7% | +7.1 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 939 (338) | 0.6% | 1.6% | 0.4 to 2.9% | -1.0 pp | yes |
| 2 to 5% | 1372 (613) | 3.6% | 3.9% | 2.5 to 5.6% | -0.3 pp | yes |
| 5 to 10% | 2924 (1056) | 7.6% | 7.6% | 6.3 to 9.0% | +0.0 pp | yes |
| 10 to 15% | 2999 (1290) | 12.5% | 11.9% | 10.3 to 13.3% | +0.6 pp | yes |
| 15 to 20% | 3335 (1409) | 17.5% | 17.8% | 16.4 to 19.1% | -0.3 pp | yes |
| 20 to 30% | 6567 (1706) | 25.0% | 25.2% | 23.9 to 26.5% | -0.3 pp | yes |
| 30 to 40% | 4211 (1468) | 34.1% | 34.6% | 33.0 to 36.5% | -0.5 pp | yes |
| 40 to 60% | 634 (395) | 42.8% | 43.4% | 38.3 to 48.3% | -0.6 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 794 (305) | 0.7% | 1.0% | 0.3 to 2.0% | -0.3 pp | yes |
| 2 to 5% | 1488 (669) | 3.7% | 3.2% | 2.0 to 4.3% | +0.4 pp | yes |
| 5 to 10% | 2639 (1100) | 7.5% | 6.8% | 5.6 to 8.1% | +0.8 pp | yes |
| 10 to 15% | 3178 (1397) | 12.6% | 12.2% | 10.8 to 13.7% | +0.3 pp | yes |
| 15 to 20% | 4237 (1610) | 17.5% | 17.6% | 16.3 to 18.9% | -0.0 pp | yes |
| 20 to 30% | 6613 (1803) | 24.1% | 25.8% | 24.5 to 27.0% | -1.7 pp | yes |
| 30 to 40% | 1529 (846) | 32.8% | 33.6% | 30.8 to 36.4% | -0.8 pp | yes |
| 40 to 60% | 26 (19) | 44.6% | 34.6% | 13.6 to 53.6% | +10.0 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 852 (298) | 0.7% | 2.2% | 1.0 to 3.8% | -1.6 pp | yes |
| 2 to 5% | 2075 (749) | 3.7% | 3.7% | 2.5 to 5.2% | +0.0 pp | yes |
| 5 to 10% | 5284 (1471) | 7.8% | 8.2% | 7.0 to 9.4% | -0.4 pp | yes |
| 10 to 15% | 9902 (1866) | 12.6% | 13.4% | 12.4 to 14.4% | -0.8 pp | yes |
| 15 to 20% | 7566 (1883) | 17.1% | 18.7% | 17.6 to 19.8% | -1.6 pp | yes |
| 20 to 30% | 4622 (1616) | 23.1% | 24.4% | 23.1 to 25.8% | -1.3 pp | yes |
| 30 to 40% | 17 (9) | 34.9% | 58.8% | 21.4 to 88.9% | -24.0 pp | yes |

