---
title: "Weather"
subtitle: "Atmospheric daily briefings, 122-member ensemble spread, and live sandwiched radar"
summary: "Looks past vague '30% chance of rain' icons with a sky-reactive briefing, 122-member model agreement, 96-hour spread charts, live radar with legible labels above storms, and global city search."
accent: "cerulean"
featured: true
order: 3
proofSignal: "Zero-login live app"
liveUrl: "https://weather.apadgett.com/"
liveLabel: "Try live"
repoUrl: "https://github.com/padgett-andrew/weather"
---

## Why I Built It

Consumer weather apps compress atmospheric uncertainty into one icon and a percentage. A "30% chance of rain" can mean scattered light sprinkles all afternoon or a 3-in-10 shot at a severe storm, and in Minnesota winters a 1°C shift aloft separates freezing rain from dry powder.

I built [weather.apadgett.com](https://weather.apadgett.com/) to pair a calm, atmospheric daily view with the multi-model guidance meteorologists actually read. It defaults to Minneapolis with global city search, instant °F / °C switching, and a one-click Active US Weather picker so visitors can jump straight into live storm systems even on a calm afternoon.

## Key Decisions

### Adaptive briefings for both storm and calm days
A weather screen shouldn't waste half the hero on an empty 0% box when skies are clear. The sky-and-solar-phase hero shifts subtly across sunlit day, golden hour, clear night, overcast mist, and active storms. On wet or wintry days it separates ensemble agreement (how many of 122 GEFS, ECMWF, and ICON members show measurable precipitation) from conditional wet-case intensity (median and 90th-percentile amounts if it hits). On dry days it pivots cleanly to a 12-hour forecast strip, live air quality, seasonal temperature departure, and a clickable live radar preview.

### Smooth 96-hour ensemble spread and batched multi-model guidance
The Models view pairs 96-hour cumulative rain and snow spread charts (10th, 50th, and 90th percentiles) with side-by-side guidance from NOAA NBM, HRRR, GFS, ECMWF, and ICON. Winter forecasts surface implied snow-to-liquid ratios, aloft thermal profiles, and refreeze alerts, while summer views hide winter-only snow controls automatically.

### Sandwiched radar and parsed forecaster discussions
An expanded NEXRAD reflectivity loop sandwiches live storm bands and active weather alert polygons between base geography below and crisp highway and city labels on top, so locations stay legible through heavy precipitation. Raw National Weather Service forecaster discussions parse into clean tabs for Key Messages, Short Term, Long Term, and Aviation.

## Architecture & Reliability

Built with SolidJS and Hono, the app runs natively on Cloudflare Workers. Batching compatible model queries, gating winter-only grids when no wintry hazard exists, and normalizing observation and location cache keys cut cold-load upstream fan-out by roughly 60 percent.

Public weather APIs stall and rate-limit unpredictably, so every upstream feed runs with strict timeouts and response validation. If one model or station drops out, the rest of the forecast renders normally, and missing values stay blank rather than collapsing to zero. Same-origin tile guards and edge rate limiters protect upstream quotas, while an optional edge-cached AI briefing and Q&A drawer answers questions strictly from server-assembled forecast context.
