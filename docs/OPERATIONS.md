# Run, verify and release

Use Node 24. The web app and serverless handler have no external runtime packages. Build-time Chromium is packaged for Linux. On a different system, set CHROME_PATH to a compatible local Chromium executable for browser checks. Run npm start to preview the app without installing test packages.

## Forecast API

POST a JSON document of at most 1,024 bytes to /api/forecast. Use exactly city, date, aqi and optionally model. Valid model keys are boost, net, ridge and same. The default is boost. Supported names are in public/model.json. Choose the Indian daily 4 pm city AQI. The date must be a real ISO calendar date from 2025-12-31 through the last 4 pm in India. AQI must be an integer in [0,500].

```bash
curl --fail-with-body https://hawacast-kv.vercel.app/api/forecast \
  -H 'Content-Type: application/json' \
  -d '{"city":"Visakhapatnam","date":"2026-11-21","aqi":93,"model":"boost"}'
```

The example should return estimate 98, low 64, high 132 and target 2026-11-22. A limited flag means the input has little training support. A false flag does not imply reliable future conditions. Check the model card for the last measured date.

The handler returns 400 for malformed JSON, 405 for the wrong method, 413 for oversized requests, 415 for the wrong media type, 422 for rejected fields and 503 if inference fails. Hosting infrastructure may reject a request before the handler. No credentials are needed. Use the browser for private local calculations. Never send personal information to the public endpoint.

## Release procedure

1. Keep the runtime assets, tests and vercel.json together. Run npm ci --ignore-scripts, then npm run build. This checks inference, API handling, model selection, validation, navigation, responsive layouts, export, motion and automated accessibility.
2. For model changes, use the full retraining and parity commands in the README. Do not commit downloaded source archives or credentials.
3. Deploy the repository root to a personal Vercel project with the Other preset. The configuration serves public/ and the single Node route under api/. The Vercel build runs the browser suite before promotion. Connect Git for automatic preview builds and main-branch deployments when the repository is available. Keep an existing unrelated project disconnected.
4. Run the hosted checks with QA_BASE set to the HTTPS origin of a HawaCast deployment you control, with no trailing slash. The browser suite uses public fixtures and sends valid and invalid sample requests. Inspect public/screens/qa.json and the screenshots, then inspect the forecast page on a phone.
5. On failure, keep the last healthy deployment or use the project's Deployments view to roll back. Do not mix weights and metrics across versions. A redeploy should use the matching code and data commit.

## Cost and security

The personal demo uses Vercel Hobby and no external prediction services, persistent database, third-party scripts or paid API keys. The [Hobby plan](https://vercel.com/docs/plans/hobby) has quotas and is for personal, non-commercial projects. There is no uptime guarantee. Review provider usage before large public campaigns.

The public page uses same-origin scripts and data, restricted content types, framing protection, and no geolocation. The model files contain numeric parameters rather than executable pickles. Static data and model weights are publicly inspectable. The host controls network-level request limits. No dedicated per-client rate limiter, external alerting service, authentication layer or production load test is included. Treat the public API as a demo with limited capacity.
