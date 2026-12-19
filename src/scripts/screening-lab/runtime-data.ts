import fullScreeningData from "../../data/decision-lab-screening.json";

export interface ScreeningRuntimePreset {
  readonly id: string;
  readonly short_name: string;
  readonly cost_unit: string;
  readonly cost_unit_detail: string;
  readonly test2_label: string;
  readonly parameters: (typeof fullScreeningData.presets)[number]["parameters"];
}

/**
 * Slim client runtime payload for Study 02 (Screening Thresholds).
 * During `astro build`, `astro.config.mjs` replaces this module with the
 * pre-sliced ~2.9 KB preset array instead of bundling the full 43 KB JSON.
 */
export const SCREENING_RUNTIME_PRESETS: readonly ScreeningRuntimePreset[] =
  fullScreeningData.presets.map((preset) => ({
    id: preset.id,
    short_name: preset.short_name,
    cost_unit: preset.cost_unit,
    cost_unit_detail: preset.cost_unit_detail,
    test2_label: preset.test2_label,
    parameters: preset.parameters,
  }));
