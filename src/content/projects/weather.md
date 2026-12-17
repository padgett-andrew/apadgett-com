---
title: "Minneapolis Weather & Forecast Lab"
subtitle: "A meteorological briefing app that unpacks forecast confidence, ensemble spread, and multi-model agreement"
summary: "Built to look past vague '30% chance of rain' icons by breaking forecasts into 122-member ensemble agreement, conditional precipitation intensity, 5-model guidance overlays, NEXRAD radar, and NWS forecaster discussions."
category: "Meteorology Utility"
timeframe: "2026"
accent: "cerulean"
featured: false
order: 5
liveUrl: "https://weather.apadgett.com"
liveLabel: "Open live app"
---

## Why I Built It

Consumer weather apps compress complex atmospheric uncertainty into a single icon and a percentage. A "30% chance of rain" can mean either scattered light sprinkles across the whole afternoon or a 3-in-10 shot at a severe storm—and in Minnesota winters, a 1°C shift aloft separates freezing rain from fluffy powder.

I built **weather.apadgett.com** as a personal meteorological briefing focused on **Minneapolis (NWS MPX / KMPX)** with dynamic US city search, surfacing the underlying guidance meteorologists actually read in a calm, scannable interface.

## Product Decisions

### 1. "Why This Forecast?" PoP Deconstruction
Rather than showing a bare precipitation probability, the Today view separates **ensemble member agreement** (how many of 122 GEFS, ECMWF, and ICON members produce measurable precipitation) from **conditional wet-member intensity** (`P50` / `P90` if it actually hits), convective vs. stratiform signal (`CAPE`), dew point comfort, and 6-hour sea-level pressure trends.

### 2. Multi-Model & Ensemble Comparison Lab
The Models view renders a **72-hour ensemble spread fan chart** (`P10` / `P50` / `P90` for both liquid QPF and snowfall) above a side-by-side table and hourly overlay chart comparing **NOAA NBM, NOAA HRRR, GFS, ECMWF IFS, and ICON**. Winter views add implied snow-to-liquid ratios (SLR), 850 hPa vs. surface thermal profiles, and refreeze/black-ice risk checks.

### 3. Radar, Metro METARs & Forecaster Discussions
- **Live Radar & Convective Map:** Interactive radar animating 50-minute NEXRAD base reflectivity loops with SPC Day 1 convective outlook polygons and active NWS alert zones.
- **Twin Cities METAR Strip:** Live observations across `KMSP` and metro reliever airports (`KMIC`, `KSTP`, `KFCM`) highlighting metro temperature spread and peak gusts.
- **NWS Area Forecast Discussion Reader:** Parses raw NWS forecaster discussions into structured `.KEY MESSAGES`, `.SHORT TERM`, `.LONG TERM`, and `.AVIATION` tabs.
