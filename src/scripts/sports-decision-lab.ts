import labData from "../data/decision-lab-nfl.json";
import { fmtSigned, formatClock, renderEwpaChart } from "./sports-lab/chart";
import {
  evaluateState,
  type KickerProfile,
  type LabState,
} from "./sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
} from "./sports-lab/presets";

function initLab(): void {
  const root = document.getElementById("decision-lab");
  if (!root) return;

  const kickers = labData.interactive.kickers as KickerProfile[];
  const smack = kickers.find((k) => k.name.includes("Smack")) ?? kickers[0];
  const state: LabState = createDefaultState(smack.id);
  const presets = createPresets(smack.id);

  const els = {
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

  const presetBtns = root.querySelectorAll<HTMLButtonElement>("[data-preset]");
  function setActivePreset(activeKey: string | null): void {
    presetBtns.forEach((b) => {
      b.classList.toggle("lab-chip-active", activeKey !== null && b.dataset.preset === activeKey);
    });
  }

  function currentKicker(): KickerProfile {
    return kickers.find((k) => k.id === state.kickerId) ?? kickers[0];
  }

  function syncControls(): void {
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

  function render(): void {
    const kicker = currentKicker();
    const res = evaluateState(state, kicker);

    els.distVal.textContent = `${state.kickDistance} yd · opp ${res.yardline100}`;
    els.tempVal.textContent = state.isOutdoor ? `${state.tempF}°F` : "70°F";
    els.windVal.textContent = state.isOutdoor ? `${state.windMph} mph` : "0 mph";
    els.scoreVal.textContent =
      state.scoreDiff > 0
        ? `+${state.scoreDiff}`
        : state.scoreDiff < 0
          ? `−${Math.abs(state.scoreDiff)}`
          : "Tied";
    els.clockVal.textContent = formatClock(state.gsr);
    els.spreadVal.textContent =
      state.spread > 0
        ? `Fav ${state.spread.toFixed(1)}`
        : state.spread < 0
          ? `Dog ${Math.abs(state.spread).toFixed(1)}`
          : "Pick'em";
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

    const penDiff = Math.abs(res.weatherPenalty);
    els.outDomeEq.textContent =
      penDiff < 0.3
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

  const updateField = (apply: () => void, resync = false) => {
    apply();
    setActivePreset(null);
    if (resync) syncControls();
    render();
  };

  els.dist.addEventListener("input", () => updateField(() => (state.kickDistance = Number(els.dist.value))));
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
  els.temp.addEventListener("input", () => updateField(() => (state.tempF = Number(els.temp.value))));
  els.wind.addEventListener("input", () => updateField(() => (state.windMph = Number(els.wind.value))));
  els.windAngle.addEventListener("change", () =>
    updateField(() => (state.windAngleDeg = Number(els.windAngle.value)))
  );
  els.score.addEventListener("input", () => updateField(() => (state.scoreDiff = Number(els.score.value))));
  els.clock.addEventListener("input", () => updateField(() => (state.gsr = Number(els.clock.value))));
  els.spread.addEventListener("input", () => updateField(() => (state.spread = Number(els.spread.value))));
  els.total?.addEventListener("input", () =>
    updateField(() => (state.totalLine = Number(els.total?.value ?? 45)))
  );
  els.kicker.addEventListener("change", () => updateField(() => (state.kickerId = els.kicker.value)));
  els.burnTo.addEventListener("change", () =>
    updateField(() => (state.burnedTimeout = els.burnTo.checked))
  );

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (key && presets[key]) {
        Object.assign(state, presets[key]);
        setActivePreset(key);
        syncControls();
        render();
      }
    });
  });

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
      setActivePreset(null);
      syncControls();
      render();
      document.getElementById("lab-simulator")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  const flagshipGapSvg = document.getElementById("flagship-gap-svg") as unknown as SVGSVGElement | null;
  function syncFlagshipGapBar(): void {
    if (!flagshipGapSvg) return;
    const width = Math.round(flagshipGapSvg.getBoundingClientRect().width);
    if (width < 120) return;
    const pad = 8;
    const trackW = Math.max(100, width - pad * 2);
    const pctX = (pct: number) => pad + (Math.max(0, Math.min(100, pct)) / 100) * trackW;
    const pMake = Number(flagshipGapSvg.dataset.pMake ?? "0");
    const pLo = Number(flagshipGapSvg.dataset.pLo ?? "0");
    const pHi = Number(flagshipGapSvg.dataset.pHi ?? "0");
    const beKeep = Number(flagshipGapSvg.dataset.beKeep ?? "0");
    const beBurn = Number(flagshipGapSvg.dataset.beBurn ?? "0");

    flagshipGapSvg.setAttribute("viewBox", `0 0 ${width} 34`);
    flagshipGapSvg.querySelector("[data-gap-track]")?.setAttribute("width", trackW.toFixed(1));

    const rangeEl = flagshipGapSvg.querySelector("[data-gap-range]");
    rangeEl?.setAttribute("x", pctX(pLo).toFixed(1));
    rangeEl?.setAttribute("width", (pctX(pHi) - pctX(pLo)).toFixed(1));

    const shiftEl = flagshipGapSvg.querySelector("[data-gap-shift]");
    shiftEl?.setAttribute("x", pctX(beKeep).toFixed(1));
    shiftEl?.setAttribute("width", Math.max(0, pctX(beBurn) - pctX(beKeep)).toFixed(1));

    flagshipGapSvg.querySelector("[data-gap-dot]")?.setAttribute("cx", pctX(pMake).toFixed(1));

    const keepEl = flagshipGapSvg.querySelector("[data-gap-keep]");
    const keepX = pctX(beKeep).toFixed(1);
    keepEl?.setAttribute("x1", keepX);
    keepEl?.setAttribute("x2", keepX);

    const burnEl = flagshipGapSvg.querySelector("[data-gap-burn]");
    const burnX = pctX(beBurn).toFixed(1);
    burnEl?.setAttribute("x1", burnX);
    burnEl?.setAttribute("x2", burnX);
  }

  syncControls();
  render();
  syncFlagshipGapBar();

  if (typeof ResizeObserver !== "undefined") {
    let lastW = Math.round(els.svg.getBoundingClientRect().width);
    const ro = new ResizeObserver(() => {
      const nextW = Math.round(els.svg.getBoundingClientRect().width);
      if (Math.abs(nextW - lastW) >= 8) {
        lastW = nextW;
        renderEwpaChart(els.svg, state, currentKicker());
      }
      syncFlagshipGapBar();
    });
    ro.observe(els.svg);
    if (flagshipGapSvg) ro.observe(flagshipGapSvg);
  }
}

initLab();
