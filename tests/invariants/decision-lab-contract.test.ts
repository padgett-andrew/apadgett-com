import fs from "node:fs";
import path from "node:path";
import { Ajv2020, type AnySchemaObject } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import nflBundle from "../../src/data/decision-lab-nfl.json";
import screeningBundle from "../../src/data/decision-lab-screening.json";
import spiaBundle from "../../src/data/decision-lab-spia.json";

const rootDir = path.resolve(import.meta.dirname, "..", "..");
const schemasDir = path.join(rootDir, "schemas", "decision-lab");

function createValidator(): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  ajv.addKeyword("x-schema-version");
  ajv.addKeyword("x-study-slug");
  return ajv;
}

function loadSchema(filename: string): AnySchemaObject {
  const raw = fs.readFileSync(path.join(schemasDir, filename), "utf8");
  return JSON.parse(raw) as AnySchemaObject;
}

describe("Decision Lab cross-repo JSON Schema v1 contracts", () => {
  const ajv = createValidator();
  const nflSchema = loadSchema("nfl-fourth-down.v1.schema.json");
  const screeningSchema = loadSchema("screening-thresholds.v1.schema.json");
  const spiaSchema = loadSchema("spia-annuities.v1.schema.json");

  const validateNfl = ajv.compile(nflSchema);
  const validateScreening = ajv.compile(screeningSchema);
  const validateSpia = ajv.compile(spiaSchema);

  it("pins Draft 2020-12 schema metadata for all three Decision Lab studies", () => {
    expect(nflSchema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(nflSchema.$id).toBe(
      "https://apadgett.com/schemas/decision-lab/nfl-fourth-down.v1.schema.json"
    );
    expect(nflSchema["x-schema-version"]).toBe("1.0.0");
    expect(nflSchema["x-study-slug"]).toBe("nfl_fourth_down");

    expect(screeningSchema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(screeningSchema.$id).toBe(
      "https://apadgett.com/schemas/decision-lab/screening-thresholds.v1.schema.json"
    );
    expect(screeningSchema["x-schema-version"]).toBe("1.0.0");
    expect(screeningSchema["x-study-slug"]).toBe("screening_thresholds");

    expect(spiaSchema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(spiaSchema.$id).toBe(
      "https://apadgett.com/schemas/decision-lab/spia-annuities.v1.schema.json"
    );
    expect(spiaSchema["x-schema-version"]).toBe("1.0.0");
    expect(spiaSchema["x-study-slug"]).toBe("spia_annuities");
  });

  it("validates src/data/decision-lab-nfl.json against nfl-fourth-down.v1.schema.json", () => {
    expect(nflBundle.meta.schema_version).toBe("1.0.0");
    const valid = validateNfl(nflBundle);
    expect(valid, ajv.errorsText(validateNfl.errors)).toBe(true);
  });

  it("validates src/data/decision-lab-screening.json against screening-thresholds.v1.schema.json", () => {
    expect(screeningBundle.meta.schema_version).toBe("1.0.0");
    const valid = validateScreening(screeningBundle);
    expect(valid, ajv.errorsText(validateScreening.errors)).toBe(true);
  });

  it("validates src/data/decision-lab-spia.json against spia-annuities.v1.schema.json", () => {
    expect(spiaBundle.meta.schema_version).toBe("1.0.0");
    const valid = validateSpia(spiaBundle);
    expect(valid, ajv.errorsText(validateSpia.errors)).toBe(true);
  });

  it("rejects schema drift (unknown properties or wrong schema_version) in all three contracts", () => {
    const cases = [
      { bundle: nflBundle, validate: validateNfl },
      { bundle: screeningBundle, validate: validateScreening },
      { bundle: spiaBundle, validate: validateSpia },
    ] as const;

    for (const { bundle, validate } of cases) {
      const drifted = structuredClone(bundle) as Record<string, unknown>;
      drifted.unexpected_field = true;
      expect(validate(drifted)).toBe(false);

      const wrongVersion = structuredClone(bundle) as {
        meta: Record<string, unknown>;
      };
      wrongVersion.meta.schema_version = "2.0.0";
      expect(validate(wrongVersion)).toBe(false);
    }
  });

  it("strips unused Decision Lab bundle sections from client JS chunks in dist/_astro", () => {
    const astroDir = path.join(rootDir, "dist", "_astro");
    if (!fs.existsSync(astroDir)) return;
    const jsFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith(".js"));
    const combinedJs = jsFiles
      .map((f) => fs.readFileSync(path.join(astroDir, f), "utf8"))
      .join("\n");

    expect(combinedJs).not.toContain('"prevalence_curves"');
    expect(combinedJs).not.toContain('"binormal_calibration"');
    expect(combinedJs).not.toContain('"rho_attenuation"');
    expect(combinedJs).not.toContain('"coaching_precedent"');
    expect(combinedJs).not.toContain('"smack_50plus_2026"');
    expect(combinedJs).not.toContain('"puzzle_waterfall"');
    expect(combinedJs).not.toContain('"bridge_67_to_70"');
    expect(combinedJs).not.toContain('"claiming_options"');
    expect(combinedJs).not.toContain('"health_sweep"');
    expect(combinedJs).not.toContain('"survival_calibration"');
    expect(combinedJs).not.toContain('"shortfall_calibration"');
    expect(combinedJs).not.toContain('"early_retirement_bridge"');
    expect(combinedJs).not.toContain('"asset_location_comparison"');
    expect(combinedJs).not.toContain('"historical_backtest"');
    expect(combinedJs).not.toContain('"market_sales_mix"');
    expect(combinedJs).not.toContain('"pooling_mechanism"');
    expect(combinedJs).not.toContain('"payoff_curve"');
  });
});
