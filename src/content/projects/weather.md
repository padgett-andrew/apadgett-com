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

I built [weather.apadgett.com](https://weather.apadgett.com) as a personal briefing centered on Minneapolis (NWS MPX) with US city search, surfacing the guidance meteorologists actually read in a scannable layout.

## Key Decisions

### Unpacking precipitation probability
Instead of a bare rain percentage, the Today view separates ensemble member agreement (how many of 122 GEFS, ECMWF, and ICON members show measurable precipitation) from conditional wet-case intensity (`P50` and `P90` if it hits), convective signal (`CAPE`), dew point comfort, and 6-hour pressure trends.

### Multi-model ensemble lab
The Models view pairs a 72-hour ensemble spread fan chart (`P10`, `P50`, and `P90` for liquid and snow) with side-by-side guidance from NOAA NBM, HRRR, GFS, ECMWF IFS, and ICON. Winter forecasts add implied snow-to-liquid ratios, 850 hPa thermal profiles, and refreeze risk checks.

### Radar, metro stations, and NWS discussions
An animated 50-minute NEXRAD reflectivity loop overlays SPC Day 1 convective outlooks and active NWS alerts. A Twin Cities METAR strip compares `KMSP` against metro reliever airports (`KMIC`, `KSTP`, `KFCM`) for temperature spread and peak gusts, while raw NWS Area Forecast Discussions parse into clean tabs for Key Messages, Short Term, Long Term, and Aviation.

## Architecture & Reliability

### Dual runtime and six-layer meteorological DAG
The app pairs a SolidJS 2.0 interface with a Hono API across two runtimes, deploying primarily to Cloudflare Workers with stale-while-revalidate edge caching while maintaining a Node 24 Docker fallback. Module boundaries follow a strict 6-layer acyclic DAG enforced by `dependency-cruiser`, keeping meteorological domain math completely pure (zero network calls or environment reads) and cleanly separated from upstream adapters and UI components.

### Partial-failure resilience and grounded AI briefings
Public weather APIs stall and rate-limit unpredictably, so upstream feeds aggregate through `Promise.allSettled` with explicit per-adapter timeouts and Zod response validation. If a single model feed or station source drops out, the rest of the forecast renders normally without coercing missing values to zero.

On top of the deterministic dashboard, an optional on-demand AI forecast briefing and Q&A drawer assembles its live weather snapshot strictly server-side from cached provider data. Briefings cache for 15 minutes at the edge, Q&A requests are rate-limited per IP, and the entire deterministic dashboard continues working cleanly if AI keys are unconfigured.

### Design compliance and automated delivery
The cerulean interface runs `@apadgett/design`'s automated Vitest compliance suite with zero exemptions alongside `@apadgett/standards` file-size and dead-code checks, shipping through reusable `@v2` GitHub Actions with pull-request previews, container build checks, and post-deploy `/api/health` verification.
