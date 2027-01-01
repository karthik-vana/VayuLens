<p align="center"><img src="public/mark.svg" width="75" alt=""></p>
<h1 align="center">VayuLens</h1>
<p align="center">Check the air near you, compare the week and estimate tomorrow’s AQI from an Indian city bulletin.</p>
<p align="center"><a href="https://vayulens-kv.vercel.app/"><b>Open VayuLens</b></a> · <a href="https://vayulens-kv.vercel.app/#india">India map</a> · <a href="https://vayulens-kv.vercel.app/#predict">Try a forecast</a> · <a href="docs/MODEL_CARD.md">Model card</a> · <a href="docs/OPERATIONS.md">API guide</a> · <a href="docs/RESEARCH.md">Research</a></p>

![VayuLens current conditions and hourly outlook in Visakhapatnam](docs/desktop.jpg)

## A one-minute tour

1. **Today** opens the current air estimates near Visakhapatnam. Pick another city at the top. Select PM2.5 or PM10, then tap the chart or use the arrow keys to compare hours. Lower levels can still be high.
2. **[7 days](https://vayulens-kv.vercel.app/#week)** shows daily weather and available particle averages. An average requires 24 valid hourly values for the same Indian calendar day. The global air forecast usually covers about five days. Dashes mean unavailable.
3. **[India map](https://vayulens-kv.vercel.app/#india)** labels 28 states and 8 union territories. Switch to Cities for 48 reference locations. Choosing a point updates the city at the top and the next tab. Tap a name, dot or connecting line. If city dots overlap, choose from the nearby cities. In States, Delhi shows Qutub Minar, Uttarakhand shows Kedarnath Temple and Uttar Pradesh shows the [Taj Mahal in Agra](https://agra.nic.in/tourism/). The air and weather readings follow the selected city. Switch to Cities for Dehradun’s Forest Research Institute or Delhi’s India Gate. The map represents selected points. A single city cannot describe its whole region.
4. **[Predict AQI](https://vayulens-kv.vercel.app/#predict)** accepts an Indian 4 pm city AQI from [CPCB](https://airquality.cpcb.gov.in/ccr/repository/aqi). Add the previous day’s reading if available. Choose **Try real data** to replay a recorded bulletin. **Try another day** cycles through the seven latest matched examples for the city. **Show actual** reveals what happened. To test the full archive, select 21 November 2026 in Visakhapatnam. Two-day trend estimates **102** with range **68–136**. The actual value was **89**, a 13-point error.
5. **Save PDF** downloads a one-page illustrated report with inputs, model, forecast, range and risk. **Save CSV** keeps the figures in spreadsheet form. Reveal the outcome first to include the actual reading. The PDF also shows the absolute error when revealed. Both downloads are generated on your device.
6. **[Models](https://vayulens-kv.vercel.app/#models)** compares the same case across six methods. Change the scope to your city or inspect missed high days. **[About](https://vayulens-kv.vercel.app/#about)** explains the terms, data and limitations.

VayuLens is a personal, non-commercial project by **Karthik Vana**. The map shows particle mass in µg/m³. The daily forecast uses the Indian Air Quality Index. Enter a bulletin value for a new AQI prediction. The app keeps the two scales separate. It provides estimates for planning and education. Check official reports and local guidance before acting.

<details><summary>Explore the interface</summary>

![Labelled India map](docs/atlas.jpg)
![Weekly weather and air coverage](docs/week.jpg)
![A historical prediction with estimated range and risk](docs/prediction.jpg)
<img src="docs/mobile.jpg" width="340" alt="Today on a phone">
</details>

## Did the models beat yesterday's reading?

The test set covers **7,595** next-day forecasts from 1 January through 22 November 2026. An error of 16.47 means the estimate differs from the observation by about 17 AQI points on average. Lower is better.

| Approach | Mean absolute error | RMSE | Band match | Inside estimated range |
|---|---:|---:|---:|---:|
| **Two-day trend with fallback** | **16.47** | **25.34** | 75.94% | 82.70% |
| Seasonal trees | 16.47 | 25.35 | 76.13% | 82.82% |
| Boosted trees | 16.57 | 25.54 | 76.00% | 82.74% |
| Neural network | 17.10 | 25.71 | 75.38% | 82.90% |
| Ridge regression | 17.15 | 25.67 | 74.98% | 82.95% |
| Repeat today's reading | 17.13 | 26.90 | 75.81% | 82.71% |

Two-day trend reduced average error by **3.84%** against repeating the last reading. It beat that baseline in 17 of 24 cities. It reduced error by **0.61%** against the original Boosted trees model, but missed **156 of 504** days above 200 versus 153 for the original. The new approach revisits a known evaluation period. These are retrospective results and a future test is needed. Air quality can change faster than historical patterns suggest. Check the official bulletin and local guidance before acting.

### Probability of daily AQI above 200

We trained a separate gradient-boosted classifier with the same date boundaries and calibrated its probabilities on 2025 data. Its Brier score was **0.02797** compared with **0.04187** for simply repeating whether today crossed 200. Smaller is better. At a 20% threshold it missed 78 high days and flagged 341 other days incorrectly. This is an example tradeoff, not an alert rule. We suppress probabilities for sparse cases in the app. See the calibration bins under Models.

The [model card](docs/MODEL_CARD.md) explains exactly how the models were chosen and which cities favored the baseline. [Full scores](public/scores.json) · [Block bootstrap](docs/uncertainty.json) · [Runtime benchmark](docs/benchmark.json) · [Browser evidence](docs/browser.json).

## Architecture

```mermaid
flowchart TD
  A["CPCB bulletin archive"] --> C["Verify hashes and overlapping readings"]
  B["UrbanEmissions extraction"] --> C
  C --> D["Join consecutive days per city"]
  D --> E["Rolling validation and model fitting"]
  E --> F["Calibrate ranges on 2025"]
  F --> G["Freeze numeric parameters"]
  E --> R["Train high-day classifier"]
  R --> S["Calibrate probability on 2025"]
  S --> G
  D --> H["Reserve 2026 outcomes"]
  G --> I["Python and JavaScript parity tests"]
  H --> I
  I --> J["Browser replay and manual forecast"]
  I --> K["Optional Node forecast endpoint"]
  L["CAMS via Open-Meteo"] --> M["Validate units, time and location"]
  N["Open-Meteo weather"] --> M
  M --> O["Cached groups of eight cities"]
  O --> P["Map and hourly outlook"]
```

The core predictor uses a city, a date and an integer AQI and an optional previous-day AQI. All models predict a change from the current value. The app shows how the output would change for a different input while holding the city and date fixed. The UI needs no remote model service. The API is a separate entry point for software integrations.

## Local setup

Start from the repository root with Node.js 24. No package installation is needed to use the included model.

```bash
npm start
```

Open [localhost on port 4173](http://127.0.0.1:4173/). The supplied server is for local development. Use the [deployment guide](docs/OPERATIONS.md) for Vercel.

### Run the checks

```bash
npm test
npm run benchmark
node tests/compare.mjs
npm ci --ignore-scripts
npm run qa
```

The Linux build uses a packaged headless Chromium. On other platforms point CHROME_PATH to a local Chromium executable. The QA suite checks all city selectors, each model, input validation, navigation, chart interactions, range explanations, illustrated PDF and CSV downloads, responsive layouts, motion settings, axe checks and HTTP responses. To run it against the public demo from a POSIX shell, use the following command.

```bash
QA_BASE=https://vayulens-kv.vercel.app npm run qa
```

### Reproduce training

Use Python 3.12 and Node 24. The first run downloads two pinned public snapshots from GitHub and checks their hashes. Training replaces the local numeric assets. Run from a clean branch and review the results before release.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m ml.data
python -m unittest discover -s tests -p '*_test.py'
python -m ml.train
python -m ml.trend
python -m ml.risk
python -m ml.evaluate
python -m ml.examples
node tests/parity.mjs
npm test
```

Windows PowerShell users can activate the environment with `.venv\\Scripts\\Activate.ps1`. Training fixes the estimator seeds and limits native thread pools. Platform math libraries can still affect the last digits of a refit. The parity test compares each refit against its own exported parameters for all **45,570** model and date combinations and **7,572** displayed risk probabilities.

## What was tested

- Twenty Node test groups and three Python data tests cover invalid requests, thresholds, gaps, leakage, coordinates, local dates, bounds and artwork.
- Today requests only the selected city illustration on first load. It defers the map, learned parameters and archive until needed. The hourly and weekly screens share one cached response for the active group of eight cities. The first visit requests eight locations per provider, down from 48. The app waits briefly before fetching a different group during rapid map changes.
- Chromium checks seven viewport sizes from 320 × 720 to 1440 × 1000. Automated accessibility checks include all six screens and phone dialogs. They cannot replace physical-device and assistive-technology tests.
- One warmed Node benchmark on an AMD EPYC 9V74 measured **40.81 μs** p95 for Two-day trend including the independent risk calculation. This excludes network time, cold starts and rendering. Timings vary by machine and load.
- In a [comparison benchmark](docs/comparison.json) the median time to compute all six results fell from 56.23 μs for six single calls to 22.30 μs for one shared calculation. The script checks identical outputs for 7,595 inputs and times four alternating rounds. This measures computation, excluding the page and network.
- Integration checks cover simulated loss of the full archive, a mismatched archive, photo retry, touch on Delhi and Uttarakhand, slow image loading and all 24 distinct forecast pictures. [Reviewed artwork](tests/landmarks.json) binds names to file hashes. Refresh those hashes only after reviewing a replacement.
- Reproducible workflows live under [.github/workflows](.github/workflows). The hosting build runs functional and browser checks before publication.

## What happens when the forecast misses a spike?

In the first Visakhapatnam example, the AQI went from 102 to 177 on 24 October 2026. The two-day model predicted 158 on 25 October. The actual was 254, outside the range of 113–203. The example was chosen by date and data agreement, independently of forecast quality. The report keeps this miss visible when the observation is revealed.

The app flags changes of at least 50 AQI points when the previous input is available. Across 544 historical cases with such a change, the two-day model averaged 33.26 points of absolute error. The range contained 364 of those observations. This is a descriptive warning, not a new calibrated threshold.

## Data and credits

Daily figures originate from India's Central Pollution Control Board. Thanks to [koushikxy](https://github.com/koushikxy/india-city-air-quality-python) for the historical extraction and [UrbanEmissions](https://github.com/urbanemissionsinfo/AQI_bulletins) for a second extraction. Raw source archives are not bundled. The source repositories retain their own terms and attribution. The 84 original AI-generated WebP illustrations are artistic interpretations. Their sky and visibility are unrelated to the measurements.

Map geometry comes from [udit-001/india-maps-data](https://github.com/udit-001/india-maps-data/tree/6f397eb3b89ed7c66143ea8ba4d16e07efba70bd). Run `node ml/map.mjs` to regenerate the simplified SVG path data. Boundaries are illustrative. [CAMS](https://atmosphere.copernicus.eu/) via [Open-Meteo air quality](https://open-meteo.com/en/docs/air-quality-api) supplies modeled particle concentrations. [Open-Meteo weather](https://open-meteo.com/en/docs) supplies temperature, wind speed and relative humidity. We filter and display a subset of the feeds in IST under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The public API tier has non-commercial usage limits.

See [contributing guidelines](CONTRIBUTING.md) for data, evaluation and accessibility expectations.
