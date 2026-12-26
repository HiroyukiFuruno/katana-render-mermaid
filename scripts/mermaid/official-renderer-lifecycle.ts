import fs from "node:fs";
import path from "node:path";
import { PlaywrightLoader } from "katana-render-validation/browser/browser";
import { officialRendererSources } from "./official-renderer-sources";
import { DiagramTheme } from "./diagram_theme";
import { MermaidRuntimeScripts } from "./official-renderer-i18n";
import { sharedStrictSvgExternalImagesPaths } from "./strict-svg-external-images-provenance";
import type { BrowserHandle, PageHandle } from "./official-renderer-types";
import type { RendererOptions } from "./official-renderer-contracts";

export { PlaywrightLoader };

export class OfficialRendererLifecycle {
  private browser: BrowserHandle | null = null;
  readonly options: RendererOptions;
  readonly theme: DiagramTheme;
  private rasterInventory: string[] | null = null;

  constructor(options: RendererOptions) {
    this.options = options;
    this.theme = DiagramTheme.parse(options.theme);
  }

  prepareRasterInputs(
    fixtures: Array<{
      slug: string;
      filePath: string;
      markdown: string;
      originalFenceSource?: string;
    }>,
  ) {
    if (!this.isStrictMode()) return;
    const session = this.requireRasterSession();
    this.rasterInventory = fixtures
      .filter((fixture) => (fixture.originalFenceSource ?? "").trim() !== "")
      .map((fixture) => fixture.slug)
      .sort();
    for (const fixture of fixtures)
      session.pinInput(path.resolve(fixture.filePath), Buffer.from(fixture.markdown));
  }

  finishRasterReceipt() {
    if (this.isStrictMode()) return this.requireRasterSession().finish();
  }

  public requireRasterSession() {
    if (this.options.rasterSession === undefined)
      throw new Error("Strict official producer requires externally orchestrated raster session");
    return this.options.rasterSession;
  }

  async start() {
    if (this.isStrictMode()) {
      if (this.rasterInventory === null)
        throw new Error("Strict official raster source inventory is not prepared");
      this.requireRasterSession().requireReady(
        "official",
        this.options.outputDir,
        this.rasterInventory,
      );
      for (const filePath of [
        this.options.mermaidJs,
        this.options.mermaidZenumlJs,
        ...this.configSourcePaths(true),
      ]) {
        this.requireRasterSession().pinInput(path.resolve(filePath), fs.readFileSync(filePath));
      }
    }
    const { chromium } = await new PlaywrightLoader().load();
    this.browser = await chromium
      .launch({ headless: true })
      .catch((error) => this.rethrowLaunchError(error));
    if (this.isStrictMode()) {
      try {
        await this.requireRasterSession().observeBrowserBefore(this.browser);
      } catch (error) {
        await this.browser.close();
        throw error;
      }
    }
  }

  async stop() {
    if (this.browser === null) return;
    try {
      if (this.isStrictMode()) await this.requireRasterSession().observeBrowserEnd(this.browser);
    } finally {
      await this.browser.close();
      if (this.isStrictMode()) this.requireRasterSession().markBrowserClosed();
    }
  }

  private rethrowLaunchError(error: Error): never {
    if (error.message.includes("Executable doesn't exist")) {
      throw new Error(
        "Playwright browser is missing. Run `just mermaid-diagram-browser-install` first.",
      );
    }
    throw error;
  }

  public newPage(): Promise<PageHandle> {
    return this.currentBrowser().newPage({
      viewport: { width: 1520, height: 845 },
      deviceScaleFactor: 1,
    });
  }
  public runtimeScriptPaths(strict: boolean): string[] {
    return strict
      ? []
      : [...MermaidRuntimeScripts.paths(), MermaidRuntimeScripts.zenumlBridgePath()];
  }

  public configSourcePaths(strict: boolean): string[] {
    const shared = [
      ...officialRendererSources.map((name) => `scripts/mermaid/${name}`),
      "scripts/mermaid/official-renderer-determinism.ts",
    ];
    return strict
      ? [
          ...shared,
          "scripts/mermaid/official-reference-mode.ts",
          "scripts/mermaid/raster-capture-observation.ts",
          ...sharedStrictSvgExternalImagesPaths(),
          "scripts/mermaid/diagram_theme.ts",
          "scripts/mermaid/diagram_update_fixtures.ts",
        ]
      : [
          ...shared,
          "scripts/mermaid/official-renderer-i18n.ts",
          "scripts/mermaid/official-source-normalizer.ts",
          "scripts/mermaid/diagram_theme.ts",
        ];
  }

  public isStrictMode(): boolean {
    return this.options.referenceMode === "strictVendorOriginal";
  }

  public isClassDiagram(diagramType: string): boolean {
    return diagramType.toLowerCase().startsWith("class");
  }
  public currentBrowser(): BrowserHandle {
    if (this.browser === null) {
      throw new Error("Official Mermaid renderer is not started");
    }
    return this.browser;
  }
}
