import { defineConfig } from "playwright/test";
import { browserContractDefaults } from "./playwright-config-base";

// WHY: macOSの実プロセス観測用。Playwrightの外部APIが設定のdefault exportを要求する。
export default defineConfig({
  testDir: ".",
  testMatch: [
    "official_raw_producer_macos_browser_test.ts",
    "native-frame-sizing_browser_test.ts",
  ],
  ...browserContractDefaults,
  outputDir: "../../tmp/mermaid-official-browser/artifacts",
});
