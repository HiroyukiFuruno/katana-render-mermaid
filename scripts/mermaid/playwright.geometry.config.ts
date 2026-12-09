import { defineConfig } from "playwright/test";
import { browserContractDefaults } from "./playwright-config-base";

export default defineConfig({
  testDir: ".",
  testMatch: ["reference_svg_geometry_browser_test.ts"],
  ...browserContractDefaults,
  outputDir: "../../tmp/mermaid-geometry-browser/artifacts",
});
