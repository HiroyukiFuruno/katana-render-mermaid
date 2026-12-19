import fs from "node:fs";
import path from "node:path";
import { DiagramTheme } from "./diagram_theme";
import { type Fixture, FixtureRepository } from "./diagram_update_fixtures";
import { fileSha256 } from "./mermaid-pair-manifest";
import {
  requireNativeRenderInventory,
  type VerifiedNativeRenderBinding,
} from "./native-render-provenance";
import type { BrowserHandle } from "./official-renderer-types";
import { RasterProductionSession } from "./raster-production-session";
import { SvgRasterizeInput } from "./rasterize_svg_input";
import { rasterCaptureHtml } from "./rasterize-svg-browser";
import { startSvgBrowser, stopSvgBrowser } from "./rasterize-svg-browser-lifecycle";
import { rasterizeSvgCapture } from "./rasterize-svg-capture";
import type { CliParsedOptions } from "./rasterize-svg-cli";
import { createSvgPairConfig } from "./rasterize-svg-pair-config";
import { svgRasterizerRuntimeAssetPaths } from "./rasterize-svg-runtime-assets";
import { SvgFixtureRepository } from "./svg-fixture-repository";

export class SvgBrowserRasterizerCore {
  private browser: BrowserHandle | null = null;
  private readonly theme: DiagramTheme;
  private nativeBindings = new Map<string, VerifiedNativeRenderBinding>();
  constructor(private readonly options: CliParsedOptions) {
    this.theme = DiagramTheme.parse(options.theme);
  }

  async run(): Promise<void> {
    this.prepareOutputDir();
    this.prepareStrictSession();
    this.browser = await startSvgBrowser(this.options, this.options.rasterSession);
    try {
      await this.rasterizeAll();
    } finally {
      await stopSvgBrowser(this.options, this.browser, this.options.rasterSession);
    }
    if (this.options.referenceMode === "strictVendorOriginal") this.requireSession().finish();
  }

  private prepareOutputDir(): void {
    if (this.options.referenceMode === "strictVendorOriginal") {
      if (
        fs.existsSync(this.options.outputDir) &&
        fs.readdirSync(this.options.outputDir).length > 0
      )
        throw new Error(
          `Strict rasterization requires a fresh output directory: ${this.options.outputDir}`,
        );
    } else fs.rmSync(this.options.outputDir, { recursive: true, force: true });
    fs.mkdirSync(this.options.outputDir, { recursive: true });
  }

  private prepareStrictSession(): void {
    if (this.options.referenceMode !== "strictVendorOriginal") return;
    if (this.options.rasterSession === undefined) {
      if (!this.options.rasterSessionConfigPath || !this.options.rasterSessionConfigSha256)
        throw new Error(
          "Strict candidate raster producer requires external session config path and SHA",
        );
      this.options.rasterSession = RasterProductionSession.fromPinnedConfig(
        this.options.rasterSessionConfigPath,
        this.options.rasterSessionConfigSha256,
      );
    }
    const fixtures = this.loadFixtures(),
      repository = new SvgFixtureRepository(this.options.inputDir);
    this.validateInputInventory(repository.list(), fixtures);
    const inventory = [...fixtures.values()]
      .filter((f) => (f.originalFenceSource ?? "").trim() !== "")
      .map((f) => f.slug)
      .sort();
    this.requireSession().requireReady("candidate", this.options.outputDir, inventory);
    for (const fixture of fixtures.values())
      this.requireSession().pinInput(path.resolve(fixture.filePath), Buffer.from(fixture.markdown));
    if (this.options.nativeBindingsPath === undefined)
      throw new Error("Strict native binding is missing");
    this.requireSession().pinInput(
      path.resolve(this.options.nativeBindingsPath),
      fs.readFileSync(this.options.nativeBindingsPath),
    );
    this.requireSession().pinAssets(
      svgRasterizerRuntimeAssetPaths().map((filePath) => ({
        path: filePath,
        sha256: fileSha256(filePath),
      })),
    );
  }

  private async rasterizeAll(): Promise<void> {
    const fixtures = this.loadFixtures(),
      repository = new SvgFixtureRepository(this.options.inputDir),
      files = repository.list();
    this.validateInputInventory(files, fixtures);
    if (this.options.referenceMode === "strictVendorOriginal") {
      if (this.options.nativeBindingsPath === undefined)
        throw new Error("Strict rasterization has no native render binding receipt");
      this.nativeBindings = requireNativeRenderInventory(
        this.options.nativeBindingsPath,
        [...fixtures.values()],
        this.options.inputDir,
      );
    }
    for (const fileName of files) await this.rasterizeInputFile(repository, fileName, fixtures);
  }

  private async rasterizeInputFile(
    repository: SvgFixtureRepository,
    fileName: string,
    fixtures: Map<string, Fixture>,
  ): Promise<void> {
    const sourceSvg = repository.read(fileName);
    if (this.options.referenceMode === "strictVendorOriginal")
      this.requireSession().pinInput(
        path.resolve(this.options.inputDir, fileName),
        Buffer.from(sourceSvg),
      );
    const fixture = fixtures.get(path.basename(fileName, ".svg"));
    if (fixture !== undefined && (fixture.originalFenceSource ?? "").trim() === "") {
      console.log(`skipped empty fixture ${fixture.slug}`);
      return;
    }
    if (this.options.referenceMode === "strictVendorOriginal" && fixture === undefined)
      throw new Error(`Strict rasterization has no source fixture for ${fileName}`);
    const input = new SvgRasterizeInput(sourceSvg);
    if (!input.shouldRasterize()) {
      if (this.options.referenceMode === "strictVendorOriginal")
        throw new Error(`Strict rasterization input is not SVG: ${fileName}`);
      console.log(`skipped ${fileName}`);
      return;
    }
    const svg =
      this.options.referenceMode === "strictVendorOriginal" ? sourceSvg : input.browserInnerHtml();
    await rasterizeSvgCapture({
      options: this.options,
      browser: this.currentBrowser(),
      fixture,
      fileName,
      sourceSvg,
      svg,
      outputDir: this.options.outputDir,
      baseHtml: rasterCaptureHtml(this.theme),
      runtimeAssetPaths: svgRasterizerRuntimeAssetPaths(),
      pairConfig: (f, value, viewport) =>
        createSvgPairConfig(this.options, this.theme.name, f, value, viewport, this.nativeBindings),
      requireRasterSession: () => this.requireSession(),
    });
  }

  private loadFixtures(): Map<string, Fixture> {
    if (this.options.fixturesDir === undefined || this.options.fixtureGlob === undefined)
      return new Map();
    const fixtures = new FixtureRepository(this.options.fixturesDir)
      .list()
      .filter((f) => matchesFixtureGlob(f.fileName, this.options.fixtureGlob ?? ""));
    if (fixtures.length === 0) throw new Error("Strict rasterization fixture inventory is empty");
    return new Map(fixtures.map((f) => [f.slug, f]));
  }

  private validateInputInventory(files: string[], fixtures: Map<string, Fixture>): void {
    if (this.options.referenceMode !== "strictVendorOriginal") return;
    const expected = [...fixtures.values()]
      .filter((f) => (f.originalFenceSource ?? "").trim() !== "")
      .map((f) => `${f.slug}.svg`);
    const missing = expected.filter((f) => !files.includes(f)),
      unexpected = files.filter((f) => !fixtures.has(path.basename(f, ".svg")));
    if (missing.length || unexpected.length)
      throw new Error(
        `Strict rasterization SVG inventory mismatch; missing=${missing.join(",")}; unexpected=${unexpected.join(",")}`,
      );
  }

  private requireSession(): RasterProductionSession {
    if (!this.options.rasterSession)
      throw new Error("Strict candidate producer requires externally orchestrated raster session");
    return this.options.rasterSession;
  }
  private currentBrowser(): BrowserHandle {
    if (!this.browser) throw new Error("Browser rasterizer is not started");
    return this.browser;
  }
}

function matchesFixtureGlob(fileName: string, glob: string): boolean {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`).test(fileName);
}
