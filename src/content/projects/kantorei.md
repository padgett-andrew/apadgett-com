---
title: "Kantorei — Website & Singer Portal"
subtitle: "Public concert site and authenticated member portal for a 501(c)(3) chamber choir"
summary: "A fast public website and tablet-friendly singer portal built on Astro 5 and Cloudflare Workers, powered entirely by the choir's existing Google Sheet and Shared Drive at $0 recurring database or hosting cost."
category: "501(c)(3) Web Platform"
role: "Product & Engineering"
timeframe: "2025 – Present"
accent: "accent"
featured: true
order: 2
stack:
  - "Astro 5"
  - "React 19"
  - "Tailwind CSS"
  - "Cloudflare Workers"
  - "Google Sheets & Drive APIs"
  - "Web Crypto (RS256)"
highlights:
  - "Uses Google Sheets and Shared Drive as a zero-maintenance CMS so volunteer directors never touch a database."
  - "Passwordless singer login via Google OAuth PKCE or stateless 6-digit email OTP with zero session tables."
  - "Edge-cached with serve-stale-on-error fallbacks and $0 egress for streaming rehearsal MP3s and score PDFs."
  - "Includes a ForScore-friendly music library, mobile riser roll call, absence reporting, and a subscribable .ics calendar."
liveUrl: "https://kantorei.apadgett.com"
liveLabel: "Visit live preview"
privacyNote: "Portal screenshots are captured from the app's local demo sandbox."
---

## Why I Built It

Volunteer-run arts organizations do not have DevOps teams or budgets for per-seat member portal SaaS. Kantorei needed a modern public site for concertgoers alongside an authenticated portal where singers could pull up rehearsal tracks, PDF scores, seating charts, and call sheets from a phone or iPad.

The core product constraint was operational longevity: if the choir's artistic director or music librarian can update a Google Sheet and drop a PDF into Drive, the entire site and portal should stay current automatically.

## Product & Architectural Decisions

### 1. Google Workspace as a Zero-Ops Backend
Rather than maintaining a SQL database, an 8-tab **Choir Google Sheet** and a **Google Shared Drive** act as the CMS and data store, queried through a lightweight REST client authenticated with `jose` RS256 Web Crypto JWTs.

### 2. Universal Passwordless Login
Singers use a mix of Gmail, iCloud, Outlook, and university email addresses. To keep sign-in effortless without running a session database, the portal supports both **1-click Google OAuth (PKCE)** and a **stateless 6-digit Email OTP** backed by cryptographic signing.

### 3. Edge Resilience at $0 Egress
Hosted on **Cloudflare Workers**, the platform serves rehearsal audio tracks and PDF scores with `$0` egress fees. Upstream Google API responses are cached via the Cloudflare Cache API with exponential backoff and **serve-stale-on-error** fallbacks so rehearsals stay uninterrupted even if an upstream API hiccups.

### 4. Practical Singer Workflows
- **Concert Scores & Rehearsal Tracks:** Filterable repertoire browser arranged in concert order with director's markings, PDF previews, and part-specific audio playback.
- **Schedule & Attendance:** Next rehearsal call sheet, 1-tap mobile riser roll call, self-service absence notices, and an RFC-5545 subscribable calendar feed.
- **Operational Tooling:** CLI scripts for idempotent sheet provisioning, timestamped JSON backups, and strict production environment audits.
