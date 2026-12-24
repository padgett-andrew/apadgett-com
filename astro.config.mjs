import fs from "node:fs";
import path from "node:path";
import { satteri } from "@astrojs/markdown-satteri";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

const ROOT_DIR = path.resolve(import.meta.dirname);
const NFL_JSON_PATH = path.join(ROOT_DIR, "src/data/decision-lab-nfl.json");
const SCREENING_JSON_PATH = path.join(ROOT_DIR, "src/data/decision-lab-screening.json");
const SPIA_JSON_PATH = path.join(ROOT_DIR, "src/data/decision-lab-spia.json");

function slimDecisionLabRuntimePlugin() {
  return {
    name: "slim-decision-lab-runtime",
    enforce: "pre",
    load(id) {
      const cleanId = id.split("?")[0].replaceAll("\\", "/");
      if (cleanId.endsWith("/src/scripts/spia-lab/runtime-data.ts")) {
        this.addWatchFile(SPIA_JSON_PATH);
        const full = JSON.parse(fs.readFileSync(SPIA_JSON_PATH, "utf8"));
        const slim = {
          presets: full.presets.map((p) => ({
            id: p.id,
            short_name: p.short_name,
            parameters: p.parameters,
          })),
        };
        return `export const SPIA_RUNTIME_DATA = ${JSON.stringify(slim)};`;
      }
      if (cleanId.endsWith("/src/scripts/screening-lab/runtime-data.ts")) {
        this.addWatchFile(SCREENING_JSON_PATH);
        const full = JSON.parse(fs.readFileSync(SCREENING_JSON_PATH, "utf8"));
        const slim = full.presets.map((p) => ({
          id: p.id,
          short_name: p.short_name,
          cost_unit: p.cost_unit,
          cost_unit_detail: p.cost_unit_detail,
          test2_label: p.test2_label,
          parameters: p.parameters,
        }));
        return `export const SCREENING_RUNTIME_PRESETS = ${JSON.stringify(slim)};`;
      }
      if (cleanId.endsWith("/src/scripts/sports-lab/runtime-data.ts")) {
        this.addWatchFile(NFL_JSON_PATH);
        const full = JSON.parse(fs.readFileSync(NFL_JSON_PATH, "utf8"));
        const slim = {
          meta: {
            seasons: full.meta.seasons,
            standard_dome_air_density: full.meta.standard_dome_air_density,
          },
          interactive: full.interactive,
          kick_calibration_bins: full.validation.kick_calibration_bins,
          season_2026_explorer: full.season_2026_explorer.map((play) => ({
            posteam: play.posteam,
            home_team: play.home_team,
            qtr: play.qtr,
            time: play.time,
            score_diff: play.score_diff,
            posteam_spread: play.posteam_spread,
            total_line: play.total_line,
            yardline_100: play.yardline_100,
            ydstogo: play.ydstogo,
            kick_distance: play.kick_distance,
            kicker: play.kicker,
            is_outdoor: play.is_outdoor,
            temp_f: play.temp_f,
            wind_mph: play.wind_mph,
            wind_angle_deg: play.wind_angle_deg,
            elevation_ft: play.elevation_ft,
            has_precip: play.has_precip,
            timeouts_before: play.timeouts_before,
            defteam_timeouts: play.defteam_timeouts,
            burned_to: play.burned_to,
          })),
        };
        return `export const NFL_RUNTIME_DATA = ${JSON.stringify(slim)};`;
      }
      return null;
    },
  };
}

function wrapTablesPlugin() {
  return {
    name: "wrap-tables",
    element: {
      filter: ["table"],
      visit(node, ctx) {
        ctx.wrapNode(node, {
          type: "element",
          tagName: "div",
          properties: {
            className: ["prose-table-wrap"],
            tabIndex: 0,
            role: "region",
            ariaLabel: "Scrollable data table",
          },
          children: [],
        });
      },
    },
  };
}

export default defineConfig({
  site: "https://apadgett.com",
  output: "static",
  trailingSlash: "never",
  compressHTML: true,
  build: {
    inlineStylesheets: "never",
  },
  markdown: {
    processor: satteri({
      hastPlugins: [wrapTablesPlugin()],
    }),
  },
  vite: {
    plugins: [slimDecisionLabRuntimePlugin(), tailwindcss()],
    optimizeDeps: {
      exclude: [
        "@apadgett/decision-engine",
        "@apadgett/decision-engine/studies",
        "@apadgett/decision-engine/planning",
      ],
    },
    ssr: {
      external: [
        "@apadgett/decision-engine",
        "@apadgett/decision-engine/studies",
        "@apadgett/decision-engine/planning",
      ],
    },
    build: {
      assetsInlineLimit: 0,
      cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4", "ios16.4"],
    },
  },
});
