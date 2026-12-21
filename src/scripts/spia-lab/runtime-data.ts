import fullSpiaData from "../../data/decision-lab-spia.json";
import type { MortalityAnchors, PayoffCurveData } from "./types";

export interface SpiaRuntimePreset {
  readonly id: string;
  readonly short_name: string;
  readonly parameters: (typeof fullSpiaData.presets)[number]["parameters"];
}

export interface SpiaRuntimePayload {
  readonly mortality_table_anchors: MortalityAnchors;
  readonly presets: readonly SpiaRuntimePreset[];
  readonly payoff_curve: PayoffCurveData;
}

/**
 * Slim client runtime payload for Study 03 (Should I Buy an Annuity?).
 * During `astro build`, `astro.config.mjs` replaces this module with the
 * pre-sliced ~4 KB payload instead of bundling the full ~60 KB JSON.
 */
export const SPIA_RUNTIME_DATA: SpiaRuntimePayload = {
  mortality_table_anchors: fullSpiaData.meta.mortality_table_anchors,
  presets: fullSpiaData.presets.map((preset) => ({
    id: preset.id,
    short_name: preset.short_name,
    parameters: preset.parameters,
  })),
  payoff_curve: fullSpiaData.product_landscape.payoff_curve,
};
