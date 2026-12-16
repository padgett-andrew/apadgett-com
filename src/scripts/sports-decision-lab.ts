import labData from "../data/sports-decision-lab.json";
import { fmtSigned, formatClock, renderEwpaChart } from "./sports-lab/chart";
import {
  evaluateState,
  type EvalResult,
  type KickerProfile,
  type LabState,
  STANDARD_DOME_AIR_DENSITY,
} from "./sports-lab/model";
import {
  createDefaultState,
  createPresets,
  type ExplorerPlay,
  explorerPlayToState,
} from "./sports-lab/presets";

function renderNarrative(el: HTMLElement, state: LabState, res: EvalResult): void {
  while (el.firstChild) el.removeChild(el.firstChild);
  const addText = (t: string) => el.appendChild(document.createTextNode(t));
  const addStrong = (t: string, cls = "text-text") => {
    const s = document.createElement("strong");
    s.className = `num font-semibold ${cls}`;
    s.textContent = t;
    el.appendChild(s);
  };

  const marginAbs = Math.abs(res.ewpaMean).toFixed(1);
  const makeStr = `${(res.post.mean * 100).toFixed(1)}%`;
  const beStr = `${(res.breakevenActive * 100).toFixed(1)}%`;

  if (res.ewpaMean >= 0.25) {
    addText("With these settings, ");
    addStrong("attempting the field goal");
    addText(" beats punting by ");
    addStrong(`+${marginAbs}% win chance`, "text-sage");
    addText(". Your kicker's estimated make odds (");
    addStrong(makeStr);
    addText(") comfortably clear the ");
    addStrong(beStr);
    addText(" breakeven bar.");
  } else if (res.ewpaMean <= -0.25) {
    addText("With these settings, ");
    addStrong(state.burnedTimeout ? "taking the delay and punting" : "punting");
    addText(" beats kicking by ");
    addStrong(`${marginAbs}% win chance`, "text-amber");
    addText(". Your kicker needs to make this ");
    addStrong(beStr);
    addText(" of the time to break even—the model puts them at ");
    addStrong(makeStr);
    addText(".");
  } else {
    addText("This is a ");
    addStrong("statistical coin flip");
    addText(` (${fmtSigned(res.ewpaMean, 1, "%")} win impact). Estimated make odds (`);
    addStrong(makeStr);
    addText(") sit right on the ");
    addStrong(beStr);
    addText(" breakeven threshold.");
  }
}

function initLab(): void {
  const root = document.getElementById("sports-decision-lab");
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
    outAirDensity: document.getElementById("out-air-density") as HTMLElement,
    outPuntWp: document.getElementById("out-punt-wp") as HTMLElement,
    outKickWp: document.getElementById("out-kick-wp") as HTMLElement,
    outGoWp: document.getElementById("out-go-wp") as HTMLElement,
    outNarrative: document.getElementById("out-narrative") as HTMLElement,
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

    els.distVal.textContent = `${state.kickDistance} yds (opp ${res.yardline100})`;
    els.tempVal.textContent = state.isOutdoor ? `${state.tempF}°F` : "70°F (Dome)";
    els.windVal.textContent = state.isOutdoor ? `${state.windMph} mph` : "0 mph";
    els.scoreVal.textContent =
      state.scoreDiff > 0
        ? `+${state.scoreDiff} pts`
        : state.scoreDiff < 0
          ? `${state.scoreDiff} pts`
          : "Tied";
    els.clockVal.textContent = formatClock(state.gsr);
    els.spreadVal.textContent =
      state.spread > 0
        ? `Favored by ${state.spread.toFixed(1)}`
        : state.spread < 0
          ? `Dog by ${Math.abs(state.spread).toFixed(1)}`
          : "Pick'em";
    if (els.totalVal) els.totalVal.textContent = `${state.totalLine.toFixed(1)} pts`;

    els.outEwpa.textContent = fmtSigned(res.ewpaMean, 1, "%");
    els.outEwpa.classList.toggle("text-sage", res.ewpaMean >= 0);
    els.outEwpa.classList.toggle("text-amber", res.ewpaMean < 0);

    els.outEwpaCi.textContent = `Likely range: ${fmtSigned(res.ewpaP05, 1, "%")} to ${fmtSigned(res.ewpaP95, 1, "%")}`;
    els.outRec.textContent = res.recommended;
    els.outPmake.textContent = `${(res.post.mean * 100).toFixed(1)}%`;
    els.outPmakeCi.textContent = `Likely range: ${(res.post.p05 * 100).toFixed(0)}%–${(res.post.p95 * 100).toFixed(0)}%`;

    els.outBreakeven.textContent = `${(res.breakevenActive * 100).toFixed(1)}%`;
    els.outToCost.textContent = state.burnedTimeout
      ? `Costs −${res.timeoutCostPct.toFixed(2)}% win chance (${res.closeFinishPct.toFixed(0)}% chance game is still close late).`
      : `Keeping your timeout preserves +${res.timeoutCostPct.toFixed(2)}% win chance (${res.closeFinishPct.toFixed(0)}% close-finish chance).`;

    const penDiff = Math.abs(res.weatherPenalty);
    els.outDomeEq.textContent =
      penDiff < 0.3
        ? "Matches indoor dome distance"
        : `Feels like ${res.domeEquiv.toFixed(1)} yds indoors`;

    const rhoPct = ((res.post.rho - STANDARD_DOME_AIR_DENSITY) / STANDARD_DOME_AIR_DENSITY) * 100;
    const rhoWord =
      Math.abs(rhoPct) < 1
        ? "same density as"
        : rhoPct > 0
          ? `+${rhoPct.toFixed(1)}% denser than`
          : `${Math.abs(rhoPct).toFixed(1)}% thinner than`;
    els.outAirDensity.textContent = state.isOutdoor
      ? `Air is ${rhoWord} a 70°F dome (${res.post.rho.toFixed(3)} kg/m³) · ${res.post.crosswind.toFixed(1)} mph crosswind`
      : `Controlled indoor dome air (70°F, 0 mph wind, ${res.post.rho.toFixed(3)} kg/m³)`;

    const activePunt = state.burnedTimeout ? res.puntDelay.ewp : res.puntNow.ewp;
    els.outPuntWp.textContent = `${(activePunt * 100).toFixed(1)}% win`;
    els.outKickWp.textContent = `${(res.ewpKickMean * 100).toFixed(1)}% win`;
    els.outGoWp.textContent = `${(res.ewpGo * 100).toFixed(1)}% win`;

    const puntWins = res.recommended === "Punt" || res.recommended === "Delay + Punt";
    els.cardPunt.classList.toggle("lab-option-winner", puntWins);
    els.cardKick.classList.toggle("lab-option-winner", res.recommended === "Kick FG");
    els.cardGo.classList.toggle("lab-option-winner", res.recommended === "Go For It");

    renderNarrative(els.outNarrative, state, res);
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

  syncControls();
  render();

  if (typeof ResizeObserver !== "undefined") {
    let lastW = Math.round(els.svg.getBoundingClientRect().width);
    const ro = new ResizeObserver(() => {
      const nextW = Math.round(els.svg.getBoundingClientRect().width);
      if (Math.abs(nextW - lastW) >= 8) {
        lastW = nextW;
        renderEwpaChart(els.svg, state, currentKicker());
      }
    });
    ro.observe(els.svg);
  }
}

initLab();
