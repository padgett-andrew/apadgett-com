import { formatCompactCurrency, formatSignedCompact, SS_MATRIX_AGES } from "./presets";
import type { SocialSecurityLabResult } from "./types";

export interface SsMatrixCellView {
  readonly primaryAge: number;
  readonly partnerAge: number;
  readonly expectedPv: number;
  readonly pvGainVs62: number;
  readonly survivorMonthly: number;
  readonly isOptimal: boolean;
  readonly isSelected: boolean;
  readonly heatClass: string;
}

export function buildSsMatrixCells(
  ss: SocialSecurityLabResult,
  selectedPrimary: number,
  selectedPartner: number
): readonly SsMatrixCellView[] {
  const byKey = new Map<string, (typeof ss.ageGrid)[number]>();
  for (const entry of ss.ageGrid) {
    if (entry.partnerClaimAge !== null) {
      byKey.set(`${entry.primaryClaimAge}-${entry.partnerClaimAge}`, entry);
    }
  }
  const pvs = ss.ageGrid.map((e) => e.expectedPv);
  const minPv = pvs.length > 0 ? Math.min(...pvs) : 0;
  const maxPv = pvs.length > 0 ? Math.max(...pvs) : 1;
  const span = Math.max(1, maxPv - minPv);

  const cells: SsMatrixCellView[] = [];
  for (const pAge of SS_MATRIX_AGES) {
    for (const sAge of SS_MATRIX_AGES) {
      const entry = byKey.get(`${pAge}-${sAge}`);
      const pv = entry?.expectedPv ?? minPv;
      const bucket = Math.min(4, Math.max(0, Math.floor(((pv - minPv) / span) * 4.99)));
      cells.push({
        primaryAge: pAge,
        partnerAge: sAge,
        expectedPv: pv,
        pvGainVs62: entry?.pvGainVs62 ?? 0,
        survivorMonthly: entry?.survivorMonthlyBenefit ?? 0,
        isOptimal: Boolean(entry?.isOptimal),
        isSelected: pAge === selectedPrimary && sAge === selectedPartner,
        heatClass: `ret-heat-${bucket}`,
      });
    }
  }
  return cells;
}

function createMatrixCellButton(cell: SsMatrixCellView): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.ssPrimary = String(cell.primaryAge);
  btn.dataset.ssPartner = String(cell.partnerAge);
  btn.setAttribute("aria-pressed", cell.isSelected ? "true" : "false");
  btn.className = [
    "ret-ss-cell",
    cell.heatClass,
    cell.isSelected ? "ret-ss-cell-selected" : "",
    cell.isOptimal ? "ret-ss-cell-optimal" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const topRow = document.createElement("span");
  topRow.className = "flex items-baseline justify-between gap-1";

  const pvSpan = document.createElement("span");
  pvSpan.className = "num font-mono text-xs font-semibold text-text sm:text-sm";
  pvSpan.textContent = formatCompactCurrency(cell.expectedPv);
  topRow.appendChild(pvSpan);

  if (cell.isOptimal) {
    const star = document.createElement("span");
    star.className = "text-[11px] font-semibold text-sage";
    star.textContent = "Best";
    topRow.appendChild(star);
  }

  const deltaSpan = document.createElement("span");
  deltaSpan.className = `num mt-0.5 block font-mono text-xs ${
    cell.pvGainVs62 >= 0 ? "text-sage" : "text-amber"
  }`;
  deltaSpan.textContent = `${formatSignedCompact(cell.pvGainVs62)} vs 62`;

  const survSpan = document.createElement("span");
  survSpan.className = "num mt-0.5 block text-[11px] text-text-secondary";
  survSpan.textContent = `$${Math.round(cell.survivorMonthly).toLocaleString("en-US")}/mo surv.`;

  btn.append(topRow, deltaSpan, survSpan);
  return btn;
}

export function renderSsMatrix(
  container: HTMLElement,
  ss: SocialSecurityLabResult,
  selectedPrimary: number,
  selectedPartner: number
): void {
  const cells = buildSsMatrixCells(ss, selectedPrimary, selectedPartner);
  container.replaceChildren();

  const corner = document.createElement("div");
  corner.className = "flex items-end pb-1 text-xs font-medium text-muted";
  corner.textContent = "You \\ Spouse";
  container.appendChild(corner);

  for (const sAge of SS_MATRIX_AGES) {
    const colHdr = document.createElement("div");
    colHdr.className = "pb-1 text-center font-mono text-xs font-medium text-muted";
    colHdr.textContent = `Age ${sAge}`;
    container.appendChild(colHdr);
  }

  SS_MATRIX_AGES.forEach((pAge, r) => {
    const rowHdr = document.createElement("div");
    rowHdr.className = "flex items-center font-mono text-xs font-medium text-muted";
    rowHdr.textContent = `Age ${pAge}`;
    container.appendChild(rowHdr);

    for (let c = 0; c < SS_MATRIX_AGES.length; c++) {
      const cell = cells[r * SS_MATRIX_AGES.length + c];
      if (cell) container.appendChild(createMatrixCellButton(cell));
    }
  });
}
