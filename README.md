<p align="center"><img src="public/mark.svg" width="60" alt=""></p>
<h1 align="center">HawaCast</h1>
<p align="center">One city reading. A next-day estimate. A way to check it against what happened.</p>
<p align="center"><a href="https://hawacast-kv.vercel.app/"><b>Open the live demo</b></a> · <a href="docs/MODEL_CARD.md">Model card</a> · <a href="docs/OPERATIONS.md">API and operations</a> · <a href="docs/RESEARCH.md">Research</a></p>

![HawaCast showing the historical Visakhapatnam forecast alongside the input controls, trend and explanation](docs/desktop.jpg)

## Try it in a minute

1. Open [HawaCast](https://hawacast-kv.vercel.app/). The first view is a replay from Visakhapatnam. The 21 November 2026 bulletin reported 93 AQI. The model estimates **98** for the next day, with a range of **64–132**.
2. Select **Show actual**. The published value was **89**, a nine-point error.
3. Change the bulletin date to 20 November. The reading was 38 and the next day jumped to 93. Check how each model handled that change.
4. Choose **Compare models** and switch between all cities and the current city. Open the error chart and select a month to inspect missed high-pollution days.
5. For a new estimate, choose **Enter my AQI**, enter a daily 4 pm city reading from [CPCB](https://airquality.cpcb.gov.in/ccr/repository/aqi), check the date and select **Get forecast**. Save the result as a CSV if needed.

<details><summary>See the mobile layout</summary>
<img src="docs/mobile.jpg" width="330" alt="Mobile forecast view and bulletin entry form">
</details>

HawaCast is a personal, non-commercial project by **Karthik Vana**. The public site serves 24 Indian cities, including Visakhapatnam, Vijayawada, Amaravati, Tirupati and Rajamahendravaram. The browser performs inference locally. The forecast is a historical model estimate. The app does not automatically fetch a current reading or provide an official pollution warning.

## Did the models beat yesterday's reading?

The test set covers **7,595** next-day forecasts from 1 January through 22 November 2026. An error of 16.57 means the estimate differs from the observation by about 17 AQI points on average. Lower is better.

| Approach | Mean absolute error | RMSE | Band match | Inside estimated range |
|---|---:|---:|---:|---:|
| **Boosted trees** | **16.57** | **25.54** | **76.00%** | 82.74% |
| Neural network | 17.10 | 25.71 | 75.38% | 82.90% |
| Ridge regression | 17.15 | 25.67 | 74.98% | 82.95% |
| Repeat today's reading | 17.13 | 26.90 | 75.81% | 82.71% |

Boosted trees reduced average error by **3.25%** overall. They beat the no-change baseline in 17 of 24 cities. The same model missed **153 of 504** days with observed AQI above 200. Air quality can change faster than historical patterns suggest. Check the official bulletin and local guidance before acting.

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
  D --> H["Reserve 2026 outcomes"]
  G --> I["Python and JavaScript parity tests"]
  H --> I
  I --> J["Browser replay and manual forecast"]
  I --> K["Optional Node forecast endpoint"]
```

The core predictor uses a city, a date and an integer AQI. All models predict a change from the current value. The app shows how the output would change for a different input while holding the city and date fixed. The UI needs no remote model service. The API is a separate entry point for software integrations.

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
npm ci --ignore-scripts
npm run qa
```

The Linux build uses a packaged headless Chromium. On other platforms point CHROME_PATH to a local Chromium executable. The QA suite checks all city selectors, each model, input validation, navigation, chart interactions, range explanations, CSV downloads, responsive layouts, motion settings, axe checks and HTTP responses. To run it against the public demo from a POSIX shell, use the following command.

```bash
QA_BASE=https://hawacast-kv.vercel.app npm run qa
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
python -m ml.evaluate
node tests/parity.mjs
npm test
```

Windows PowerShell users can activate the environment with `.venv\\Scripts\\Activate.ps1`. Training fixes the estimator seeds and limits native thread pools. Platform math libraries can still affect the last digits of a refit. The parity test compares each refit against its own exported parameters for all **30,380** model and date combinations.

## What was tested

- Six Node test groups plus two Python data tests, including invalid dates, calendar gaps, thresholds, out-of-range requests and leakage checks.
- Chromium at seven viewport sizes from 320 × 720 to 1440 × 1000. The automated accessibility checks cover the main page, modal and mobile entry state. They do not replace assistive-technology or real-device tests.
- One warmed Node benchmark on an AMD EPYC 9V45 measured **9.47 μs** p95 for boosted-tree inference over 7,595 inputs. This excludes network time, the page, server cold starts and rendering.
- Reproducible workflows live under [.github/workflows](.github/workflows). The hosting build runs functional and browser checks before publication.

## Data and credits

Daily figures originate from India's Central Pollution Control Board. Thanks to [koushikxy](https://github.com/koushikxy/india-city-air-quality-python) for the historical extraction and [UrbanEmissions](https://github.com/urbanemissionsinfo/AQI_bulletins) for a second extraction. Raw source archives are not bundled. The source repositories retain their own terms and attribution. The coastal illustration was generated for HawaCast. It is illustrative and does not represent real-time conditions.

See [contributing guidelines](CONTRIBUTING.md) for data, evaluation and accessibility expectations.
