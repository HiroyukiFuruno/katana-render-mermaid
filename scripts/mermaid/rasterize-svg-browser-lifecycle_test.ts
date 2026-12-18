import { expect, test } from "bun:test";
import { PlaywrightLoader } from "./official-renderer";
import { stopSvgBrowser } from "./rasterize-svg-browser-lifecycle";

test("strict shutdown closes the real browser even when its session is missing", async () => {
  const { chromium } = await new PlaywrightLoader().load();
  const browser = await chromium.launch({ headless: true });
  try {
    await expect(
      stopSvgBrowser(
        {
          inputDir: "",
          outputDir: "",
          theme: "dark",
          referenceMode: "strictVendorOriginal",
          referenceScope: "formal",
        },
        browser,
        undefined,
      ),
    ).rejects.toThrow("Strict raster session is missing");
    await expect(
      browser.newPage({ viewport: { width: 100, height: 100 }, deviceScaleFactor: 1 }),
    ).rejects.toThrow();
  } finally {
    await browser.close();
  }
});
