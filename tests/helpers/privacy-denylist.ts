import { createHash } from "node:crypto";

interface DenylistedTokenDigest {
  readonly label: string;
  readonly sha256: string;
}

interface PrivacyViolation {
  readonly source: "digest" | "env-regex";
  readonly label: string;
}

interface PrivacyCheckOptions {
  readonly digests?: readonly DenylistedTokenDigest[];
  readonly envDenylistRegex?: string;
}

/**
 * SHA-256 digests of lowercase private homelab hostnames and personal handles.
 * Stored as digests instead of cleartext so this public repository never publishes
 * private identifiers while still failing closed if any leak into built `dist/`.
 */
export const FORBIDDEN_IDENTIFIER_DIGESTS: readonly DenylistedTokenDigest[] = [
  {
    label: "private homelab hostname",
    sha256: "2eaf3363a4748c96c82c933930d239097da08013d9bf777809130f030373e5f0",
  },
  {
    label: "private personal handle",
    sha256: "a1997d942e3966479a228a7a442afc83549c805625a3a5a1d071d1d36515a044",
  },
];

const IDENTIFIER_RUN_RE = /[a-z0-9]+(?:[.-][a-z0-9]+)*/g;
const MAX_HYPHEN_SPAN = 4;

export function sha256Token(token: string): string {
  return createHash("sha256").update(token.toLowerCase(), "utf8").digest("hex");
}

function extractCandidateTokens(content: string): Set<string> {
  const tokens = new Set<string>();
  const lower = content.toLowerCase();

  for (const match of lower.matchAll(IDENTIFIER_RUN_RE)) {
    const run = match[0];
    if (!run) continue;
    tokens.add(run);

    const dotParts = run.includes(".") ? run.split(".") : [run];
    for (const part of dotParts) {
      if (!part) continue;
      tokens.add(part);

      if (part.includes("-")) {
        const segs = part.split("-").filter(Boolean);
        for (const seg of segs) {
          tokens.add(seg);
        }
        const maxSpan = Math.min(MAX_HYPHEN_SPAN, segs.length);
        for (let span = 2; span <= maxSpan; span++) {
          for (let i = 0; i <= segs.length - span; i++) {
            tokens.add(segs.slice(i, i + span).join("-"));
          }
        }
      }
    }
  }

  return tokens;
}

/**
 * Scans `content` against SHA-256 identifier digests and optional `PRIVACY_DENYLIST_REGEX`.
 * Returns descriptive violations without echoing matched private strings.
 */
export function findDenylistedPrivacyViolations(
  content: string,
  options: PrivacyCheckOptions = {}
): PrivacyViolation[] {
  const digests = options.digests ?? FORBIDDEN_IDENTIFIER_DIGESTS;
  const envRegexRaw =
    options.envDenylistRegex !== undefined
      ? options.envDenylistRegex
      : process.env.PRIVACY_DENYLIST_REGEX;
  const violations: PrivacyViolation[] = [];

  if (digests.length > 0) {
    const digestMap = new Map<string, DenylistedTokenDigest>();
    for (const entry of digests) {
      digestMap.set(entry.sha256.toLowerCase(), entry);
    }

    const matchedDigests = new Set<string>();
    for (const token of extractCandidateTokens(content)) {
      const digest = sha256Token(token);
      const hit = digestMap.get(digest);
      if (hit && !matchedDigests.has(digest)) {
        matchedDigests.add(digest);
        violations.push({
          source: "digest",
          label: `${hit.label} (sha256:${hit.sha256.slice(0, 12)})`,
        });
      }
    }
  }

  const trimmedEnvRegex = envRegexRaw?.trim();
  if (trimmedEnvRegex) {
    let customPattern: RegExp;
    try {
      customPattern = new RegExp(trimmedEnvRegex, "i");
    } catch (err) {
      throw new Error(
        `Invalid PRIVACY_DENYLIST_REGEX: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    if (customPattern.test(content)) {
      violations.push({
        source: "env-regex",
        label: "PRIVACY_DENYLIST_REGEX",
      });
    }
  }

  return violations;
}
