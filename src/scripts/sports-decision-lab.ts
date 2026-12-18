import labData from "../data/decision-lab-nfl.json";
import { fmtSigned, formatClock, renderEwpaChart } from "./sports-lab/chart";
import { evaluateState, type KickerProfile, type LabState } from "./sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
} from "./sports-lab/presets";

function queryLabElements() {
  return {
    dist: document.getElementById("lab-dist") as HTMLInputElement,
    distVal: document.getElementById("lab-dist-val") as HTMLElement,
    env: document.getElementById("lab-env") as HTMLSelectElement,
    temp: document.getElementById("lab-temp") as HTMLInputElement,
    tempVal: document.getElementById("lab-temp-val") as HTMLElement,
    wind: document.getElementById("lab-wind") as HTMLInputElement,
    windVal: document.getElementById("lab-wind-val") as HTMLElement,
    windAngle: document.getElementById("lab-wind-angle") as HTMLSelectElement,
    score: document.getElementById("lab-score") as HTMLInputElement,
    scoreVal: document.getElementById("lab-score-val") as HTMLElement,
    clock: document.getElementById("lab-clock") as HTMLInputElement,
    clockVal: document.getElementById("lab-clock-val") as HTMLElement,
    spread: document.getElementById("lab-spread") as HTMLInputElement,
    spreadVal: document.getElementById("lab-spread-val") as HTMLElement,
    total: document.getElementById("lab-total") as HTMLInputElement | null,
    totalVal: document.getElementById("lab-total-val") as HTMLElement | null,
    kicker: document.getElementById("lab-kicker") as HTMLSelectElement,
    burnTo: document.getElementById("lab-burn-to") as HTMLInputElement,
    svg: document.getElementById("ewpa-curve-svg") as unknown as SVGSVGElement,
    outEwpa: document.getElementById("out-ewpa") as HTMLElement,
    outEwpaCi: document.getElementById("out-ewpa-ci") as HTMLElement,
    outRec: document.getElementById("out-rec") as HTMLElement,
    outPmake: document.getElementById("out-pmake") as HTMLElement,
    outPmakeCi: document.getElementById("out-pmake-ci") as HTMLElement,
    outBreakeven: document.getElementById("out-breakeven") as HTMLElement,
    outToCost: document.getElementById("out-to-cost") as HTMLElement,
    outDomeEq: document.getElementById("out-dome-eq") as HTMLElement,
    outPuntWp: document.getElementById("out-punt-wp") as HTMLElement,
    outKickWp: document.getElementById("out-kick-wp") as HTMLElement,
    outGoWp: document.getElementById("out-go-wp") as HTMLElement,
    cardPunt: document.getElementById("card-punt") as HTMLElement,
    cardKick: document.getElementById("card-kick") as HTMLElement,
    cardGo: document.getElementById("card-go") as HTMLElement,
  };
}

type LabElements = ReturnType<typeof queryLabElements>;

function formatScoreDiff(scoreDiff: number): string {
  if (scoreDiff > 0) return `+${scoreDiff}`;
  if (scoreDiff < 0) return `−${Math.abs(scoreDiff)}`;
  return "Tied";
}

function formatSpreadLabel(spread: number): string {
  if (spread > 0) return `Fav ${spread.toFixed(1)}`;
  if (spread < 0) return `Dog ${Math.abs(spread).toFixed(1)}`;
  return "Pick'em";
}

function syncLabControls(els: LabElements, state: LabState): void {
  els.dist.value = String(state.kickDistance);
  els.env.value = state.isOutdoor ? (state.elevationFt > 4000 ? "denver" : "outdoor") : "dome";
  els.temp.value = String(state.tempF);
  els.wind.value = String(state.windMph);
  els.windAngle.value = String(state.windAngleDeg);
  els.score.value = String(state.scoreDiff);
  els.clock.value = String(state.gsr);
  els.spread.value = String(state.spread);
  if (els.total) els.total.value = String(state.totalLine);
  els.kicker.value = state.kickerId;
  els.burnTo.checked = state.burnedTimeout;

  els.temp.disabled = !state.isOutdoor;
  els.wind.disabled = !state.isOutdoor;
  els.windAngle.disabled = !state.isOutdoor;
}

function renderLabState(els: LabElements, state: LabState, kicker: KickerProfile): void {
  const res = evaluateState(state, kicker);

  els.distVal.textContent = `${state.kickDistance} yd · opp ${res.yardline100}`;
  els.tempVal.textContent = state.isOutdoor ? `${state.tempF}°F` : "70°F";
  els.windVal.textContent = state.isOutdoor ? `${state.windMph} mph` : "0 mph";
  els.scoreVal.textContent = formatScoreDiff(state.scoreDiff);
  els.clockVal.textContent = formatClock(state.gsr);
  els.spreadVal.textContent = formatSpreadLabel(state.spread);
  if (els.totalVal) els.totalVal.textContent = state.totalLine.toFixed(1);

  els.outEwpa.textContent = fmtSigned(res.ewpaMean, 1, "%");
  els.outEwpa.classList.toggle("text-sage", res.ewpaMean >= 0);
  els.outEwpa.classList.toggle("text-amber", res.ewpaMean < 0);

  els.outEwpaCi.textContent = `${fmtSigned(res.ewpaP05, 1, "%")} to ${fmtSigned(res.ewpaP95, 1, "%")}`;
  els.outRec.textContent = res.recommended;
  els.outPmake.textContent = `${(res.post.mean * 100).toFixed(1)}%`;
  els.outPmakeCi.textContent = `${(res.post.p05 * 100).toFixed(0)}%–${(res.post.p95 * 100).toFixed(0)}% range`;

  els.outBreakeven.textContent = `${(res.breakevenActive * 100).toFixed(1)}%`;
  els.outToCost.textContent = state.burnedTimeout
    ? `−${res.timeoutCostPct.toFixed(2)}% win odds (${res.closeFinishPct.toFixed(0)}% close finish)`
    : `+${res.timeoutCostPct.toFixed(2)}% saved (${res.closeFinishPct.toFixed(0)}% close finish)`;

  els.outDomeEq.textContent =
    Math.abs(res.weatherPenalty) < 0.3
      ? "Dome baseline"
      : `Plays like ${res.domeEquiv.toFixed(0)} yd dome`;

  const activePunt = state.burnedTimeout ? res.puntDelay.ewp : res.puntNow.ewp;
  els.outPuntWp.textContent = `${(activePunt * 100).toFixed(1)}%`;
  els.outKickWp.textContent = `${(res.ewpKickMean * 100).toFixed(1)}%`;
  els.outGoWp.textContent = `${(res.ewpGo * 100).toFixed(1)}%`;

  const puntWins = res.recommended === "Punt" || res.recommended === "Delay + Punt";
  els.cardPunt.classList.toggle("lab-option-winner", puntWins);
  els.cardKick.classList.toggle("lab-option-winner", res.recommended === "Kick FG");
  els.cardGo.classList.toggle("lab-option-winner", res.recommended === "Go For It");

  renderEwpaChart(els.svg, state, kicker);
}

function bindLabInputs(
  els: LabElements,
  state: LabState,
  updateField: (apply: () => void, resync?: boolean) => void
): void {
  els.dist.addEventListener("input", () =>
    updateField(() => {
      state.kickDistance = Number(els.dist.value);
    })
  );
  els.env.addEventListener("change", () =>
    updateField(() => {
      const v = els.env.value;
      if (v === "dome") {
        state.isOutdoor = false;
        state.elevationFt = 840;
      } else if (v === "denver") {
        state.isOutdoor = true;
        state.elevationFt = 5280;
      } else {
        state.isOutdoor = true;
        state.elevationFt = 640;
      }
    }, true)
  );
  els.temp.addEventListener("input", () =>
    updateField(() => {
      state.tempF = Number(els.temp.value);
    })
  );
  els.wind.addEventListener("input", () =>
    updateField(() => {
      state.windMph = Number(els.wind.value);
    })
  );
  els.windAngle.addEventListener("change", () =>
    updateField(() => {
      state.windAngleDeg = Number(els.windAngle.value);
    })
  );
  els.score.addEventListener("input", () =>
    updateField(() => {
      state.scoreDiff = Number(els.score.value);
    })
  );
  els.clock.addEventListener("input", () =>
    updateField(() => {
      state.gsr = Number(els.clock.value);
    })
  );
  els.spread.addEventListener("input", () =>
    updateField(() => {
      state.spread = Number(els.spread.value);
    })
  );
  els.total?.addEventListener("input", () =>
    updateField(() => {
      state.totalLine = Number(els.total?.value ?? 45);
    })
  );
  els.kicker.addEventListener("change", () =>
    updateField(() => {
      state.kickerId = els.kicker.value;
    })
  );
  els.burnTo.addEventListener("change", () =>
    updateField(() => {
      state.burnedTimeout = els.burnTo.checked;
    })
  );
}

function bindExplorerControls(
  root: HTMLElement,
  state: LabState,
  kickers: readonly KickerProfile[],
  onLoadPlay: () => void
): void {
  const filterBtns = root.querySelectorAll<HTMLButtonElement>("[data-explorer-filter]");
  const tableRows = root.querySelectorAll<HTMLTableRowElement>("[data-explorer-row]");
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.explorerFilter ?? "all";
      filterBtns.forEach((b) => {
        b.classList.toggle("lab-chip-active", b === btn);
      });
      tableRows.forEach((tr) => {
        const team = tr.dataset.team ?? "";
        const burned = tr.dataset.burned === "true";
        const temp = Number(tr.dataset.temp ?? "70");
        const outdoor = tr.dataset.outdoor === "true";
        const show =
          filter === "all" ||
          (filter === "gb" && team === "GB") ||
          (filter === "timeout" && burned) ||
          (filter === "cold" && outdoor && temp <= 42);
        tr.classList.toggle("hidden", !show);
      });
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-load-play]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.loadPlay);
      const play = labData.season_2026_explorer[idx] as ExplorerPlay | undefined;
      if (!play) return;
      Object.assign(state, explorerPlayToState(play, kickers, state));
      onLoadPlay();
      document
        .getElementById("lab-simulator")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function syncFlagshipGapBar(svg: SVGSVGElement | null): void {
  if (!svg) return;
  const width = Math.round(svg.getBoundingClientRect().width);
  if (width < 120) return;
  const pad = 8;
  const trackW = Math.max(100, width - pad * 2);
  const pctX = (pct: number) => pad + (Math.max(0, Math.min(100, pct)) / 100) * trackW;
  const pMake = Number(svg.dataset.pMake ?? "0");
  const pLo = Number(svg.dataset.pLo ?? "0");
  const pHi = Number(svg.dataset.pHi ?? "0");
  const beKeep = Number(svg.dataset.beKeep ?? "0");
  const beBurn = Number(svg.dataset.beBurn ?? "0");

  svg.setAttribute("viewBox", `0 0 ${width} 34`);
  svg.querySelector("[data-gap-track]")?.setAttribute("width", trackW.toFixed(1));

  const rangeEl = svg.querySelector("[data-gap-range]");
  rangeEl?.setAttribute("x", pctX(pLo).toFixed(1));
  rangeEl?.setAttribute("width", (pctX(pHi) - pctX(pLo)).toFixed(1));

  const shiftEl = svg.querySelector("[data-gap-shift]");
  shiftEl?.setAttribute("x", pctX(beKeep).toFixed(1));
  shiftEl?.setAttribute("width", Math.max(0, pctX(beBurn) - pctX(beKeep)).toFixed(1));

  svg.querySelector("[data-gap-dot]")?.setAttribute("cx", pctX(pMake).toFixed(1));

  const keepX = pctX(beKeep).toFixed(1);
  const keepEl = svg.querySelector("[data-gap-keep]");
  keepEl?.setAttribute("x1", keepX);
  keepEl?.setAttribute("x2", keepX);

  const burnX = pctX(beBurn).toFixed(1);
  const burnEl = svg.querySelector("[data-gap-burn]");
  burnEl?.setAttribute("x1", burnX);
  burnEl?.setAttribute("x2", burnX);
}

function initLab(): void {
  const root = document.getElementById("decision-lab");
  if (!root) return;

  const kickers = labData.interactive.kickers as KickerProfile[];
  const smack = kickers.find((k) => k.name.includes("Smack")) ?? kickers[0];
  if (!smack) return;

  const state: LabState = createDefaultState(smack.id);
  const presets = createPresets(smack.id);
  const els = queryLabElements();
  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-preset]");

  const setActivePreset = (activeKey: string | null): void => {
    presetBtns.forEach((b) => {
      b.classList.toggle("lab-chip-active", activeKey !== null && b.dataset.preset === activeKey);
    });
  };
  const currentKicker = (): KickerProfile => kickers.find((k) => k.id === state.kickerId) ?? smack;
  const render = (): void => renderLabState(els, state, currentKicker());

  bindLabInputs(els, state, (apply, resync = false) => {
    apply();
    setActivePreset(null);
    if (resync) syncLabControls(els, state);
    render();
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (key && presets[key]) {
        Object.assign(state, presets[key]);
        setActivePreset(key);
        syncLabControls(els, state);
        render();
      }
    });
  });

  bindExplorerControls(root, state, kickers, () => {
    setActivePreset(null);
    syncLabControls(els, state);
    render();
  });

  const flagshipGapSvg = document.getElementById(
    "flagship-gap-svg"
  ) as unknown as SVGSVGElement | null;
  syncLabControls(els, state);
  render();
  syncFlagshipGapBar(flagshipGapSvg);

  if (typeof ResizeObserver !== "undefined") {
    let lastW = Math.round(els.svg.getBoundingClientRect().width);
    const ro = new ResizeObserver(() => {
      const nextW = Math.round(els.svg.getBoundingClientRect().width);
      if (Math.abs(nextW - lastW) >= 8) {
        lastW = nextW;
        renderEwpaChart(els.svg, state, currentKicker());
      }
      syncFlagshipGapBar(flagshipGapSvg);
    });
    ro.observe(els.svg);
    if (flagshipGapSvg) ro.observe(flagshipGapSvg);
  }
}

initLab();
