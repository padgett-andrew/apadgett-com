import { evaluateState, type KickerProfile, type LabState } from "./model";

export function formatClock(gsr: number): string {
  const qtr = gsr > 900 ? "Q3" : "Q4";
  const rem = gsr > 900 ? gsr - 900 : gsr;
  const m = Math.floor(rem / 60);
  const s = Math.floor(rem % 60);
  return `${qtr} ${m}:${s.toString().padStart(2, "0")}`;
}

export function fmtSigned(val: number, digits = 2, suffix = "%"): string {
  const sign = val >= 0 ? "+" : "−";
  return `${sign}${Math.abs(val).toFixed(digits)}${suffix}`;
}

export function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function renderEwpaChart(
  svg: SVGSVGElement,
  state: LabState,
  kicker: KickerProfile
): void {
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
      {
        ...state,
        kickDistance: d,
        isOutdoor: false,
        tempF: 70,
        windMph: 0,
        elevationFt: 10,
        burnedTimeout: false,
      },
      kicker
    )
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
      })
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

  const y0 = yScale(0);
  svg.appendChild(
    svgEl("line", {
      x1: padL,
      y1: y0.toFixed(1),
      x2: W - padR,
      y2: y0.toFixed(1),
      class: "lab-zero-line",
    })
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

  const upper = curPts.map((p, i) => `${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaP95).toFixed(1)}`);
  const lower = curPts
    .map((p, i) => `${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaP05).toFixed(1)}`)
    .reverse();
  svg.appendChild(
    svgEl("polygon", {
      points: [...upper, ...lower].join(" "),
      class: "lab-ci-band",
    })
  );

  const domePath = domePts
    .map(
      (p, i) => `${i === 0 ? "M" : "L"}${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaMean).toFixed(1)}`
    )
    .join(" ");
  svg.appendChild(svgEl("path", { d: domePath, class: "lab-dome-curve" }));

  const curPath = curPts
    .map(
      (p, i) => `${i === 0 ? "M" : "L"}${xScale(dists[i]).toFixed(1)},${yScale(p.ewpaMean).toFixed(1)}`
    )
    .join(" ");
  svg.appendChild(svgEl("path", { d: curPath, class: "lab-active-curve" }));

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
    })
  );
  svg.appendChild(
    svgEl("circle", {
      cx: mx.toFixed(1),
      cy: my.toFixed(1),
      r: 6.5,
      class: curEval.ewpaMean >= 0 ? "lab-marker-pos" : "lab-marker-neg",
    })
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
