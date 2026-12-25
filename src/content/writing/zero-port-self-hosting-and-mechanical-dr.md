---
title: "Zero-Port Self-Hosting & Mechanical Disaster Recovery"
summary: "Why self-hosting breaks silently rather than dramatically, and how outbound-only tunnels, scale-to-zero containers, host-level locks, and a public CI backup-parity check keep a single Ubuntu server recoverable."
publishedAt: 2026-12-24
tags:
  - "Infrastructure"
  - "DevOps"
  - "Security"
  - "Architecture"
draft: false
---

Most self-hosted servers do not fail in a sudden blaze. They decay quietly on Tuesday nights. A fresh container stack gets spun up with a PostgreSQL sidecar, works smoothly for six months, and never gets wired into the nightly dump script. A weekend container update collides with a running backup and leaves a half-written archive on disk. A router rule opened once for remote access lingers long after the experiment ends.

I run a single Ubuntu server at home alongside my Cloudflare edge applications, hosting personal backends like [Macros](/projects/macros) and household utilities at zero incremental cloud spend. Operating a home box cleanly demands a different discipline than renting managed infrastructure. Because there is no on-call rotation or platform team behind me, every security boundary and recovery guarantee has to hold mechanically instead of relying on my memory six months later.

## Closing Every Inbound Port

Traditional self-hosting starts with port forwarding on a residential router, dynamic DNS updates, and an exposed reverse proxy listening on ports 80 and 443. That setup immediately puts a home IP address in front of automated internet scanners, credential-stuffing bots, and zero-day probes against whatever application sits behind the proxy.

I eliminated inbound port exposure entirely. Public traffic reaches the host exclusively through [outbound-only Cloudflare Tunnels](https://developers.cloudflare.com/tunnel/concepts/), which establish encrypted connections outward from the server to the edge while leaving the residential firewall closed to unsolicited inbound packets. Inside the machine, almost every application container binds strictly to loopback (`127.0.0.1`) rather than wildcard interfaces, sitting behind [Caddy](https://caddyserver.com/docs/automatic-https) for internal TLS termination, access rules, and route isolation.

Running eighteen Compose stacks on one compact host still creates a quiet resource tax if every seldom-used utility idles in memory around the clock. Pairing Caddy with [Sablier](https://github.com/sablierapp/sablier) through its [Caddy reverse-proxy plugin](https://github.com/sablierapp/sablier-caddy-plugin) lets secondary services scale down to zero when idle and wake automatically on the next HTTP request. Core databases and latency-sensitive APIs stay warm, while occasional tools consume zero RAM until someone opens them.

<figure class="editorial-chart">
  <div class="editorial-chart-head">
    <p class="editorial-chart-title">Zero-Port Ingress, Scale-to-Zero Routing, and Mechanical Recovery</p>
    <p class="editorial-chart-sub">Public requests enter solely over outbound tunnels, operational runners never share fleet credentials, and CI verifies PostgreSQL dump parity before changes merge.</p>
  </div>
  <div class="editorial-chart-stage">
    <svg class="editorial-chart-svg" viewBox="0 0 640 340" role="img" aria-label="Architecture diagram showing four isolated layers: Cloudflare Edge with zero open inbound router ports connecting via outbound tunnel to Caddy and Sablier on a single Ubuntu host; loopback Docker Compose services with a unified flock lock ordering backups and updates; encrypted offsite Restic snapshots plus logical pg_dump archives gated by padgett-check --compose-dr; and separate GitHub-hosted CI from manual-dispatch host deploys">
      <rect x="14" y="16" width="612" height="64" rx="10" class="topo-box-accent" />
      <text x="30" y="42" class="topo-title">1. Zero-Port Edge Ingress</text>
      <text x="30" y="64" class="topo-sub">Cloudflare Edge &rarr; Outbound Tunnel (0 open inbound router ports) &rarr; Caddy TLS</text>
      <line x1="320" y1="80" x2="320" y2="104" class="topo-arrow" />
      <polygon points="315,98 325,98 320,106" class="topo-arrowhead" />
      <rect x="14" y="108" width="296" height="94" rx="10" class="topo-box" />
      <text x="30" y="134" class="topo-title">2. Loopback Services &amp; Sleep</text>
      <text x="30" y="158" class="topo-sub">127.0.0.1 Compose stacks behind Caddy</text>
      <text x="30" y="180" class="topo-sub">Sablier wakes idle tools on demand</text>
      <rect x="330" y="108" width="296" height="94" rx="10" class="topo-box-sage" />
      <text x="346" y="134" class="topo-title">3. Unified Host Locking</text>
      <text x="346" y="158" class="topo-sub">Canonical flock order across cron + CD</text>
      <text x="346" y="180" class="topo-sub">Digest-pinned deploys &amp; auto-rollback</text>
      <line x1="310" y1="155" x2="330" y2="155" class="topo-arrow" />
      <line x1="162" y1="202" x2="162" y2="226" class="topo-arrow" />
      <polygon points="157,220 167,220 162,228" class="topo-arrowhead" />
      <line x1="478" y1="202" x2="478" y2="226" class="topo-arrow" />
      <polygon points="473,220 483,220 478,228" class="topo-arrowhead" />
      <rect x="14" y="230" width="296" height="94" rx="10" class="topo-box-amber" />
      <text x="30" y="256" class="topo-title">4. Mechanical DR Parity</text>
      <text x="30" y="280" class="topo-sub">Logical pg_dump + encrypted offsite Restic</text>
      <text x="30" y="302" class="topo-sub">CI fails via padgett-check --compose-dr</text>
      <rect x="330" y="230" width="296" height="94" rx="10" class="topo-box" />
      <text x="346" y="256" class="topo-title">5. Three-Zone Trust Split</text>
      <text x="346" y="280" class="topo-sub">Public CI library (zero secrets)</text>
      <text x="346" y="302" class="topo-sub">Host runner isolated from fleet PATs</text>
    </svg>
  </div>
  <figcaption class="editorial-chart-caption">Sanitized logical topology for single-host self-hosting paired with cloud-hosted CI and isolated fleet automation.</figcaption>
</figure>

## Why File Backups Lie About Databases

File-level backup tools excel at configuration trees, static media, and SQLite databases captured cleanly. They fail silently on running PostgreSQL clusters. Copying a live PostgreSQL data directory while transactions flush between memory, write-ahead logs, and disk produces a snapshot that looks healthy by byte count and refuses to boot during an actual restore.

As [PostgreSQL's backup documentation](https://www.postgresql.org/docs/current/backup-dump.html) explains, logical dumps through `pg_dump` produce internally consistent snapshots without blocking normal database reads and writes, and they reload cleanly across host architectures and minor releases. The catch in a multi-stack Docker host is coverage drift. An auto-discovering file backup picks up every new Compose folder automatically, whereas logical database dumps require an explicit backup call, a matching restore path, and an exclude rule so raw live data directories aren't archived alongside the dump.

Leaving that three-way alignment to operator memory invites silent data loss. Instead, I moved the guarantee into continuous integration. My private infrastructure repository runs a parity audit on every commit, and I extracted a generic version of that check into my public [`@apadgett/standards`](https://github.com/padgett-andrew/workflows) CLI as `padgett-check --compose-dr`.

The check parses every Docker Compose file in a repository, detects any service running a PostgreSQL, PostGIS, or pgvector image, and verifies three conditions before a pull request can merge. First, the backup script must invoke a logical dump for that service. Second, the restore script must include the matching restore target. Third, the backup exclude list must omit the container's live database volume so file-level snapshots never capture torn binary pages. If I add a new database stack on a Saturday afternoon and forget to wire its disaster recovery path, CI blocks the change immediately.

<aside class="editorial-pullquote">
  <p>A backup script that quietly skips your newest PostgreSQL container is worse than no backup at all, because it gives you false confidence until restore day.</p>
</aside>

## Serializing Cron, Updates, and Deploys

Even clean backups break when two maintenance jobs mutate the same host at the same minute. Early versions of my setup had separate schedules for nightly backups, weekly container refreshes, and on-demand application deploys. If an automated container restart kicked off while `pg_dump` was draining a database, or if a manual deploy raced a weekly image pull, one job could interrupt the other mid-flight.

The fix was dull and durable. Every mutating host script acquires the same two advisory file locks via Linux [`flock`](https://man7.org/linux/man-pages/man1/flock.1.html) in one strict canonical order, backup lock first and update lock second. Canonical ordering eliminates deadlocks between scripts while guaranteeing that nightly encrypted snapshots, weekly container updates, and container deploys wait politely for one another.

That same conservatism governs container upgrades. Stateful infrastructure (PostgreSQL, Valkey, Caddy, Sablier, and search indices) pins explicit version tags so upgrades arrive as reviewable pull requests rather than unattended surprises. Application APIs like [Macros](/projects/macros) build immutable multi-architecture images pinned to exact commit digests. Before swapping a container, the deploy script records the running digest, takes a verified pre-deploy database snapshot, boots the new image, probes its readiness endpoint, and rolls back automatically to the prior digest if health checks fail.

## Separating Runner Blast Radii

Self-hosted GitHub Actions runners are convenient for zero-SSH host operations, yet they carry an acute security trap. [GitHub's own security hardening reference](https://docs.github.com/en/actions/reference/security/secure-use) warns against exposing persistent self-hosted runners to untrusted triggers or broad permissions, especially when the runner user can talk to the Docker daemon (which is effectively root on Linux).

Early on, convenience tempted me to keep host operations alongside broader cross-repository automation. Looking closely at the blast radius forced a cleaner three-zone split.

Zone one is my public reusable workflow and standards repository (`@apadgett/standards`), which holds zero secrets and zero private topology. Zone two is the private single-host infrastructure repository, where static pull-request CI runs exclusively on ephemeral GitHub-hosted runners, while the self-hosted host runner triggers strictly on manual `workflow_dispatch` with read-only repository permissions, narrow container-pull credentials, and zero AI-agent workflows. Zone three is a separate private fleet control plane running exclusively on GitHub-hosted virtual machines, holding cross-repository audit tokens and secret-sync automation with zero direct host access.

None of those patterns require Kubernetes clusters, managed NAT gateways, or expensive enterprise tooling. Outbound-only tunnels, loopback bindings, canonical file locks, immutable rollbacks, isolated runner trust zones, and a mechanical `padgett-check --compose-dr` gate turn a modest home server into boring, predictable infrastructure that stays recoverable long after the initial setup fades from memory.
