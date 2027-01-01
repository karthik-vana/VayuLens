# Run, verify and release

Use Node 24. The web app and serverless handler have no external runtime packages. Build-time Chromium is packaged for Linux. On a different system, set CHROME_PATH to a compatible local Chromium executable for browser checks. Run npm start to preview the app without installing test packages.

## Forecast API

POST a JSON document of at most 1,024 bytes to /api/forecast. Use exactly city, date, aqi and optionally prior and model. Valid model keys are trend, season, boost, net, ridge and same. The default trend uses an optional integer prior between 0 and 500 for the previous day. With no prior it falls back to boost. The response field usedModel identifies the actual predictor. Supported names are in public/model.json. Choose the Indian daily 4 pm city AQI. The date must be a real ISO calendar date from 2025-12-31 through the last 4 pm in India. AQI must be an integer in [0,500].

```bash
curl --fail-with-body https://vayulens-kv.vercel.app/api/forecast \
  -H 'Content-Type: application/json' \
  -d '{"city":"Visakhapatnam","date":"2026-11-21","aqi":93,"model":"boost"}'
```

The example should return estimate 98, low 64, high 132 and target 2026-11-22. A limited flag means the input has little training support. A false flag does not imply reliable future conditions. Check the model card for the last measured date.

Version 3 also returns poorAirRisk. This is a probability from 0 to 1 for the event that the following day’s Indian city AQI exceeds 200. It is null for limited-support inputs. Switching the point predictor does not change this independent classifier.

The handler returns 400 for malformed JSON, 405 for the wrong method, 413 for oversized requests, 415 for the wrong media type, 422 for rejected fields and 503 if inference fails. Hosting infrastructure may reject a request before the handler. No credentials are needed. Use the browser for private local calculations. Never send personal information to the public endpoint.

## Current estimates API

`GET /api/air` supports the complete list or an optional fixed group. The app uses `GET /api/air?group=0` through `group=5`. Each group contains eight cities in the order of public/places.mjs. No arbitrary coordinates or location names are accepted. Each response contains an issuance time and locations keyed by reference city. Times are Unix seconds. A location may have air, weather or both. Air reports fine (PM2.5) and coarse (PM10 including fine particles) in µg/m³, timestamp at, and optionally start and an hourly list of 24 paired levels. Weather reports timestamp at, temp in °C, wind in km/h and humidity in percent. Null means missing. Daily data uses days dictionaries under air and weather. Keys are Indian midnight as Unix seconds. Each air pair is a mean of all 24 valid hourly estimates per pollutant. Weather fields are low, high, rain (maximum hourly precipitation probability in percent), and code (WMO weather code). Forecast requests cover seven dates including today. Incomplete or unavailable measures are omitted or null. A full outage without recent cache returns 503.

For the active group, the server requests eight fixed points from each provider in parallel with eight-second deadlines. It validates coordinates, units and times, coalesces concurrent requests and caches each group separately for 15 minutes. The original URL without parameters requests all 48 points with one air batch and six weather batches. A partial response may have only one feed. The hosted QA logs coverage separately for the default location and the full list. The browser drops readings after two hours and omits past hourly slots. A cache refresh cannot force a new CAMS run. A failed weather batch leaves a gap in its original positions. Subsequent cities retain their coordinates. The browser can keep a still-fresh reading for the same city and source until its original timestamp expires. Air grid cells span roughly 45 km over India. No official live AQI or sensor accuracy claim is made.

Review [Open-Meteo’s usage limits](https://open-meteo.com/en/pricing) before increasing traffic. Each included location can count towards quota. Retain data attribution. The free API is for non-commercial use. Throttling and provider interruptions can affect map coverage independently of the local forecast.

## Example and report checks

On the prediction screen, each supported city has seven historical examples bundled with the code. A failed or mismatched archive leaves those examples usable. **Retry all dates** fetches the full archive again. The browser checks its SHA-256 digest against the release before adding dates. Use HTTPS or localhost for this check. Run `python -m ml.examples` after exporting the replay data. It verifies the pinned source files and compares every replay record to the archive before writing `public/examples.mjs`.

Reports are generated locally using selectable text and a JPEG rendering of the city's WebP. A failed illustration blocks only the PDF and exposes a retry. The app never substitutes a different city image. The PDF and CSV omit the actual value until the observation is revealed. Verify that editing the input clears the previous export and that only the latest city's download is available after switching quickly.

The QA suite writes reports and screenshots under `.cache/screens/` outside the web root. Inspect the PDFs with a reader, `pdfinfo`, `pdftotext` and `pdfimages -list`. No personal reports are uploaded.

## Release procedure

1. Keep the runtime assets, tests and vercel.json together. Run npm ci --ignore-scripts, then npm run build. This checks inference, API handling, model selection, validation, navigation, responsive layouts, export, motion and automated accessibility.
2. For model changes, use the full retraining and parity commands in the README. Do not commit downloaded source archives or credentials.
3. Deploy the repository root to a personal Vercel project with the Other preset. The configuration serves public/ and the two Node routes under api/. The Vercel build runs the browser suite before promotion. Connect Git for automatic preview builds and main-branch deployments when the repository is available. Keep an existing unrelated project disconnected.
4. Run the hosted checks with QA_BASE set to the HTTPS origin of a VayuLens deployment you control, with no trailing slash. The browser suite uses public fixtures and sends valid and invalid sample requests. Inspect .cache/screens/qa.json and the screenshots, then inspect the forecast page on a phone.
5. On failure, keep the last healthy deployment or use the project's Deployments view to roll back. Do not mix weights and metrics across versions. A redeploy should use the matching code and data commit.

## Cost and security

The personal demo uses Vercel Hobby and no external prediction services, persistent database, third-party scripts or paid API keys. The [Hobby plan](https://vercel.com/docs/plans/hobby) has quotas and is for personal, non-commercial projects. There is no uptime guarantee. Review provider usage before large public campaigns.

The public page uses same-origin scripts and data, restricted content types, framing protection, and no geolocation. The model files contain numeric parameters rather than executable pickles. Static data and model weights are publicly inspectable. The host controls network-level request limits. No dedicated per-client rate limiter, external alerting service, authentication layer or production load test is included. Treat the public API as a demo with limited capacity.
