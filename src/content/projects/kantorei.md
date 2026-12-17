---
title: "Kantorei — Website & Singer Portal"
subtitle: "Public concert site and authenticated member portal for a 501(c)(3) chamber choir"
summary: "A fast public website and tablet-friendly singer portal powered entirely by the choir's existing Google Sheet and Shared Drive at $0 recurring database or hosting cost."
category: "501(c)(3) Web Platform"
timeframe: "2025 – Present"
accent: "accent"
featured: true
order: 2
liveUrl: "https://kantorei.apadgett.com"
liveLabel: "Visit live preview"
privacyNote: "Portal screenshots are captured from the app's local demo sandbox."
---

## Why I Built It

Volunteer-run arts organizations do not have DevOps teams or budgets for per-seat member portal SaaS. Kantorei needed a modern public site for concertgoers alongside an authenticated portal where singers could pull up rehearsal tracks, PDF scores, seating charts, and call sheets from a phone or iPad.

The core product constraint was operational longevity: if the choir's artistic director or music librarian can update a Google Sheet and drop a PDF into Drive, the entire site and portal should stay current automatically.

## Product Decisions

### 1. Google Workspace as a Zero-Ops CMS
Rather than maintaining a dedicated database, an 8-tab **Choir Google Sheet** and a **Google Shared Drive** act as the CMS and data store. Board members and librarians update concert listings, rosters, call sheets, and repertoire in tools they already know, with zero code deploys required.

### 2. Universal Passwordless Login
Singers use a mix of Gmail, iCloud, Outlook, and university email addresses. To keep sign-in effortless for every member, the portal supports both **1-click Google sign-in** and a **6-digit email verification code**, gated directly against the active choir roster.

### 3. Zero-Cost Hosting with Stale-Cache Fallback
Rehearsal audio tracks and PDF scores stream at `$0` recurring hosting and bandwidth cost. Cached upstream responses fall back cleanly if Google's APIs hiccup, keeping scores and schedules available during rehearsals.

### 4. Practical Singer Workflows
- **Concert Scores & Rehearsal Tracks:** Filterable repertoire browser arranged in concert order with director's markings, PDF previews, and part-specific audio playback.
- **Schedule & Attendance:** Next rehearsal call sheet, 1-tap mobile riser roll call, self-service absence notices routed to section leaders, and a subscribable calendar feed.
