<p align="center"><img src="public/mark.svg" width="60" alt=""></p>
<h1 align="center">HawaCast</h1>
<p align="center">Explore India’s air, compare hours and test a next-day forecast against real city bulletins.</p>
<p align="center"><a href="https://hawacast-kv.vercel.app/"><b>Open the live demo</b></a> · <a href="https://hawacast-kv.vercel.app/#india">India map</a> · <a href="docs/MODEL_CARD.md">Model card</a> · <a href="docs/OPERATIONS.md">API and operations</a> · <a href="docs/RESEARCH.md">Research</a></p>

![HawaCast showing the historical Visakhapatnam forecast with the new landmark illustration](docs/desktop.jpg)

## Explore India

Choose one of **28 states or 8 union territories** on the [India map](https://hawacast-kv.vercel.app/#india). Explore modeled weather, PM2.5 and PM10 at 48 fixed reference locations. Move through the hourly outlook and compare times. Every region and all 48 reference cities have their own illustrations. Choose **View city** or **View region** to switch between them. Menus give access to small regions and overlapping city markers.

![The interactive map and reference-city controls](docs/atlas.jpg)

The map reports particle mass in µg/m³. The daily model below uses the Indian Air Quality Index. These are separate measurements and workflows. We never substitute modeled particle levels for an official AQI. Nearby locations can share a grid cell and conditions on a particular road may differ.

## Try it in a minute

1. Open [HawaCast](https://hawacast-kv.vercel.app/). The first view is a replay from Visakhapatnam. The 21 November 2026 bulletin reported 93 AQI. With a previous reading of 38, Two-day trend estimates **102** for the next day, with a range of **68–136**.
2. Select **Show actual**. The published value was **89**, a 13-point error.
3. Change the bulletin date to 20 November. The reading was 38 and the next day jumped to 93. Check how each model handled that change.
4. Choose **Models** and switch between all cities and the current city. Open the error chart and select a month to inspect missed high-pollution days.
5. For a new estimate, choose **Enter my AQI**, enter a daily 4 pm city reading from [CPCB](https://airquality.cpcb.gov.in/ccr/repository/aqi), check the date, optionally add the previous day’s value and select **Get forecast**. Save the result as a CSV if needed.

<details><summary>See the mobile layout</summary>
<img src="docs/mobile.jpg" width="330" alt="Mobile forecast view and bulletin entry form">
</details>

HawaCast is a personal, non-commercial project by **Karthik Vana**. The public site serves 24 Indian cities, including Visakhapatnam, Vijayawada, Amaravati, Tirupati and Rajamahendravaram. The browser performs inference locally. The forecast is a historical model estimate. The daily model needs a user-supplied current bulletin for a new estimate. The map updates independently. Neither is an official warning.

## Did the models beat yesterday's reading?

The test set covers **7,595** next-day forecasts from 1 January through 22 November 2026. An error of 16.47 means the estimate differs from the observation by about 17 AQI points on average. Lower is better.

| Approach | Mean absolute error | RMSE | Band match | Inside estimated range |
|---|---:|---:|---:|---:|
| **Two-day trend with fallback** | **16.47** | **25.34** | 75.94% | 82.70% |
| Boosted trees | 16.57 | 25.54 | 76.00% | 82.74% |
| Neural network | 17.10 | 25.71 | 75.38% | 82.90% |
| Ridge regression | 17.15 | 25.67 | 74.98% | 82.95% |
| Repeat today's reading | 17.13 | 26.90 | 75.81% | 82.71% |

Two-day trend reduced average error by **3.84%** against repeating the last reading. It beat that baseline in 17 of 24 cities. It reduced error by **0.61%** against the original Boosted trees model, but missed **156 of 504** days above 200 versus 153 for the original. The new approach revisits a known evaluation period. These are retrospective results and a future test is needed. Air quality can change faster than historical patterns suggest. Check the official bulletin and local guidance before acting.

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
  L["CAMS via Open-Meteo"] --> M["Validate units, time and location"]
  N["Open-Meteo weather"] --> M
  M --> O["Shared cache for 48 points"]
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
python -m ml.trend
python -m ml.evaluate
node tests/parity.mjs
npm test
```

Windows PowerShell users can activate the environment with `.venv\\Scripts\\Activate.ps1`. Training fixes the estimator seeds and limits native thread pools. Platform math libraries can still affect the last digits of a refit. The parity test compares each refit against its own exported parameters for all **37,975** model and date combinations.

## What was tested

- Ten Node test groups plus three Python data tests, including invalid dates, calendar gaps, thresholds, out-of-range requests and leakage checks.
- The default Visakhapatnam view requested two artwork files totaling 91,560 bytes, down from a single 224,268-byte background. This is a 59.2% reduction in initial artwork bytes. Other illustrations load on selection. This excludes code, models and API traffic.
- Chromium at seven viewport sizes from 320 × 720 to 1440 × 1000. The automated accessibility checks cover the main page, modal and mobile entry state. They do not replace assistive-technology or real-device tests.
- One warmed Node benchmark on an AMD EPYC 9V45 measured **10.70 μs** p95 for two-day inference and **8.27 μs** for one-reading boosted trees over 7,595 inputs. This excludes network time, the page, server cold starts and rendering.
- Reproducible workflows live under [.github/workflows](.github/workflows). The hosting build runs functional and browser checks before publication.

## Data and credits

Daily figures originate from India's Central Pollution Control Board. Thanks to [koushikxy](https://github.com/koushikxy/india-city-air-quality-python) for the historical extraction and [UrbanEmissions](https://github.com/urbanemissionsinfo/AQI_bulletins) for a second extraction. Raw source archives are not bundled. The source repositories retain their own terms and attribution. The 84 original AI-generated WebP illustrations are artistic interpretations. Their sky and visibility are unrelated to the measurements.

Map geometry comes from [udit-001/india-maps-data](https://github.com/udit-001/india-maps-data/tree/6f397eb3b89ed7c66143ea8ba4d16e07efba70bd). Run `node ml/map.mjs` to regenerate the simplified SVG path data. Boundaries are illustrative. [CAMS](https://atmosphere.copernicus.eu/) via [Open-Meteo air quality](https://open-meteo.com/en/docs/air-quality-api) supplies modeled particle concentrations. [Open-Meteo weather](https://open-meteo.com/en/docs) supplies temperature, wind speed and relative humidity. We filter and display a subset of the feeds in IST under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The public API tier has non-commercial usage limits.

See [contributing guidelines](CONTRIBUTING.md) for data, evaluation and accessibility expectations.
