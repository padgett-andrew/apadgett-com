import type { MortalityAnchors } from "@apadgett/decision-engine";
import fullSpiaData from "../../data/decision-lab-spia.json";

export interface SpiaRuntimePreset {
  readonly id: string;
  readonly short_name: string;
  readonly parameters: (typeof fullSpiaData.presets)[number]["parameters"];
}

export interface SpiaRuntimePayload {
  readonly mortality_table_anchors: MortalityAnchors;
  readonly presets: readonly SpiaRuntimePreset[];
}

/**
 * Slim client runtime payload for Should I Buy an Annuity?.
 * During `astro build`, `astro.config.mjs` replaces this module with the
 * pre-sliced ~3 KB payload instead of bundling the full JSON.
 */
export const SPIA_RUNTIME_DATA: SpiaRuntimePayload = {
  mortality_table_anchors: fullSpiaData.meta.mortality_table_anchors,
  presets: fullSpiaData.presets.map((preset) => ({
    id: preset.id,
    short_name: preset.short_name,
    parameters: preset.parameters,
  })),
};
