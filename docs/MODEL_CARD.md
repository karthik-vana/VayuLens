# VayuLens model card · release 3

**Task.** Given a supported Indian city, bulletin date in India and 4 pm city AQI, estimate the next calendar day's 4 pm city AQI on the Indian scale. Replay and manual mode use identical weights. The optional HTTP endpoint shares the same JavaScript function.

**Appropriate use.** Compare plausible next-day values and learn where a simple forecast fails. Check official conditions before time-sensitive decisions. This system cannot establish whether a particular person, street or outdoor activity is safe.

## Data lineage and checks

| Source | Use |
|---|---|
| [Central Pollution Control Board](https://airquality.cpcb.gov.in/ccr/repository/aqi) | Origin of daily city readings |
| [koushikxy, snapshot 7f30cf5](https://github.com/koushikxy/india-city-air-quality-python/tree/7f30cf5064e30b3b8b85eb196d7b40028d6783bc) | Clean bulletin extraction covering 1 May 2015 through 22 November 2026 |
| [UrbanEmissions, snapshot 7795b59](https://github.com/urbanemissionsinfo/AQI_bulletins/tree/7795b59c3db79045fe36e52494a95c52713863a3) | Second extraction of 2026 bulletins through 25 October |

Full download paths and SHA-256 checksums are in [ml/data.py](../ml/data.py). The pipeline verifies the two files, requires unique city/date keys and rejects missing or invalid AQI. The second extraction matched all 68,988 overlapping city/date values, including 6,801 in the selected cities. Both share the underlying CPCB source. This tests transcription agreement on the overlap, not sensor correctness, and does not independently verify every historical row.

The first file has 551,221 records for 338 city labels. The selected panel has 83,910 observations across 24 cities, prioritizing geographic diversity, longer histories and Andhra Pradesh coverage. The fixed list is in the data module. The calendar join discards 2,040 records with no next-day match. Missing days have no imputed targets. City monitoring coverage and station mix vary over time. City averages can hide local extremes. The panel does not represent all of India.

## Time splits and model choice

The split key is always the **target day**. A reading may be yesterday’s outcome and today's available input. Test labels cannot enter earlier features. Historical replay reveals an outcome only after the user requests it.

| Phase | Target dates | Role |
|---|---|---|
| Search | 2023 and 2024 | Fit through each preceding December, then evaluate the next whole year |
| Final fit | 2 May 2015 – 31 Dec 2024 | 65,915 next-day pairs |
| Calibration | 2025 | 8,360 pairs for interval widths and risk calibration |
| Retrospective comparison | 1 Jan – 22 Nov 2026 | 7,595 pairs across 326 days |

The original nine settings are scored by the arithmetic mean of 2023 and 2024 mean absolute error (MAE). All point models learn (next AQI − observed AQI) / 50. At inference, the change is rescaled and added to the observed value, then clipped to 0–500 and rounded to a whole point.

Features comprise observed AQI, training-fold city/month median, difference from that median, log reading, annual and semiannual harmonics, day-of-week harmonics, city indicators and their interactions with the difference. Daily time features use the known forecast date. No pollutant measured after issuance, future station count or observed next-day value is supplied. No random split or label interpolation is used.

| Family | Tried | Selected | Validation MAE 2023 / 2024 |
|---|---|---|---|
| Two-day gradient boosting | (7,90), (12,130), (20,150) on adjacent readings | 12 leaves, 130 rounds | 20.00 / 18.30 |
| Histogram gradient boosting | Leaves and rounds of (7,80), (15,120), (15,200) | 7 leaves, 80 rounds, absolute-error loss | 20.10 / 18.43 |
| Neural network | Hidden layers of 16, 32→12, 48→16 | 16 ReLU units, Adam | 20.45 / 18.55 |
| Ridge | Penalty 1, 20, 150 | 150 | 20.48 / 18.81 |

The original one-reading search selected boosted trees. Version 2 adds the prior calendar day's reading, signed and absolute changes, and change divided by the sum of both readings plus 10. Models train only on earlier information. The trend model uses 64,386 fit pairs and 8,242 calibration pairs. Of 7,595 test cases, 7,517 have the required prior. The remaining 78 use the original boosted trees point and range. On the 7,517 common cases the new MAE was 16.504 versus 16.606 for the one-reading model. All six approaches get separate interval calibration. The no-change forecast has no fitted point weights.

The 2026 comparison period had already been seen for version 1. It is a retrospective benchmark for versions 2 and 3. No city-specific winner was selected. A new, prospectively collected period is needed to assess generalization. Open-Meteo values do not enter model fitting, inference or these scores.

## Uncertainty

For each city and model, sort the 2025 scores given by absolute prediction error divided by the square root of (input AQI + 10). Use rank ceil(0.8 × (n + 1)), capped at n. Multiply by the square root of (new AQI + 10) and round the radius up. Clip endpoints to the scale. The result targets 80% coverage across similar observations. Serial dependence, seasonality, policy changes and station changes can alter coverage. It is not an 80% guarantee for an individual day.

The limited-support flag is set outside the city's training range, or when fewer than 20 training readings occur in the current 10-point bin and its two adjacent bins combined. This warning does not filter the published metrics. Manual inputs after the evaluation window are also flagged in the interface.

## Error analysis

| Approach | MAE | RMSE | Mean signed error | 90th percentile absolute error | Band match | Range coverage | Mean width |
|---|---:|---:|---:|---:|---:|---:|---:|
| Two-day trend with fallback | 16.471 | 25.336 | +1.343 | 40 | 75.94% | 82.70% | 53.10 |
| Seasonal trees | 16.472 | 25.351 | +1.253 | 40 | 76.13% | 82.82% | 53.08 |
| Boosted trees | 16.573 | 25.535 | +1.521 | 40 | 76.00% | 82.74% | 53.40 |
| Neural network | 17.100 | 25.707 | +3.391 | 42 | 75.38% | 82.90% | 55.24 |
| Ridge | 17.151 | 25.672 | +3.662 | 41 | 74.98% | 82.95% | 55.78 |
| No change | 17.130 | 26.900 | +0.243 | 41 | 75.81% | 82.71% | 55.56 |

The most important failure is **missing pollution spikes**. Two-day trend missed 156 of the 504 high days and raised 153 false alarms. On those high days it averaged 39.145 points of absolute error, with a mean signed error of −19.565 and 72.62% coverage. Boosted trees predicted 200 or below on 153 of 504 days above 200 and raised 161 false alarms at that threshold. Average absolute error on those high days was 39 points and signed error was −19.51. High-day interval coverage fell to 72.62%. The neural network missed 148 high days but produced 174 false alarms. In Visakhapatnam, boosted trees missed 10 of 24 such days versus 7 for persistence. An improvement in average error does not ensure better warnings.

Persistence beat the recommended model on MAE in Guwahati, Hyderabad, Kanpur, Kolkata, Lucknow, Mumbai and Patna. City samples range from 220 to 326 test pairs. The measure weights each observed pair equally, not each city or resident equally.

The average gain over persistence was 0.658 points for Two-day trend. A paired circular block bootstrap with 4,000 draws of 14-day blocks, keeping all city observations together on each date, gave an approximate 95% interval of 0.422 to 0.889 points. The interval describes sampling variation within this period only. [Seven- and 28-day sensitivity checks](uncertainty.json) are included. [Full machine-readable results](../public/scores.json) include month and city summaries.

## Version 3 additions

Two independent histogram-boosting models add seasonal context. They include AQI scaled to the city’s usual month, neighbouring-month difference, city climate, previous-reading availability and calendar day and month. If the prior is missing, the new models use a zero change and a missing-history indicator. Existing Two-day trend still falls back to Boosted trees. We compared (leaves, rounds) settings (5,65), (9,95), (13,120) using the mean of two rolling validation years, 2023 and 2024. Each fit uses the preceding years alone.

**Seasonal trees** used 9 leaves and 95 rounds based on validation MAE. The average test error was 16.472 versus 16.471 for Two-day trend. The small difference gives no evidence of a material improvement. The existing default remains. Band agreement rose from 75.94% to 76.13% and high-day misses fell from 156 to 154 in this period.

**Poor-air probability** uses a binary target, next-day AQI above 200. A separate classifier with 9 leaves and 95 rounds minimized validation Brier score. A sigmoid fitted on 2025 raw scores calibrates probabilities. The Brier score is the mean squared difference between the probability and observed event (0 or 1). A lower score is better. Choosing another AQI predictor does not change this risk model.

| Evaluation on 7,595 city-days | Result |
|---|---:|
| Brier score | 0.027969 |
| Brier score for repeating today’s high/low flag | 0.041870 |
| Brier score for the training prevalence | 0.071626 |
| Average precision | 0.78037 |
| Misses / false alarms at 20% | 78 / 341 |
| Misses / false alarms at 50% | 190 / 105 |

The full-panel scores precede suppression. The app hides 23 of 7,595 risk predictions due to sparse support or a reading outside the training range. On 7,572 displayed cases, Brier score was 0.02791. With every prior hidden, 7,576 cases remained and the score was 0.02843. The raw 30–50% group averaged 39.5% predicted and 34.4% observed over 209 cases. These estimates are imperfect and should never be treated as medical advice or an official alert. See risk.bins in the [score file](../public/scores.json). Threshold figures are descriptive only.

## Operation and monitoring

The page calculates limited-support counts, model latency and error on examples for which the user has revealed outcomes. The statistics disappear on refresh. The API logs model identifier and limited-support status only. The host may retain standard request metadata. Neither route gathers real-world future labels. A fair update requires new bulletin outcomes, a fresh forward test period and a review of severe-day misses and city errors before promotion.

## Replay and report integrity

The seven quick examples in each of the 24 cities are the last seven valid bulletin dates whose prior reading, input and next-day outcome agree in both pinned extractions. They are selected by date and availability alone. The two archives share CPCB as their source. This selection verifies transcription on the included rows and cannot establish instrument accuracy. The larger replay file contains all 7,595 evaluation pairs from the primary source. Its hash is checked before the browser enables additional dates. The observed next-day value is held apart from the method inputs.

The large-change warning is a retrospective diagnostic. For 544 cases with absolute difference between current and previous AQI at least 50, Two-day trend MAE was 33.26 and interval coverage was 364/544 (66.91%). This warning changes neither the probability nor the interval. It was added after looking at this period. No new accuracy or prospective reliability claim follows from it.
