---
title: "Macros"
subtitle: "Habit-focused nutrition, workout, and body-trend tracking"
summary: "Tracks a daily protein floor, a flexible ±10% calorie band, smoothed body-weight trends, Strava workouts, and photo-scanned nutrition labels without obsessive calorie counting."
accent: "terracotta"
featured: false
order: 4
liveUrl: "https://macros.apadgett.com"
liveLabel: "Live demo"
---

## Why I Built It

Most nutrition trackers turn daily eating into a pass-fail spreadsheet, where missing a rigid calorie line by 20 kcal turns the bar red. I wanted a calmer tool built around steady habits rather than noisy day-to-day scale swings.

## Key Decisions

### Protein floor and flexible calorie band
Daily logging centers on clearing a protein floor and landing inside a ±10% calorie band. Quick satiety tags and reusable personal recipes keep everyday logging to a few seconds.

### Photo label scanning and AI coaching
On personal accounts, snapping a package label extracts serving sizes and macros straight into the kitchen library, and an on-demand AI coach reads recent nutrition and training patterns to suggest and save recipes in one tap. The hosted live demo lets you try daily logging, protein and calorie bands, custom recipes, hydration, and trend charts directly without setting up an account.

### Smoothed body and training trends
Daily scale noise smooths into a 21-day trend beside resting heart rate and Strava workouts, making real multi-week progress obvious without reacting to normal water-weight swings.

## Architecture

Macros pairs a Go and PostgreSQL API with a SolidJS frontend hosted on Cloudflare Workers, backed by typed API contracts and session-authenticated routes. Backend updates publish as immutable container builds to GitHub Container Registry, paired with health-checked, rollback-ready deployment scripts.
