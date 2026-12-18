---
title: "Macros"
subtitle: "Habit-focused nutrition, workout, and body-trend tracking"
summary: "Tracks a daily protein floor, a flexible ±10% calorie band, smoothed body-weight trends, Strava workouts, and photo-scanned nutrition labels without obsessive calorie counting."
timeframe: "2025 – Present"
accent: "terracotta"
featured: false
order: 4
liveUrl: "https://macros.apadgett.com"
liveLabel: "Live demo"
---

## Why I Built It

Most nutrition trackers turn daily eating into a pass-fail spreadsheet: miss a rigid calorie line by 20 kcal and the bar turns red. I wanted a calmer tool built around steady habits rather than noisy day-to-day scale swings.

## Key Decisions

### Protein floor and flexible calorie band
Daily logging targets two forgiving guardrails: clearing a protein floor and landing inside a ±10% calorie band. Quick satiety tags and reusable personal recipes keep everyday logging to a few seconds.

### Photo label scanning and AI coaching
Snapping a package label extracts serving sizes and macros straight into the kitchen library. An on-demand AI coach reads recent nutrition and training patterns to answer questions and save recipe suggestions in one tap.

### Smoothed body and training trends
Daily scale noise smooths into a 21-day trend beside resting heart rate and Strava workouts, making real multi-week progress obvious without reacting to normal water-weight swings.

### One-click interactive demo
Visitors can explore three weeks of realistic meals, recipes, biometrics, and workouts without creating an account.

## Architecture

The backend is a Go and PostgreSQL API paired with a SolidJS frontend on Cloudflare Workers. The API generates an OpenAPI spec and TypeScript client types automatically, keeping backend handlers and frontend types in sync. Protected routes always derive identity from the authenticated session rather than URL parameters, verified by automated security checks across every endpoint.

Backend releases ship as versioned Docker containers through a private deployment pipeline with no exposed inbound ports, checking health automatically and rolling back to the previous release if a deploy fails.
