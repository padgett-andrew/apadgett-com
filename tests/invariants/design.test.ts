import path from "node:path";
import { describeDesignCompliance } from "@apadgett/design/testing";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(import.meta.dirname, "..", "..");

describeDesignCompliance({
  rootDir,
  suiteName: "apadgett-com @apadgett/design compliance",
  themeInitPath: "public/theme-init.js",
  vitest: { describe, it, expect },
});
