import labData from "../data/sports-decision-lab.json";

const STANDARD_DOME_AIR_DENSITY = labData.meta.standard_dome_air_density;
const R_DRY = 287.058;
const R_VAPOR = 461.495;

interface KickerProfile {
  id: string;
  name: string;
  team: string;
  attempts: number;
  attempts_50plus: number;
  theta_mean: number;
  theta_sd: number;
  fg_oe_50yd_pct: number;
  note: string;
}

interface LabState {
  kickDistance: number;
  isOutdoor: boolean;
  tempF: number;
  windMph: number;
  windAngleDeg: number; // 0 = pure axial, 50 = Lambeau SW diagonal, 90 = pure crosswind
  elevationFt: number;
  scoreDiff: number;
  gsr: number; // game seconds remaining (60..1800 in 2nd half)
  spread: number; // posteam spread (negative = underdog)
  totalLine: number; // Vegas game total (O/U)
  timeoutsBefore: number;
  burnedTimeout: boolean;
  kickerId: string;
  ydstogo: number;
}

function expit(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

function computeAirDensity(tempF: number, elevationFt: number, isOutdoor: boolean): number {
  const effTemp = isOutdoor ? tempF : 70;
  const tempC = ((effTemp - 32) * 5) / 9;
  const tempK = tempC + 273.15;
  const slpPa = 29.92 * 3386.389;
  const elevM = Math.max(0, elevationFt) * 0.3048;
  const pStation = slpPa * (1 - 2.25577e-5 * elevM) ** 5.25588;
  const eSat = 610.94 * Math.exp((17.625 * tempC) / (tempC + 243.04));
  const pVapor = (isOutdoor ? 0.55 : 0.45) * eSat;
  const pDry = Math.max(1000, pStation - pVapor);
  return pDry / (R_DRY * tempK) + pVapor / (R_VAPOR * tempK);
}

function buildKickFeatures(
  dist: number,
  isOutdoor: boolean,
  tempF: number,
  windMph: number,
  windAngleDeg: number,
  elevationFt: number,
): { x: number[]; rho: number; crosswind: number; axial: number } {
  const effTemp = isOutdoor ? tempF : 70;
  const effWind = isOutdoor ? windMph : 0;
  const rho = computeAirDensity(effTemp, elevationFt, isOutdoor);
  const rad = (windAngleDeg * Math.PI) / 180;
  const crosswind = isOutdoor ? Math.abs(effWind * Math.sin(rad)) : 0;
  const axial = isOutdoor ? Math.abs(effWind * Math.cos(rad)) : 0;

  const distC = dist - 50;
  const distLongHinge = Math.max(0, dist - 52);
  const seasonC = 2026 - 2021;
  const outdoorNum = isOutdoor ? 1 : 0;
  const airDensityDelta = (rho - STANDARD_DOME_AIR_DENSITY) * 10;
  const coldBallStiffness = (outdoorNum * Math.max(0, 45 - effTemp)) / 10;

  return {
    x: [
      1,
      distC,
      distLongHinge,
      seasonC,
      outdoorNum,
      airDensityDelta,
      coldBallStiffness,
      crosswind,
      axial,
      0,
    ],
    rho,
    crosswind,
    axial,
  };
}

function predictKickPosterior(
  dist: number,
  isOutdoor: boolean,
  tempF: number,
  windMph: number,
  windAngleDeg: number,
  elevationFt: number,
  kicker: KickerProfile,
): { mean: number; p05: number; p95: number; etaMean: number; rho: number; crosswind: number; axial: number } {
  const { x, rho, crosswind, axial } = buildKickFeatures(
    dist,
    isOutdoor,
    tempF,
    windMph,
    windAngleDeg,
    elevationFt,
  );
  const beta = labData.interactive.kick_beta;
  const cov = labData.interactive.kick_cov_fixed;

  let etaFixed = 0;
  for (let i = 0; i < beta.length; i++) etaFixed += x[i] * beta[i];

  let fixedVar = 0;
  for (let i = 0; i < x.length; i++) {
    for (let j = 0; j < x.length; j++) {
      fixedVar += x[i] * cov[i][j] * x[j];
    }
  }

  const etaMean = etaFixed + kicker.theta_mean;
  const etaVar = Math.max(1e-8, fixedVar + kicker.theta_sd * kicker.theta_sd);
  const etaSd = Math.sqrt(etaVar);

  // Gauss-Hermite-like 15-point normal quadrature for exact posterior mean of expit(N(mu, sd^2))
  const zs = [-2.5, -2.0, -1.645, -1.25, -0.9, -0.55, -0.25, 0, 0.25, 0.55, 0.9, 1.25, 1.645, 2.0, 2.5];
  let wSum = 0;
  let pSum = 0;
  for (const z of zs) {
    const w = Math.exp(-0.5 * z * z);
    wSum += w;
    pSum += w * expit(etaMean + z * etaSd);
  }

  return {
    mean: pSum / wSum,
    p05: expit(etaMean - 1.645 * etaSd),
    p95: expit(etaMean + 1.645 * etaSd),
    etaMean: etaFixed,
    rho,
    crosswind,
    axial,
  };
}

function domeEquivalentDistance(targetEtaFixed: number): number {
  const beta = labData.interactive.kick_beta;
  let bestD = 59;
  let bestErr = Number.POSITIVE_INFINITY;
  for (let d = 30; d <= 75; d += 0.1) {
    const { x } = buildKickFeatures(d, false, 70, 0, 0, 10);
    let eta = 0;
    for (let i = 0; i < beta.length; i++) eta += x[i] * beta[i];
    const err = Math.abs(eta - targetEtaFixed);
    if (err < bestErr) {
      bestErr = err;
      bestD = d;
    }
  }
  return bestD;
}

function predictWp(
  scoreDiff: number,
  gsr: number,
  yardline100: number,
  posteamSpread: number,
  posteamTo: number,
  defteamTo: number,
  down = 1,
  ydstogo = 10,
  totalLine = 45,
): number {
  const b = labData.interactive.wp_beta;
  const tFrac = Math.max(0.002, Math.min(1, gsr / 3600));
  const hsr = gsr > 1800 ? gsr - 1800 : gsr;
  const scoreTimeScaled = scoreDiff / Math.sqrt(gsr + 45);
  const spreadTimeScaled = posteamSpread * Math.sqrt(tFrac);
  const fieldPosAdv = (50 - yardline100) / 50;
  const downPenalty = (down - 1) * (1 - 0.3 * (yardline100 / 100));
  const ydstogoPenalty = Math.log1p(Math.max(1, Math.min(30, ydstogo))) * (down >= 2 ? 1 : 0);

  const secondHalf = gsr <= 1800 ? 1 : 0;
  const closeness = Math.exp(-((Math.abs(scoreDiff) / 11.5) ** 1.5));
  const halfWeight = secondHalf * (0.45 + 0.55 * Math.exp(-gsr / 600));
  const toDiff =
    (Math.sqrt(Math.max(0, Math.min(3, posteamTo))) -
      Math.sqrt(Math.max(0, Math.min(3, defteamTo)))) *
    closeness *
    halfWeight;
  const lateQ4 = gsr <= 300 ? 1 : 0;
  const lateBonus =
    Math.sqrt(Math.max(0, Math.min(3, posteamTo))) *
    Math.exp(-((Math.abs(scoreDiff) / 7.5) ** 1.5)) *
    lateQ4;

  const scoringZoneFp = Math.max(0, fieldPosAdv);
  const scoringZoneFpSq = scoringZoneFp * scoringZoneFp;
  const fieldPosLateQ4 = fieldPosAdv * Math.exp(-gsr / 450);
  const twoMinScoringFp = (hsr <= 120 ? 1 : 0) * scoringZoneFp;
  const scoreTotalInteraction = scoreTimeScaled * ((totalLine - 45) / 10);

  const x = [
    1,
    scoreTimeScaled,
    scoreDiff / 10,
    spreadTimeScaled,
    fieldPosAdv,
    downPenalty,
    ydstogoPenalty,
    toDiff,
    lateBonus,
    scoringZoneFpSq,
    fieldPosLateQ4,
    twoMinScoringFp,
    scoreTotalInteraction,
  ];
  let eta = 0;
  for (let i = 0; i < b.length; i++) eta += x[i] * b[i];
  return expit(eta);
}

function closeFinishProb(scoreDiff: number, gsr: number, posteamSpread: number): number {
  if (gsr > 1800) return 0;
  if (gsr <= 240) {
    return Math.abs(scoreDiff) <= 8 ? 1 : Math.exp(-((Math.abs(scoreDiff) - 8) / 5));
  }
  const leadSign = scoreDiff > 0 ? 1 : scoreDiff < 0 ? -1 : 0;
  const leaderSpread = leadSign * posteamSpread;
  const b = labData.interactive.close_finish_beta;
  const x = [
    1,
    Math.abs(scoreDiff),
    gsr / 1800,
    Math.abs(scoreDiff) / Math.sqrt(Math.max(60, gsr - 200)),
    leaderSpread / 10,
  ];
  let eta = 0;
  for (let i = 0; i < b.length; i++) eta += x[i] * b[i];
  return expit(eta);
}

function timeoutOptionValue(
  scoreDiff: number,
  gsr: number,
  posteamSpread: number,
  timeoutsBefore: number,
): number {
  if (timeoutsBefore <= 0 || gsr > 1800) return 0;
  const pClose = closeFinishProb(scoreDiff, gsr, posteamSpread);
  const mult = timeoutsBefore === 3 ? 0.78 : timeoutsBefore === 2 ? 1.0 : 1.28;
  return pClose * labData.interactive.late_to_value_wp * mult;
}

function expectedPuntWp(
  yardline100: number,
  scoreDiff: number,
  gsr: number,
  spread: number,
  offTo: number,
  defTo: number,
  totalLine = 45,
): { ewp: number; medianOppOwn: number; tbPct: number } {
  const clamped = Math.max(30, Math.min(60, Math.round(yardline100)));
  const lookup = labData.interactive.punt_lookup as Record<
    string,
    { opp_yl100_quantiles: number[]; median_opp_own: number; tb_pct: number }
  >;
  const entry = lookup[String(clamped)] ?? lookup["41"];
  let sumOpp = 0;
  for (const oppYl of entry.opp_yl100_quantiles) {
    sumOpp += predictWp(-scoreDiff, Math.max(5, gsr - 6), oppYl, -spread, defTo, offTo, 1, 10, totalLine);
  }
  return {
    ewp: 1 - sumOpp / entry.opp_yl100_quantiles.length,
    medianOppOwn: entry.median_opp_own,
    tbPct: entry.tb_pct,
  };
}

function evaluateState(state: LabState, kicker: KickerProfile) {
  const yardline100 = Math.max(22, Math.min(55, state.kickDistance - 18));
  const post = predictKickPosterior(
    state.kickDistance,
    state.isOutdoor,
    state.tempF,
    state.windMph,
    state.windAngleDeg,
    state.elevationFt,
    kicker,
  );
  const domeEquiv = domeEquivalentDistance(post.etaMean);

  const defTo = 3;
  const wpMakeKeep =
    1 -
    predictWp(
      -(state.scoreDiff + 3),
      Math.max(5, state.gsr - 5),
      70,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine,
    );
  const toCostMake = timeoutOptionValue(state.scoreDiff + 3, Math.max(5, state.gsr - 5), state.spread, state.timeoutsBefore);
  const wpMakeBurn = Math.max(0, wpMakeKeep - toCostMake);

  const spotFromOwn = Math.max(20, 100 - (yardline100 + 8));
  const oppYlOnMiss = 100 - spotFromOwn;
  const wpMissKeep =
    1 -
    predictWp(
      -state.scoreDiff,
      Math.max(5, state.gsr - 5),
      oppYlOnMiss,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine,
    );
  const toCostMiss = timeoutOptionValue(state.scoreDiff, state.gsr, state.spread, state.timeoutsBefore);
  const wpMissBurn = Math.max(0, wpMissKeep - toCostMiss);

  const puntNow = expectedPuntWp(
    yardline100,
    state.scoreDiff,
    state.gsr,
    state.spread,
    state.timeoutsBefore,
    defTo,
    state.totalLine,
  );
  const puntDelay = expectedPuntWp(
    Math.min(60, yardline100 + 5),
    state.scoreDiff,
    state.gsr,
    state.spread,
    state.timeoutsBefore,
    defTo,
    state.totalLine,
  );

  // 4th-down go-for-it (Vegas-implied team scoring adjusted)
  const cb = labData.interactive.conv_beta;
  const impliedPosPts = 0.5 * (state.totalLine + state.spread);
  const pConv = expit(
    cb[0] +
      cb[1] * state.ydstogo +
      cb[2] * Math.log1p(state.ydstogo) +
      cb[3] * (yardline100 / 100) +
      (cb[4] ?? 0) * ((impliedPosPts - 22.5) / 5),
  );
  const wpConv = predictWp(
    state.scoreDiff,
    Math.max(5, state.gsr - 6),
    Math.max(1, yardline100 - state.ydstogo - 3),
    state.spread,
    state.timeoutsBefore,
    defTo,
    1,
    10,
    state.totalLine,
  );
  const wpFail =
    1 -
    predictWp(
      -state.scoreDiff,
      Math.max(5, state.gsr - 6),
      100 - yardline100,
      -state.spread,
      defTo,
      state.timeoutsBefore,
      1,
      10,
      state.totalLine,
    );
  const ewpGo = pConv * wpConv + (1 - pConv) * wpFail;

  const wpMake = state.burnedTimeout ? wpMakeBurn : wpMakeKeep;
  const wpMiss = state.burnedTimeout ? wpMissBurn : wpMissKeep;
  const baselinePunt = state.burnedTimeout ? puntDelay.ewp : puntNow.ewp;

  const ewpKickMean = post.mean * wpMake + (1 - post.mean) * wpMiss;
  const ewpKickP05 = post.p05 * wpMake + (1 - post.p05) * wpMiss;
  const ewpKickP95 = post.p95 * wpMake + (1 - post.p95) * wpMiss;

  const ewpKickKeep = post.mean * wpMakeKeep + (1 - post.mean) * wpMissKeep;
  const ewpKickBurn = post.mean * wpMakeBurn + (1 - post.mean) * wpMissBurn;
  const timeoutCost = Math.max(0, ewpKickKeep - ewpKickBurn);

  const breakevenKeep = Math.max(0, Math.min(1, (puntNow.ewp - wpMissKeep) / Math.max(1e-6, wpMakeKeep - wpMissKeep)));
  const breakevenBurn = Math.max(0, Math.min(1, (puntDelay.ewp - wpMissBurn) / Math.max(1e-6, wpMakeBurn - wpMissBurn)));

  const ewpaMean = (ewpKickMean - baselinePunt) * 100;
  const ewpaP05 = (ewpKickP05 - baselinePunt) * 100;
  const ewpaP95 = (ewpKickP95 - baselinePunt) * 100;

  let recommended = "Punt";
  let bestEwp = baselinePunt;
  if (state.burnedTimeout) recommended = "Delay + Punt";
  if (ewpKickMean > bestEwp) {
    bestEwp = ewpKickMean;
    recommended = "Kick FG";
  }
  if (ewpGo > bestEwp) {
    recommended = "Go For It";
  }

  return {
    yardline100,
    post,
    domeEquiv,
    weatherPenalty: domeEquiv - state.kickDistance,
    ewpKickMean,
    ewpaMean,
    ewpaP05,
    ewpaP95,
    puntNow,
    puntDelay,
    ewpGo,
    pConv,
    wpMake,
    wpMiss,
    breakevenActive: state.burnedTimeout ? breakevenBurn : breakevenKeep,
    breakevenKeep,
    breakevenBurn,
    timeoutCostPct: timeoutCost * 100,
    closeFinishPct: closeFinishProb(state.scoreDiff, state.gsr, state.spread) * 100,
    recommended,
  };
}

function formatClock(gsr: number): string {
  const qtr = gsr > 900 ? "Q3" : "Q4";
  const rem = gsr > 900 ? gsr - 900 : gsr;
  const m = Math.floor(rem / 60);
  const s = Math.floor(rem % 60);
  return `${qtr} ${m}:${s.toString().padStart(2, "0")}`;
}

function fmtSigned(val: number, digits = 2, suffix = "%"): string {
  const sign = val >= 0 ? "+" : "−";
  return `${sign}${Math.abs(val).toFixed(digits)}${suffix}`;
}

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function renderEwpaChart(svg: SVGSVGElement, state: LabState, kicker: KickerProfile): void {
  // Match viewBox width 1:1 to rendered container width so text stays true 12px CSS pixels on mobile
  const measuredW = Math.round(svg.getBoundingClientRect().width);
  const W = measuredW >= 240 ? Math.min(680, measuredW) : 340;
  const isCompact = W < 440;
  const H = isCompact ? 245 : 275;
  const padL = isCompact ? 46 : 52;
  const padR = isCompact ? 14 : 22;
  const padT = 24;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  const dists: number[] = [];
  for (let d = 44; d <= 66; d++) dists.push(d);

  const curPts = dists.map((d) => evaluateState({ ...state, kickDistance: d }, kicker));
  const domePts = dists.map((d) =>
    evaluateState(
      { ...state, kickDistance: d, isOutdoor: false, tempF: 70, windMph: 0, elevationFt: 10, burnedTimeout: false },
      kicker,
    ),
  );

  const allY = [
    ...curPts.flatMap((p) => [p.ewpaP05, p.ewpaP95]),
    ...domePts.map((p) => p.ewpaMean),
    -2.5,
    2.5,
  ];
  const minY = Math.floor(Math.min(...allY) - 0.5);
  const maxY = Math.ceil(Math.max(...allY) + 0.5);

  const xScale = (d: number) => padL + ((d - 44) / (66 - 44)) * plotW;
  const yScale = (y: number) => padT + ((maxY - y) / Math.max(0.5, maxY - minY)) * plotH;

  while (svg.firstChild) svg.removeChild(svg.firstChild);

  // Subtle grid lines
  const yTicks = 4;
  for (let i = 0; i <= yTicks; i++) {
    const val = minY + ((maxY - minY) * i) / yTicks;
    const y = yScale(val);
    svg.appendChild(
      svgEl("line", {
        x1: padL,
        y1: y.toFixed(1),
        x2: W - padR,
        y2: y.toFixed(1),
        class: "lab-grid-line",
      }),
    );
    const lbl = svgEl("text", {
      x: padL - 7,
      y: (y + 4).toFixed(1),
      "text-anchor": "end",
      class: "lab-axis-label",
    });
    lbl.textContent = `${val >= 0 ? "+" : "−"}${Math.abs(val).toFixed(0)}%`;
    svg.appendChild(lbl);
  }

  const xTickDists = isCompact ? [45, 52, 59, 65] : [45, 50, 55, 59, 65];
  for (const d of xTickDists) {
    const x = xScale(d);
    const lbl = svgEl("text", {
      x: x.toFixed(1),
      y: H - 8,
      "text-anchor": "middle",
      class: d === state.kickDistance ? "lab-axis-label lab-axis-highlight" : "lab-axis-label",
    });
    lbl.textContent = `${d} yd`;
    svg.appendChild(lbl);
  }

  // Zero line (Kick vs Punt breakeven) + clear zone labels
  const y0 = yScale(0);
  svg.appendChild(
    svgEl("line", {
      x1: padL,
      y1: y0.toFixed(1),
      x2: W - padR,
      y2: y0.toFixed(1),
      class: "lab-zero-line",
    }),
  );

  const posLbl = svgEl("text", {
    x: W - padR - 2,
    y: (padT + 12).toFixed(1),
    "text-anchor": "end",
    class: "lab-zone-pos",
  });
  posLbl.textContent = isCompact ? "↑ Kicking helps" : "↑ Kicking helps win chance";
  svg.appendChild(posLbl);

  const negLbl = svgEl("text", {
    x: (padL + 6).toFixed(1),
    y: (H - padB - 8).toFixed(1),
    "text-anchor": "start",
    class: "lab-zone-neg",
  });
  negLbl.textContent = "↓ Punting is better";
  svg.appendChild(negLbl);

  // 90% Posterior Credible Band polygon
  const upper = curPts.map((p, i) => `${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaP95).toFixed(1)}`);
  const lower = curPts
    .map((p, i) => `${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaP05).toFixed(1)}`)
    .reverse();
  svg.appendChild(
    svgEl("polygon", {
      points: [...upper, ...lower].join(" "),
      class: "lab-ci-band",
    }),
  );

  // 70F Dome reference curve
  const domePath = domePts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaMean).toFixed(1)}`)
    .join(" ");
  svg.appendChild(svgEl("path", { d: domePath, class: "lab-dome-curve" }));

  // Current scenario curve
  const curPath = curPts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaMean).toFixed(1)}`)
    .join(" ");
  svg.appendChild(svgEl("path", { d: curPath, class: "lab-active-curve" }));

  // Active kick marker + crisp inline callout
  const clampedD = Math.max(44, Math.min(66, state.kickDistance));
  const curEval = evaluateState(state, kicker);
  const mx = xScale(clampedD);
  const my = yScale(curEval.ewpaMean);

  svg.appendChild(
    svgEl("line", {
      x1: mx.toFixed(1),
      y1: padT,
      x2: mx.toFixed(1),
      y2: H - padB,
      class: "lab-marker-line",
    }),
  );
  svg.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: my.toFixed(1),
      r: 6.5,
      class: curEval.ewpaMean >= 0 ? "lab-marker-pos" : "lab-marker-neg",
    }),
  );

  const placeLeft = clampedD >= 54;
  const callout = svgEl("text", {
    x: (placeLeft ? mx - 10 : mx + 10).toFixed(1),
    y: Math.max(padT + 26, Math.min(H - padB - 24, my - 11)).toFixed(1),
    "text-anchor": placeLeft ? "end" : "start",
    class: "lab-axis-label lab-axis-highlight",
  });
  callout.textContent = `${state.kickDistance} yd · ${fmtSigned(curEval.ewpaMean, 1, "%")}`;
  svg.appendChild(callout);
}

function initLab(): void {
  const root = document.getElementById("sports-decision-lab");
  if (!root) return;

  const kickers = labData.interactive.kickers as KickerProfile[];
  const smack = kickers.find((k) => k.name.includes("Smack")) ?? kickers[0];

  const state: LabState = {
    kickDistance: 59,
    isOutdoor: true,
    tempF: 30,
    windMph: 9,
    windAngleDeg: 50,
    elevationFt: 640,
    scoreDiff: 10,
    gsr: 1100,
    spread: -2.5,
    totalLine: 51.5,
    timeoutsBefore: 3,
    burnedTimeout: true,
    kickerId: smack.id,
    ydstogo: 11,
  };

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
      state.scoreDiff > 0 ? `+${state.scoreDiff} pts` : state.scoreDiff < 0 ? `${state.scoreDiff} pts` : "Tied";
    els.clockVal.textContent = formatClock(state.gsr);
    els.spreadVal.textContent =
      state.spread > 0 ? `Favored by ${state.spread.toFixed(1)}` : state.spread < 0 ? `Dog by ${Math.abs(state.spread).toFixed(1)}` : "Pick'em";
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
    const rhoWord = Math.abs(rhoPct) < 1 ? "same density as" : rhoPct > 0 ? `+${rhoPct.toFixed(1)}% denser than` : `${Math.abs(rhoPct).toFixed(1)}% thinner than`;
    els.outAirDensity.textContent = state.isOutdoor
      ? `Air is ${rhoWord} a 70°F dome (${res.post.rho.toFixed(3)} kg/m³) · ${res.post.crosswind.toFixed(1)} mph crosswind`
      : `Controlled indoor dome air (70°F, 0 mph wind, ${res.post.rho.toFixed(3)} kg/m³)`;

    const activePunt = state.burnedTimeout ? res.puntDelay.ewp : res.puntNow.ewp;
    els.outPuntWp.textContent = `${(activePunt * 100).toFixed(1)}% win`;
    els.outKickWp.textContent = `${(res.ewpKickMean * 100).toFixed(1)}% win`;
    els.outGoWp.textContent = `${(res.ewpGo * 100).toFixed(1)}% win`;

    // Highlight winning option card
    const puntWins = res.recommended === "Punt" || res.recommended === "Delay + Punt";
    els.cardPunt.classList.toggle("lab-option-winner", puntWins);
    els.cardKick.classList.toggle("lab-option-winner", res.recommended === "Kick FG");
    els.cardGo.classList.toggle("lab-option-winner", res.recommended === "Go For It");

    // Plain-English live summary banner (safe DOM construction)
    while (els.outNarrative.firstChild) els.outNarrative.removeChild(els.outNarrative.firstChild);
    const addText = (t: string) => els.outNarrative.appendChild(document.createTextNode(t));
    const addStrong = (t: string, cls = "text-text") => {
      const s = document.createElement("strong");
      s.className = `num font-semibold ${cls}`;
      s.textContent = t;
      els.outNarrative.appendChild(s);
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

    renderEwpaChart(els.svg, state, kicker);
  }

  // Event bindings (manual edits clear preset highlight)
  els.dist.addEventListener("input", () => {
    state.kickDistance = Number(els.dist.value);
    setActivePreset(null);
    render();
  });
  els.env.addEventListener("change", () => {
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
    setActivePreset(null);
    syncControls();
    render();
  });
  els.temp.addEventListener("input", () => {
    state.tempF = Number(els.temp.value);
    setActivePreset(null);
    render();
  });
  els.wind.addEventListener("input", () => {
    state.windMph = Number(els.wind.value);
    setActivePreset(null);
    render();
  });
  els.windAngle.addEventListener("change", () => {
    state.windAngleDeg = Number(els.windAngle.value);
    setActivePreset(null);
    render();
  });
  els.score.addEventListener("input", () => {
    state.scoreDiff = Number(els.score.value);
    setActivePreset(null);
    render();
  });
  els.clock.addEventListener("input", () => {
    state.gsr = Number(els.clock.value);
    setActivePreset(null);
    render();
  });
  els.spread.addEventListener("input", () => {
    state.spread = Number(els.spread.value);
    setActivePreset(null);
    render();
  });
  els.total?.addEventListener("input", () => {
    state.totalLine = Number(els.total?.value ?? 45);
    setActivePreset(null);
    render();
  });
  els.kicker.addEventListener("change", () => {
    state.kickerId = els.kicker.value;
    setActivePreset(null);
    render();
  });
  els.burnTo.addEventListener("change", () => {
    state.burnedTimeout = els.burnTo.checked;
    setActivePreset(null);
    render();
  });

  // Preset buttons
  const presets: Record<string, Partial<LabState>> = {
    packers_actual: {
      kickDistance: 59,
      isOutdoor: true,
      tempF: 30,
      windMph: 9,
      windAngleDeg: 50,
      elevationFt: 640,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: 3,
      burnedTimeout: true,
      kickerId: smack.id,
    },
    packers_no_to: {
      kickDistance: 59,
      isOutdoor: true,
      tempF: 30,
      windMph: 9,
      windAngleDeg: 50,
      elevationFt: 640,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: 3,
      burnedTimeout: false,
      kickerId: smack.id,
    },
    packers_dome: {
      kickDistance: 59,
      isOutdoor: false,
      tempF: 70,
      windMph: 0,
      windAngleDeg: 0,
      elevationFt: 840,
      scoreDiff: 10,
      gsr: 1100,
      spread: -2.5,
      totalLine: 51.5,
      ydstogo: 11,
      timeoutsBefore: 3,
      burnedTimeout: false,
      kickerId: smack.id,
    },
    mile_high: {
      kickDistance: 59,
      isOutdoor: true,
      tempF: 55,
      windMph: 5,
      windAngleDeg: 45,
      elevationFt: 5280,
      scoreDiff: 3,
      gsr: 600,
      spread: 0,
      totalLine: 45.0,
      ydstogo: 8,
      timeoutsBefore: 3,
      burnedTimeout: false,
      kickerId: "league_avg",
    },
    q4_nailbiter: {
      kickDistance: 56,
      isOutdoor: true,
      tempF: 28,
      windMph: 14,
      windAngleDeg: 90,
      elevationFt: 640,
      scoreDiff: 3,
      gsr: 240,
      spread: -1.5,
      totalLine: 44.0,
      ydstogo: 8,
      timeoutsBefore: 2,
      burnedTimeout: true,
      kickerId: "league_avg",
    },
  };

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

  // 2026 Season Explorer filter buttons & row "Load" actions
  const filterBtns = root.querySelectorAll<HTMLButtonElement>("[data-explorer-filter]");
  const tableRows = root.querySelectorAll<HTMLTableRowElement>("[data-explorer-row]");
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.explorerFilter ?? "all";
      filterBtns.forEach((b) => b.classList.toggle("lab-chip-active", b === btn));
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
      const play = labData.season_2026_explorer[idx] as (typeof labData.season_2026_explorer)[number] & {
        posteam_spread?: number;
        total_line?: number;
      };
      if (!play) return;
      state.kickDistance = play.kick_distance;
      state.isOutdoor = play.is_outdoor;
      state.tempF = Math.round(play.temp_f);
      state.windMph = Math.round(play.wind_mph);
      state.windAngleDeg = 45;
      state.elevationFt = play.home_team === "DEN" ? 5280 : 640;
      state.scoreDiff = play.score_diff;
      state.gsr = play.qtr === 3 ? 1150 : 480;
      state.spread = typeof play.posteam_spread === "number" ? play.posteam_spread : 0;
      state.totalLine = typeof play.total_line === "number" ? play.total_line : 45.0;
      state.ydstogo = play.ydstogo;
      state.burnedTimeout = play.burned_to;
      const foundKicker = kickers.find((k) => k.name === play.kicker);
      state.kickerId = foundKicker ? foundKicker.id : "league_avg";
      setActivePreset(null);
      syncControls();
      render();
      document.getElementById("lab-simulator")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  syncControls();
  render();

  // Keep SVG chart 1:1 crisp across viewport/orientation changes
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
