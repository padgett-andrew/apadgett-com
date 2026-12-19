type ChartMounter = (figure: HTMLElement, svg: SVGSVGElement) => void;
type ChartLoader = () => Promise<ChartMounter>;

const REGISTRY: Record<string, ChartLoader> = {
  "nfl-lambeau-gap": () =>
    import("./essay-charts/nfl-lambeau-chart").then((m) => m.mountNflLambeauChart),
  "nfl-distance-gap": () =>
    import("./essay-charts/nfl-season-charts").then((m) => m.mountNflDistanceChart),
  "nfl-coach-leaderboard": () =>
    import("./essay-charts/nfl-season-charts").then((m) => m.mountNflCoachChart),
  "econ-tax-asymmetry": () => import("./essay-charts/econ-charts").then((m) => m.mountEconTaxChart),
  "agent-governance-ceiling": () =>
    import("./essay-charts/governance-chart").then((m) => m.mountGovernanceCeilingChart),
};

function initEssayCharts(): void {
  const figures = document.querySelectorAll<HTMLElement>("[data-essay-chart]");
  for (const figure of figures) {
    const id = figure.dataset.essayChart;
    if (!id || figure.dataset.essayChartMounted === "true") continue;
    const svg = figure.querySelector<SVGSVGElement>("svg");
    const load = REGISTRY[id];
    if (!svg || !load) continue;
    figure.dataset.essayChartMounted = "true";
    void load().then((mount) => mount(figure, svg));
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEssayCharts, { once: true });
} else {
  initEssayCharts();
}
