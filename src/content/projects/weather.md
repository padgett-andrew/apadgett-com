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
