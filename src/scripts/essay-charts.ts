import { mountDesignContrastChart, mountDesignSvgScalingChart } from "./essay-charts/design-charts";
import { mountEconTaxChart } from "./essay-charts/econ-charts";
import { mountNflLambeauChart } from "./essay-charts/nfl-lambeau-chart";
import { mountNflCoachChart, mountNflDistanceChart } from "./essay-charts/nfl-season-charts";

type ChartMounter = (figure: HTMLElement, svg: SVGSVGElement) => void;

const REGISTRY: Record<string, ChartMounter> = {
  "nfl-lambeau-gap": mountNflLambeauChart,
  "nfl-distance-gap": mountNflDistanceChart,
  "nfl-coach-leaderboard": mountNflCoachChart,
  "design-wcag-contrast": mountDesignContrastChart,
  "design-svg-scaling": mountDesignSvgScalingChart,
  "econ-tax-asymmetry": mountEconTaxChart,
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
