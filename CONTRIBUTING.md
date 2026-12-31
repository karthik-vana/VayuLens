# Contributing to HawaCast

Start with a reproducible problem. For a forecast, include the city, bulletin date, Indian AQI, model and expected behavior. Share only public readings. For a layout issue, include viewport size, browser and a screenshot with private information removed.

1. Branch from main. Keep changes small and explain the user impact.
2. Run the local tests in the README. For UI changes, check keyboard focus, reduced motion, narrow screens, long city names and both input modes.
3. For model changes, show performance against persistence by city and for observed AQI above 200. Preserve full date blocks and fit preprocessing inside training folds.
4. Keep feature generation and interval calculations in sync between Python and JavaScript. Check parity before opening a pull request.
5. Include source links, rights and coverage for new data. Avoid redistributing underlying archives without permission.

The 2026 benchmark has been inspected. A new model chosen after looking at these results requires a later untouched evaluation window for any new prospective performance claim.

## Security

Keep credentials out of commits, screenshots and issue reports. For a sensitive bug, use a private GitHub vulnerability report when enabled or contact the maintainer privately. Avoid publishing personal details or testing other users' deployments. Pull requests require no deployment secrets.
