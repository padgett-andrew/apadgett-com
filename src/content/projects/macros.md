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

Most nutrition trackers turn daily eating into a pass-fail spreadsheet, where missing a rigid calorie line by 20 kcal turns the bar red. I wanted a calmer tool built around steady habits rather than noisy day-to-day scale swings.

## Key Decisions

### Protein floor and flexible calorie band
Daily logging centers on clearing a protein floor and landing inside a ±10% calorie band. Quick satiety tags and reusable personal recipes keep everyday logging to a few seconds.

### Photo label scanning and AI coaching
Snapping a package label extracts serving sizes and macros straight into the kitchen library. An on-demand AI coach reads recent nutrition and training patterns to answer questions and save recipe suggestions in one tap.

### Smoothed body and training trends
Daily scale noise smooths into a 21-day trend beside resting heart rate and Strava workouts, making real multi-week progress obvious without reacting to normal water-weight swings.

## Architecture

Macros pairs a Go and PostgreSQL API with a SolidJS frontend hosted on Cloudflare Workers, backed by typed API contracts and session-authenticated routes. Backend updates ship as versioned Docker containers that verify health automatically and roll back to the previous release if a deploy fails.
