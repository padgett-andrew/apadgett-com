import { mountEconTaxChart } from "./essay-charts/econ-charts";
import { mountGovernanceCeilingChart } from "./essay-charts/governance-chart";
import { mountNflLambeauChart } from "./essay-charts/nfl-lambeau-chart";
import { mountNflCoachChart, mountNflDistanceChart } from "./essay-charts/nfl-season-charts";

type ChartMounter = (figure: HTMLElement, svg: SVGSVGElement) => void;

const REGISTRY: Record<string, ChartMounter> = {
  "nfl-lambeau-gap": mountNflLambeauChart,
  "nfl-distance-gap": mountNflDistanceChart,
  "nfl-coach-leaderboard": mountNflCoachChart,
  "econ-tax-asymmetry": mountEconTaxChart,
  "agent-governance-ceiling": mountGovernanceCeilingChart,
};

function initEssayCharts(): void {
  const figures = document.querySelectorAll<HTMLElement>("[data-essay-chart]");
  for (const figure of figures) {
    const id = figure.dataset.essayChart;
    if (!id || figure.dataset.essayChartMounted === "true") continue;
    const svg = figure.querySelector<SVGSVGElement>("svg");
    const mounter = REGISTRY[id];
    if (!svg || !mounter) continue;
    figure.dataset.essayChartMounted = "true";
    mounter(figure, svg);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEssayCharts, { once: true });
} else {
  initEssayCharts();
}
