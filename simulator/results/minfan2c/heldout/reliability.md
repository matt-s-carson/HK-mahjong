# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 104419 in 2000 rounds
- Mean predicted 21.66%, actual 22.07%
- Brier score 0.1489 (always guessing the average rate scores 0.1720; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 52; failed: 4 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 5.6 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 10930 (1965) | 49.7% | 48.3% | 46.4 to 50.0% | +1.3 pp | yes |
| 1 | 21929 (1973) | 25.7% | 25.6% | 24.7 to 26.6% | +0.1 pp | yes |
| 2 | 23667 (1989) | 19.3% | 19.7% | 18.9 to 20.4% | -0.4 pp | yes |
| 3 | 20981 (1997) | 16.2% | 17.0% | 16.4 to 17.7% | -0.9 pp | yes |
| 4 | 26912 (1994) | 13.4% | 14.5% | 13.8 to 15.2% | -1.2 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 9168 (813) | 15.6% | 15.3% | 14.4 to 16.3% | +0.3 pp | yes |
| 5-8 | 19400 (1521) | 21.8% | 21.4% | 20.9 to 21.8% | +0.4 pp | yes |
| 9-12 | 28828 (1909) | 23.0% | 22.8% | 22.5 to 23.2% | +0.2 pp | yes |
| 13+ | 47023 (2000) | 22.0% | 23.2% | 22.9 to 23.5% | -1.3 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 4815 (834) | 0.5% | 1.2% | 0.7 to 2.0% | -0.7 pp | yes |
| 2 to 5% | 4722 (1228) | 3.6% | 3.1% | 2.4 to 3.9% | +0.5 pp | yes |
| 5 to 10% | 12001 (1745) | 7.8% | 7.6% | 6.8 to 8.5% | +0.2 pp | yes |
| 10 to 15% | 18881 (1942) | 12.5% | 12.9% | 12.1 to 13.7% | -0.3 pp | yes |
| 15 to 20% | 18444 (1989) | 17.3% | 18.5% | 17.7 to 19.3% | -1.2 pp | yes |
| 20 to 30% | 21808 (1980) | 24.6% | 24.9% | 24.0 to 25.7% | -0.3 pp | yes |
| 30 to 40% | 11462 (1878) | 34.4% | 35.3% | 33.8 to 36.7% | -0.9 pp | yes |
| 40 to 60% | 9035 (1723) | 47.7% | 49.3% | 47.6 to 51.1% | -1.6 pp | yes |
| 60 to 100% | 3251 (1067) | 70.9% | 66.1% | 63.2 to 68.9% | +4.8 pp | **no** |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 6 (4) | 0.0% | 0.0% | 0.0 to 0.0% | +0.0 pp | yes |
| 2 to 5% | 1 (1) | 3.0% | 0.0% | 0.0 to 0.0% | +3.0 pp | yes |
| 5 to 10% | 46 (31) | 8.2% | 8.7% | 1.8 to 18.2% | -0.5 pp | yes |
| 10 to 15% | 189 (121) | 13.1% | 13.2% | 7.6 to 18.9% | -0.1 pp | yes |
| 15 to 20% | 444 (245) | 17.6% | 16.0% | 12.2 to 20.2% | +1.6 pp | yes |
| 20 to 30% | 933 (435) | 25.3% | 25.7% | 22.3 to 29.0% | -0.4 pp | yes |
| 30 to 40% | 1495 (681) | 35.8% | 36.7% | 33.3 to 39.7% | -0.9 pp | yes |
| 40 to 60% | 4654 (1282) | 49.4% | 49.9% | 47.4 to 52.3% | -0.5 pp | yes |
| 60 to 100% | 3162 (1061) | 71.1% | 65.5% | 62.3 to 68.1% | +5.6 pp | **no** |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 757 (291) | 0.1% | 1.2% | 0.3 to 2.3% | -1.1 pp | yes |
| 2 to 5% | 653 (347) | 3.5% | 4.1% | 2.5 to 5.9% | -0.6 pp | yes |
| 5 to 10% | 1493 (626) | 7.9% | 7.6% | 6.0 to 9.3% | +0.2 pp | yes |
| 10 to 15% | 2178 (860) | 12.6% | 12.4% | 10.6 to 14.4% | +0.2 pp | yes |
| 15 to 20% | 2801 (1075) | 17.5% | 16.3% | 14.8 to 18.0% | +1.2 pp | yes |
| 20 to 30% | 5915 (1497) | 25.1% | 24.0% | 22.5 to 25.5% | +1.1 pp | yes |
| 30 to 40% | 4583 (1434) | 34.5% | 34.2% | 32.4 to 35.9% | +0.3 pp | yes |
| 40 to 60% | 3460 (1123) | 46.3% | 48.5% | 45.8 to 51.1% | -2.1 pp | yes |
| 60 to 100% | 89 (56) | 64.2% | 86.5% | 77.9 to 94.6% | -22.3 pp | **no** |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1507 (448) | 0.8% | 0.9% | 0.3 to 1.6% | -0.1 pp | yes |
| 2 to 5% | 1229 (625) | 3.5% | 3.1% | 2.0 to 4.6% | +0.4 pp | yes |
| 5 to 10% | 2886 (1084) | 7.7% | 7.0% | 5.8 to 8.3% | +0.8 pp | yes |
| 10 to 15% | 3827 (1377) | 12.5% | 12.0% | 10.8 to 13.5% | +0.5 pp | yes |
| 15 to 20% | 3453 (1422) | 17.4% | 18.4% | 16.9 to 19.8% | -1.1 pp | yes |
| 20 to 30% | 5992 (1692) | 24.9% | 25.1% | 23.5 to 26.5% | -0.1 pp | yes |
| 30 to 40% | 3950 (1419) | 34.2% | 35.5% | 33.6 to 37.7% | -1.3 pp | yes |
| 40 to 60% | 823 (461) | 44.5% | 49.0% | 44.4 to 53.9% | -4.5 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1244 (416) | 0.6% | 1.4% | 0.5 to 2.7% | -0.8 pp | yes |
| 2 to 5% | 1297 (643) | 3.5% | 2.4% | 1.4 to 3.4% | +1.1 pp | yes |
| 5 to 10% | 3024 (1178) | 7.7% | 7.6% | 6.4 to 8.9% | +0.0 pp | yes |
| 10 to 15% | 4806 (1582) | 12.3% | 13.4% | 11.9 to 14.8% | -1.1 pp | yes |
| 15 to 20% | 3170 (1433) | 17.5% | 19.5% | 17.9 to 21.2% | -1.9 pp | yes |
| 20 to 30% | 6087 (1741) | 24.6% | 24.8% | 23.4 to 26.2% | -0.2 pp | yes |
| 30 to 40% | 1255 (710) | 33.4% | 37.2% | 33.6 to 40.7% | -3.8 pp | **no** |
| 40 to 60% | 98 (76) | 42.4% | 57.1% | 45.7 to 67.7% | -14.7 pp | **no** |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1301 (392) | 0.5% | 1.5% | 0.5 to 2.9% | -1.0 pp | yes |
| 2 to 5% | 1542 (718) | 3.6% | 3.2% | 2.0 to 4.5% | +0.4 pp | yes |
| 5 to 10% | 4552 (1419) | 7.8% | 8.0% | 6.8 to 9.2% | -0.2 pp | yes |
| 10 to 15% | 7881 (1767) | 12.7% | 13.1% | 12.1 to 14.1% | -0.4 pp | yes |
| 15 to 20% | 8576 (1898) | 17.1% | 18.9% | 17.9 to 20.0% | -1.8 pp | yes |
| 20 to 30% | 2881 (1307) | 22.7% | 26.4% | 24.5 to 28.5% | -3.8 pp | **no** |
| 30 to 40% | 179 (111) | 33.2% | 35.2% | 26.3 to 44.4% | -2.0 pp | yes |

