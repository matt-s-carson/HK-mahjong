# Win-chance estimate: held-out check

Run: `heldout`. Each decision is one discard: the estimate for the target the player chose, and whether that player won the round. These seeds were not used to fit the correction tables. Intervals come from resampling whole rounds.

- Decisions: 105252 in 2000 rounds
- Mean predicted 21.17%, actual 21.59%
- Brier score 0.1457 (always guessing the average rate scores 0.1693; lower is better)
- Cells checked (each distance, each stage, each bucket, and each distance-by-bucket cell with 200+ decisions): 56; failed: 0 (a cell passes when the prediction is inside the interval or within 3 pp)
- Largest gap: 7.5 pp

### By distance from ready

| Distance | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 | 11855 (1970) | 46.4% | 46.4% | 44.9 to 48.1% | -0.0 pp | yes |
| 1 | 23391 (1979) | 24.5% | 24.5% | 23.6 to 25.5% | -0.0 pp | yes |
| 2 | 24068 (1990) | 19.0% | 19.1% | 18.4 to 19.8% | -0.1 pp | yes |
| 3 | 19024 (1987) | 15.6% | 15.7% | 15.0 to 16.5% | -0.1 pp | yes |
| 4 | 26914 (1996) | 13.1% | 14.5% | 13.7 to 15.2% | -1.4 pp | yes |

### By stage of the hand (turns left)

| Turns left | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0-4 | 9260 (811) | 15.0% | 13.8% | 12.8 to 14.7% | +1.3 pp | yes |
| 5-8 | 19525 (1558) | 21.8% | 20.8% | 20.4 to 21.3% | +1.0 pp | yes |
| 9-12 | 29333 (1928) | 22.6% | 22.5% | 22.0 to 22.9% | +0.1 pp | yes |
| 13+ | 47134 (2000) | 21.3% | 22.9% | 22.5 to 23.2% | -1.7 pp | yes |

### All decisions by estimate

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 4315 (805) | 0.6% | 1.1% | 0.7 to 1.6% | -0.4 pp | yes |
| 2 to 5% | 5188 (1262) | 3.6% | 3.8% | 3.0 to 4.7% | -0.2 pp | yes |
| 5 to 10% | 13787 (1799) | 7.7% | 8.0% | 7.2 to 8.9% | -0.3 pp | yes |
| 10 to 15% | 19777 (1971) | 12.5% | 12.6% | 11.8 to 13.5% | -0.1 pp | yes |
| 15 to 20% | 18586 (1983) | 17.3% | 17.4% | 16.6 to 18.1% | -0.0 pp | yes |
| 20 to 30% | 19597 (1979) | 24.2% | 24.9% | 23.9 to 25.7% | -0.7 pp | yes |
| 30 to 40% | 11581 (1868) | 34.5% | 35.1% | 33.9 to 36.5% | -0.6 pp | yes |
| 40 to 60% | 9520 (1737) | 48.1% | 49.5% | 47.6 to 51.3% | -1.4 pp | yes |
| 60 to 100% | 2901 (983) | 68.7% | 68.7% | 65.7 to 71.6% | -0.0 pp | yes |

### Distance 0

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 59 (32) | 0.5% | 6.8% | 0.0 to 18.2% | -6.2 pp | yes |
| 2 to 5% | 80 (50) | 3.8% | 3.8% | 1.1 to 8.9% | +0.0 pp | yes |
| 5 to 10% | 259 (124) | 7.6% | 8.9% | 4.6 to 13.7% | -1.3 pp | yes |
| 10 to 15% | 367 (197) | 12.6% | 16.6% | 11.6 to 22.2% | -4.0 pp | yes |
| 15 to 20% | 479 (281) | 17.4% | 16.1% | 12.2 to 20.1% | +1.3 pp | yes |
| 20 to 30% | 993 (485) | 25.4% | 23.5% | 20.1 to 26.8% | +1.9 pp | yes |
| 30 to 40% | 1727 (730) | 35.5% | 33.9% | 30.9 to 36.8% | +1.6 pp | yes |
| 40 to 60% | 5089 (1360) | 50.2% | 51.0% | 48.7 to 53.0% | -0.7 pp | yes |
| 60 to 100% | 2802 (973) | 68.9% | 68.7% | 65.8 to 72.0% | +0.2 pp | yes |

### Distance 1

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1293 (402) | 0.4% | 0.8% | 0.4 to 1.2% | -0.4 pp | yes |
| 2 to 5% | 994 (431) | 3.6% | 2.6% | 1.6 to 3.8% | +1.0 pp | yes |
| 5 to 10% | 1888 (698) | 7.5% | 7.3% | 5.9 to 8.8% | +0.2 pp | yes |
| 10 to 15% | 2443 (949) | 12.6% | 13.1% | 11.4 to 14.9% | -0.5 pp | yes |
| 15 to 20% | 2533 (1086) | 17.6% | 16.9% | 15.1 to 18.6% | +0.7 pp | yes |
| 20 to 30% | 5865 (1506) | 25.0% | 24.2% | 22.8 to 25.9% | +0.8 pp | yes |
| 30 to 40% | 4985 (1469) | 34.6% | 34.6% | 32.8 to 36.6% | +0.0 pp | yes |
| 40 to 60% | 3291 (1062) | 46.6% | 48.6% | 45.6 to 51.3% | -2.0 pp | yes |
| 60 to 100% | 99 (61) | 63.5% | 68.7% | 54.9 to 81.3% | -5.2 pp | yes |

### Distance 2

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 1187 (381) | 0.7% | 0.7% | 0.2 to 1.4% | -0.0 pp | yes |
| 2 to 5% | 1344 (583) | 3.5% | 3.7% | 2.6 to 5.0% | -0.2 pp | yes |
| 5 to 10% | 3236 (1124) | 7.7% | 6.4% | 5.4 to 7.6% | +1.2 pp | yes |
| 10 to 15% | 4020 (1417) | 12.5% | 11.5% | 10.2 to 12.7% | +1.1 pp | yes |
| 15 to 20% | 3723 (1465) | 17.5% | 17.2% | 15.8 to 18.6% | +0.3 pp | yes |
| 20 to 30% | 6015 (1687) | 24.6% | 24.8% | 23.3 to 26.0% | -0.2 pp | yes |
| 30 to 40% | 3646 (1363) | 34.0% | 36.0% | 34.0 to 38.1% | -2.1 pp | yes |
| 40 to 60% | 897 (473) | 43.4% | 47.2% | 42.8 to 51.3% | -3.8 pp | yes |

### Distance 3

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 910 (350) | 0.9% | 2.2% | 1.0 to 3.8% | -1.3 pp | yes |
| 2 to 5% | 1331 (684) | 3.5% | 3.7% | 2.5 to 4.9% | -0.2 pp | yes |
| 5 to 10% | 3100 (1208) | 7.7% | 7.5% | 6.1 to 8.7% | +0.2 pp | yes |
| 10 to 15% | 3808 (1476) | 12.5% | 11.0% | 9.8 to 12.4% | +1.5 pp | yes |
| 15 to 20% | 4447 (1614) | 17.6% | 16.8% | 15.7 to 18.0% | +0.8 pp | yes |
| 20 to 30% | 4267 (1546) | 23.7% | 26.4% | 24.6 to 28.1% | -2.7 pp | yes |
| 30 to 40% | 918 (541) | 33.6% | 34.2% | 30.5 to 37.9% | -0.6 pp | yes |
| 40 to 60% | 243 (149) | 41.8% | 37.9% | 29.8 to 45.8% | +3.9 pp | yes |

### Distance 4

| Estimate | Decisions (rounds) | Mean predicted | Actual win rate | 95% interval | Gap | Pass |
|---|---|---|---|---|---|---|
| 0 to 2% | 866 (279) | 0.8% | 0.6% | 0.1 to 1.2% | +0.2 pp | yes |
| 2 to 5% | 1439 (672) | 3.6% | 4.8% | 3.3 to 6.3% | -1.2 pp | yes |
| 5 to 10% | 5304 (1488) | 7.8% | 9.5% | 8.1 to 10.9% | -1.7 pp | yes |
| 10 to 15% | 9139 (1887) | 12.5% | 13.5% | 12.6 to 14.5% | -1.1 pp | yes |
| 15 to 20% | 7404 (1835) | 17.0% | 18.0% | 17.0 to 19.1% | -1.0 pp | yes |
| 20 to 30% | 2457 (1239) | 22.1% | 24.8% | 22.8 to 26.8% | -2.8 pp | yes |
| 30 to 40% | 305 (144) | 34.2% | 41.6% | 33.2 to 50.7% | -7.5 pp | yes |

