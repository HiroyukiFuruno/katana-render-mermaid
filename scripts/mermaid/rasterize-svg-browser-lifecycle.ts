import { PlaywrightLoader } from "./official-renderer";
import type { BrowserHandle } from "./official-renderer-types";
import type { RasterProductionSession } from "./raster-production-session";
import type { CliParsedOptions } from "./rasterize-svg-cli";

export async function startSvgBrowser(
  options: CliParsedOptions,
  session: RasterProductionSession | undefined,
): Promise<BrowserHandle> {
  const { chromium } = await new PlaywrightLoader().load();
  const browser = await chromium.launch({ headless: true });
  if (options.referenceMode === "strictVendorOriginal") {
    try {
      if (session === undefined) throw new Error("Strict raster session is missing");
      await session.observeBrowserBefore(browser);
    } catch (error) {
      await browser.close();
      throw error;
    }
  }
  return browser;
}

export async function stopSvgBrowser(
  options: CliParsedOptions,
  browser: BrowserHandle | null,
  session: RasterProductionSession | undefined,
): Promise<void> {
  if (browser === null) return;
  const strictSession = session;
  try {
    if (options.referenceMode === "strictVendorOriginal") {
      if (strictSession === undefined) throw new Error("Strict raster session is missing");
      await strictSession.observeBrowserEnd(browser);
    }
  } finally {
    await browser.close();
    if (options.referenceMode === "strictVendorOriginal") strictSession?.markBrowserClosed();
  }
}
