---
title: "Kantorei"
subtitle: "Public concert site and singer portal for a 501(c)(3) chamber choir"
summary: "A public concert website and tablet-friendly singer portal powered by the choir's existing Google Sheet and Shared Drive at $0 recurring hosting cost."
category: "Nonprofit"
timeframe: "2025 – Present"
accent: "accent"
featured: true
order: 2
liveUrl: "https://kantorei.apadgett.com"
liveLabel: "Live preview"
privacyNote: "Portal screenshot uses sample choir data."
---

## Why I Built It

Volunteer-run arts organizations rarely have DevOps staff or budget for per-seat portal software. Kantorei needed a modern public site for concertgoers alongside an authenticated portal where singers can open rehearsal tracks, PDF scores, seating charts, and call sheets on a phone or iPad.

The main constraint was longevity: if the artistic director or music librarian updates a Google Sheet or drops a PDF into Drive, the entire site and portal should update on their own.

## Key Decisions

### Google Workspace as a zero-ops CMS
Instead of a separate database, an 8-tab Choir Google Sheet and a Google Shared Drive power the entire site. Board members and librarians edit concert listings, rosters, call sheets, and repertoire in tools they already use, with no code deploys.

### Passwordless login for every singer
Singers use a mix of Gmail, iCloud, Outlook, and university email addresses. The portal supports both 1-click Google sign-in and a 6-digit email verification code, each checked live against the active choir roster.

### Zero-cost edge hosting with stale-cache fallback
Rehearsal audio tracks and PDF scores stream at `$0` recurring hosting and bandwidth cost. Cached responses fall back gracefully if Google's APIs hiccup, keeping music and schedules available during rehearsals.

### Practical rehearsal workflows
Singers browse scores and part-specific rehearsal audio in concert order with director markings attached. The schedule tab pairs the next call sheet with mobile riser roll call, self-service absence notices routed straight to section leaders, and a subscribable calendar feed.
