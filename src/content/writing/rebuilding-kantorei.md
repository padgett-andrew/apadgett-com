---
title: "Rebuilding Kantorei's Website Over a Weekend"
summary: "Joining a 40-year-old Twin Cities chamber choir led me to rebuild its public site and singer portal, a quick lesson in proactive product ownership in the AI era."
publishedAt: 2026-12-11
tags:
  - "Product Strategy"
  - "AI"
  - "Software Engineering"
draft: false
---

I recently joined Kantorei, a Twin Cities chamber choir approaching its 40th anniversary. The roster is a remarkably talented mix of musicians including choir teachers, semi-professional vocalists, and lifelong singers—some who have been there since year one, and newcomers like me.

My first concert was for *Día de los Muertos* in late October, which was also my first real look at Kantorei's website and internal workflows. The friction jumped out immediately:

- The site was outdated and not mobile-friendly.
- Tickets were sold through Squarespace's generic ecommerce checkout rather than dedicated ticketing software.
- Season pass holders required manual outreach from the director just to confirm which concerts they were attending.
- Ticket buyers weren't connected to the choir's mailing list.

Inside the choir, I noticed a different kind of gap. Kantorei's leadership—led by Adam Reinwald, only the choir's second director in 39 years—had written unusually thoughtful governance documentation: mission statements, conflict policies, attendance expectations, and more. As a policy wonk at heart, I know that unglamorous groundwork is what keeps an organization healthy for decades. Yet members had no easy way to find any of it. Rehearsal notes, sheet music links, volunteer signups, and handbooks were all buried in scattered email threads.

Among all the musicians and educators in the room, I happen to be the only product manager. Instead of pitching a roadmap, I spent a few evenings building a replacement site myself using Google Antigravity and Cloudflare Workers, then brought it to Adam and Kantorei's leadership for feedback. After a few iterations, the board approved migrating off Squarespace to the [new platform](/projects/kantorei), which includes:

- Dedicated ticketing via Ticket Tailor, with scannable QR codes at the door.
- Unified ticketing and mailing-list infrastructure for cleaner audience communication.
- A dedicated singer portal for sheet music, rehearsal notes, volunteer signups, and the singer handbook.
- A cleaner, mobile-friendly design.
- A CMS built within a Google Sheet, so all site copy and details like upcoming concerts can be edited by group admins.

## The Balance Between Following and Leading

Compare two pitches:

> "I want to fix the website—can I set up a few meetings to gather requirements and align on design?"

versus:

> "Here's what I noticed, and here's what I built to fix it. What do you think?"

When your stakeholders are busy volunteers who just want their lives to be easier, showing beats asking. Too many product managers treat their job as [taking orders from stakeholders](https://www.svpg.com/empowered-product-teams/). Listening deeply matters, but the role exists so someone owns the synthesis, makes the tradeoffs, and puts a concrete solution on the table.

## The Role of AI in Product Management

AI is upending traditional software delivery. [Entry-level roles in both product and engineering are disappearing](https://digitaleconomy.stanford.edu/news/canariesaug26/), and the hard skills required to ship software are shifting fast, proven no more clearly than by a PM delivering a new website and singer portal over a weekend.

What isn't going away is the need for accountable decision-makers. PMs who lean into judgment, ownership, and proactive problem-solving will use AI to multiply their reach. There will always be organizations like Kantorei whose work gets easier when someone steps up to build on their behalf.
