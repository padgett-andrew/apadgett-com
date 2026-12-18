---
title: "Minneapolis Weather"
subtitle: "Forecast confidence, ensemble spread, and five-model guidance for Minneapolis and any US city"
summary: "Looks past vague '30% chance of rain' icons by breaking forecasts into 122-member ensemble agreement, wet-case intensity, five-model overlays, live NEXRAD radar, and NWS forecaster discussions."
timeframe: "2026"
accent: "cerulean"
featured: false
order: 5
liveUrl: "https://weather.apadgett.com"
liveLabel: "Live app"
repoUrl: "https://github.com/padgett-andrew/weather"
---

## Why I Built It

Consumer weather apps compress atmospheric uncertainty into one icon and a percentage. A "30% chance of rain" can mean scattered light sprinkles all afternoon or a 3-in-10 shot at a severe storm, and in Minnesota winters a 1°C shift aloft separates freezing rain from dry powder.

I built [weather.apadgett.com](https://weather.apadgett.com) as a personal briefing centered on Minneapolis with US city search, surfacing the guidance meteorologists actually read in a scannable layout.

## Key Decisions

### Unpacking precipitation probability
Instead of a bare rain percentage, the Today view separates ensemble member agreement (how many of 122 GEFS, ECMWF, and ICON members show measurable precipitation) from conditional wet-case intensity (median P50 and 90th-percentile P90 amounts if it hits), storm instability (CAPE), dew point comfort, and 6-hour pressure trends.

### Multi-model ensemble lab
The Models view pairs a 72-hour ensemble spread fan chart (10th, 50th, and 90th percentiles for liquid and snow) with side-by-side guidance from NOAA NBM, HRRR, GFS, ECMWF, and ICON. Winter forecasts add implied snow-to-liquid ratios, 850 hPa thermal profiles, and refreeze risk checks.

### Radar, metro stations, and NWS discussions
An animated NEXRAD reflectivity loop overlays Storm Prediction Center severe-weather outlooks and active NWS alerts. A Twin Cities station strip compares KMSP against metro reliever airports (KMIC, KSTP, KFCM) for temperature spread and peak gusts, while raw NWS Area Forecast Discussions parse into clean tabs for Key Messages, Short Term, Long Term, and Aviation.

## Architecture & Reliability

Built with SolidJS and Hono, the app runs on Cloudflare Workers with a Docker fallback for self-hosting. Meteorological calculations stay cleanly separated from upstream weather feeds and UI code.

Public weather APIs stall and rate-limit unpredictably, so each upstream feed fetches independently with strict timeouts and response validation. If one model or station drops out, the rest of the forecast renders normally, and missing values stay blank rather than silently collapsing to zero.

An optional on-demand AI briefing and Q&A drawer builds its weather snapshot strictly server-side from cached forecast data, while the full dashboard stays deterministic and works cleanly with AI turned off.
