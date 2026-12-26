import fs from "node:fs";
import { type Fixture, FixtureRepository } from "./diagram_update_fixtures";
import { MarkdownReferenceAssets } from "./diagram_update_markdown_assets";
import { MarkdownReferenceWriter } from "./diagram_update_markdown_reference";
import { SkippedFixtureReport } from "./diagram_update_skipped_report";
import { assertReferenceScope } from "./official-reference-mode";
import { OfficialMermaidRenderer } from "./official-renderer";
import { RasterProductionSession } from "./raster-production-session";
import { CliOptions, ErrorSummary, type CliParsedOptions } from "./diagram-update-cli";

export class MermaidDiagramUpdate {
  private options: CliParsedOptions;
  private markdownAssets: MarkdownReferenceAssets;
  private skippedReport: SkippedFixtureReport;
  private renderedCount = 0;

  constructor(options: CliParsedOptions) {
    this.options = options;
    this.markdownAssets = new MarkdownReferenceAssets(options.outputDir, options.markdownOutputDir);
    this.skippedReport = new SkippedFixtureReport(options.outputDir);
  }

  async run() {
    this.validate();
    this.prepareOutputDirs();
    const fixtures = new FixtureRepository(this.options.fixturesDir).list();
    if (
      this.options.referenceMode === "strictVendorOriginal" &&
      this.options.rasterSession === undefined
    ) {
      if (!this.options.rasterSessionConfigPath || !this.options.rasterSessionConfigSha256)
        throw new Error(
          "Strict official raster producer requires external session config path and SHA",
        );
      this.options.rasterSession = RasterProductionSession.fromPinnedConfig(
        this.options.rasterSessionConfigPath,
        this.options.rasterSessionConfigSha256,
      );
    }
    const renderer = new OfficialMermaidRenderer(this.options);
    const writer = new MarkdownReferenceWriter(this.options.markdownOutputDir);
    await this.renderAll(renderer, writer, fixtures);
    this.skippedReport.write();
    this.assertRendered(fixtures);
  }

  private prepareOutputDirs() {
    if (
      this.options.referenceMode === "strictVendorOriginal" &&
      fs.existsSync(this.options.outputDir) &&
      fs.readdirSync(this.options.outputDir).length > 0
    ) {
      throw new Error("Strict official raster production requires a fresh output directory");
    }
    fs.mkdirSync(this.options.outputDir, { recursive: true });
    if (this.options.writeMarkdown) {
      this.markdownAssets.prepare();
    }
  }

  private async renderAll(
    renderer: OfficialMermaidRenderer,
    writer: MarkdownReferenceWriter,
    fixtures: Fixture[],
  ) {
    renderer.prepareRasterInputs(fixtures);
    await renderer.start();
    try {
      await this.renderFixtures(renderer, writer, fixtures);
    } finally {
      await renderer.stop();
    }
    renderer.finishRasterReceipt();
  }

  private async renderFixtures(
    renderer: OfficialMermaidRenderer,
    writer: MarkdownReferenceWriter,
    fixtures: Fixture[],
  ) {
    for (const fixture of fixtures) {
      await this.renderFixture(renderer, writer, fixture);
    }
  }

  private async renderFixture(
    renderer: OfficialMermaidRenderer,
    writer: MarkdownReferenceWriter,
    fixture: Fixture,
  ) {
    if (
      this.options.referenceMode === "strictVendorOriginal" &&
      (fixture.originalFenceSource ?? "").trim() === ""
    ) {
      this.skippedReport.add(
        fixture,
        "empty captured fence body; excluded by fixture inventory contract",
      );
      return;
    }
    if (this.options.skipErrors) {
      await this.renderOptionalFixture(renderer, writer, fixture);
      return;
    }
    await this.renderRequiredFixture(renderer, writer, fixture);
  }

  private async renderOptionalFixture(
    renderer: OfficialMermaidRenderer,
    writer: MarkdownReferenceWriter,
    fixture: Fixture,
  ) {
    const referencesBeforeRender = this.markdownAssets.capture(fixture);
    try {
      await this.renderRequiredFixture(renderer, writer, fixture);
    } catch (error) {
      if (!this.markdownAssets.skipFailedFixture(fixture, referencesBeforeRender)) {
        throw error;
      }
      this.skippedReport.add(fixture, ErrorSummary.fromString(String(error)));
    }
  }

  private async renderRequiredFixture(
    renderer: OfficialMermaidRenderer,
    writer: MarkdownReferenceWriter,
    fixture: Fixture,
  ) {
    await renderer.render(fixture);
    this.renderedCount += 1;
    this.syncMarkdownAssets(fixture);
    this.writeMarkdownReference(writer, fixture);
    console.log(`updated ${fixture.slug}`);
  }

  private assertRendered(fixtures: Fixture[]) {
    if (fixtures.length > 0 && this.renderedCount === 0) {
      throw new Error("All Mermaid fixtures were skipped; check render-skipped.json");
    }
  }

  private writeMarkdownReference(writer: MarkdownReferenceWriter, fixture: Fixture) {
    if (this.options.writeMarkdown) {
      writer.write(fixture);
    }
  }

  private syncMarkdownAssets(fixture: Fixture) {
    if (this.options.writeMarkdown) {
      this.markdownAssets.sync(fixture);
    }
  }

  private validate() {
    assertReferenceScope(this.options.referenceMode, this.options.referenceScope);
    if (
      this.options.referenceMode === "strictVendorOriginal" &&
      this.options.referenceScope === "formal" &&
      this.options.skipErrors
    ) {
      throw new Error("strictVendorOriginal formal reference generation cannot use --skip-errors");
    }
    if (!fs.existsSync(this.options.mermaidJs)) {
      throw new Error(`mermaid.min.js not found: ${this.options.mermaidJs}`);
    }
    if (!fs.existsSync(this.options.mermaidZenumlJs)) {
      throw new Error(`mermaid-zenuml.min.js not found: ${this.options.mermaidZenumlJs}`);
    }
  }
}

if (import.meta.main)
  new MermaidDiagramUpdate(CliOptions.parse(process.argv.slice(2))).run().catch((error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
