import { clearSvg, svgEl } from "../lib/svg";
import { formatCompactDollars, isAnnuityRecommended } from "./copy";
import { RISK_NEUTRAL_EPS } from "./tax";
import type { SpiaEvaluation, SpiaParams } from "./types";

export interface AllocationSegment {
  readonly id: "annuity" | "invested" | "bridge" | "reserve";
  readonly label: string;
  readonly share: number;
  readonly pct: number;
  readonly dollars: number;
  readonly barClass: string;
  readonly swatchClass: string;
}

const BAR_WIDTH = 300;
const BAR_HEIGHT = 12;

function distributeRemainderToTotal(shares: readonly number[], targetTotal: number): number[] {
  const sumShares = shares.reduce((acc, v) => acc + Math.max(0, v), 0);
  if (targetTotal <= 0 || sumShares <= 1e-12) return shares.map(() => 0);
  const raw = shares.map((s) => (Math.max(0, s) / sumShares) * targetTotal);
  const floors = raw.map((v) => Math.floor(v));
  let remainder = targetTotal - floors.reduce((sum, v) => sum + v, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - (floors[i] ?? 0), raw: v }))
    .sort((a, b) => b.frac - a.frac || b.raw - a.raw);
  for (const item of order) {
    if (remainder <= 0) break;
    floors[item.i] = (floors[item.i] ?? 0) + 1;
    remainder -= 1;
  }
  return floors;
}

function formatInvestedLabel(equityWeight: number): string {
  const eqPct = Math.round(equityWeight * 100);
  const bondPct = 100 - eqPct;
  if (eqPct >= 99) return "invested (100% stocks)";
  if (eqPct <= 1) return "invested (bonds)";
  return `invested (${eqPct}/${bondPct})`;
}

export function computeAllocationSegments(
  params: SpiaParams,
  ev: SpiaEvaluation
): AllocationSegment[] {
  const recommended = isAnnuityRecommended(ev);
  const isRiskNeutral = params.riskAversion < RISK_NEUTRAL_EPS;
  const annuityPct = recommended ? Math.round(ev.optimal.optimalAnnuityShare * 100) : 0;
  const annuityShare = recommended ? ev.optimal.optimalAnnuityShare : 0;

  let reserveRaw: number;
  let bridgeRaw: number;
  let investedRaw: number;

  if (!recommended && isRiskNeutral) {
    reserveRaw = 0;
    bridgeRaw = 0;
    investedRaw = 1;
  } else {
    reserveRaw = Math.max(
      0,
      Math.min(
        1 - annuityShare,
        recommended ? ev.optimal.optimalReserveShare : ev.optimal.baseReserveShare
      )
    );
    const drawdownRaw = Math.max(0, 1 - annuityShare - reserveRaw);
    const hasFitBridge = ev.earlyBridge !== null && ev.earlyBridge.tipsBridgeCost <= params.wealth;
    bridgeRaw = hasFitBridge ? Math.min(drawdownRaw, ev.earlyBridge.bridgeShareOfWealth) : 0;
    investedRaw = Math.max(0, drawdownRaw - bridgeRaw);
  }

  const [investedPct = 0, bridgePct = 0, reservePct = 0] = distributeRemainderToTotal(
    [investedRaw, bridgeRaw, reserveRaw],
    Math.max(0, 100 - annuityPct)
  );

  const candidates: ReadonlyArray<AllocationSegment & { alwaysShow?: boolean }> = [
    {
      id: "annuity",
      label: "annuity",
      share: annuityShare,
      pct: annuityPct,
      dollars: annuityShare * params.wealth,
      barClass: "spia-alloc-annuity",
      swatchClass: "spia-swatch-annuity",
      alwaysShow: true,
    },
    {
      id: "invested",
      label: formatInvestedLabel(isRiskNeutral ? 1 : ev.optimal.liquidEquityWeight),
      share: investedRaw,
      pct: investedPct,
      dollars: investedRaw * params.wealth,
      barClass: "spia-alloc-invested",
      swatchClass: "spia-swatch-invested",
    },
    {
      id: "bridge",
      label: "Treasury bridge",
      share: bridgeRaw,
      pct: bridgePct,
      dollars: bridgeRaw * params.wealth,
      barClass: "spia-alloc-bridge",
      swatchClass: "spia-swatch-bridge",
    },
    {
      id: "reserve",
      label: "care cash",
      share: reserveRaw,
      pct: reservePct,
      dollars: reserveRaw * params.wealth,
      barClass: "spia-alloc-reserve",
      swatchClass: "spia-swatch-reserve",
    },
  ];

  return candidates.filter((seg) => seg.pct > 0 || seg.alwaysShow);
}

export function formatAllocationAriaLabel(segments: readonly AllocationSegment[]): string {
  const parts = segments.map((s) => `${s.pct}% ${s.label} (${formatCompactDollars(s.dollars)})`);
  return `Suggested allocation of investable savings: ${parts.join(", ")}.`;
}

export function renderAllocationBar(
  svg: SVGSVGElement,
  legend: HTMLElement,
  segments: readonly AllocationSegment[]
): void {
  svg.setAttribute("viewBox", `0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`);
  svg.setAttribute("aria-label", formatAllocationAriaLabel(segments));
  clearSvg(svg);

  svg.appendChild(
    svgEl("rect", {
      x: 0,
      y: 0,
      width: BAR_WIDTH,
      height: BAR_HEIGHT,
      class: "spia-waterfall-track",
    })
  );

  let cursor = 0;
  const visible = segments.filter((s) => s.pct > 0);
  visible.forEach((seg, idx) => {
    const isLast = idx === visible.length - 1;
    const width = isLast ? Math.max(0, BAR_WIDTH - cursor) : (seg.pct / 100) * BAR_WIDTH;
    if (width > 0) {
      svg.appendChild(
        svgEl("rect", {
          x: cursor.toFixed(2),
          y: 0,
          width: width.toFixed(2),
          height: BAR_HEIGHT,
          class: seg.barClass,
        })
      );
      cursor += width;
    }
  });

  legend.textContent = "";
  for (const seg of segments) {
    const item = document.createElement("span");
    item.className = "inline-flex items-center gap-1.5";
    const swatch = document.createElement("span");
    swatch.className = `inline-block h-2.5 w-2.5 shrink-0 rounded-xs ${seg.swatchClass}`;
    swatch.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.className = "num";
    text.textContent = `${seg.pct}% ${seg.label}`;
    item.appendChild(swatch);
    item.appendChild(text);
    legend.appendChild(item);
  }
}
