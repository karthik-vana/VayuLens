# Product and research notes

## What is already available?

The [CPCB AQI repository](https://airquality.cpcb.gov.in/ccr/repository/aqi) supplies official observations. [SAMEER](https://aqi.delhi.gov.in/sameer) presents air quality by city. [Vonter's explorer](https://github.com/Vonter/india-cpcb-aqi) documents separate hourly and daily city and station data. Mixing a single station reading, a daily city index and an international AQI scale would break this model's input contract.

The [IITM early warning work for Delhi](https://www.nature.com/articles/s41598-021-83467-8) uses weather, atmospheric chemistry and observations to forecast particulate matter. It solves a different problem from forecasting a city index with one observation. Its reported metrics cannot be used as direct benchmarks here.

## A narrower question

Can a city bulletin reader make a transparent next-day estimate with a single number, without an account or paid data source, then check the exact same method on historical outcomes?

VayuLens brings the source reading, model switch, uncertainty, revealed outcome and a no-change reference together. Its useful result is the size and distribution of the improvement. Seven cities favored the baseline on the held-out period. A visual replay of a missed spike is as important as a close prediction.

## Design decisions

- [Kapoor and Narayanan on leakage](https://arxiv.org/abs/2207.07048) and [scikit-learn's common pitfalls](https://scikit-learn.org/stable/common_pitfalls.html) motivated explicit target-date splits, fold-local climatology and a test that mutates the future label.
- [MAPIE](https://github.com/scikit-learn-contrib/MAPIE) and [Romano et al.](https://arxiv.org/abs/1905.03222) informed interval design. This project uses normalized residuals and a split calibration year. It does not implement quantile regression or claim guaranteed coverage under time dependence.
- [CPCB category definitions published by PIB](https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2307658&lang=2&reg=48) define the six display bands. Direct numerical evaluation uses unrounded input readings from the city bulletins and whole-point forecasts.
- A generative assistant would introduce additional latency and a risk of unsupported advice. All text about a forecast is calculated from model outputs or linked observations.
- Historical mode defaults to Visakhapatnam. City and state artwork changes with the selection. Visuals never act as a surrogate for measured visibility or weather.

## Hourly and daily estimates

[CAMS global forecasts](https://open-meteo.com/en/docs/air-quality-api) and [Open-Meteo](https://github.com/open-meteo/open-meteo) made the map possible without personal coordinates or paid keys. We label hourly estimates separately from CPCB bulletins. Feeding reanalysis or current modeled weather into a historical backtest without archived forecasts as issued would give the model information it could not have used at the time.

## Evidence boundary

The replay uses historical outcomes to score a frozen algorithm. No forecasts were issued prospectively on those historical dates. The site is a public demonstration. It has no independently measured effect on health, planning outcomes or adoption.
