import { validateGeneratedClassReference } from "./class-reference-gate";
import { assertReferenceScope, assertStrictOriginal } from "./official-reference-mode";
import { OfficialRendererDeterminism } from "./official-renderer-determinism";
import { MermaidRuntimeScripts } from "./official-renderer-i18n";
import {
  primaryStageForDiagramType,
  primaryStageForReferenceMode,
  primarySvgForStages,
  writeOfficialRendererProvenance,
} from "./official-renderer-provenance";
import type { MermaidSvgStages, PageHandle } from "./official-renderer-types";
import { assignStrictSvg, prepareStrictSvgCapture } from "./raster-capture-observation";
import type { RenderFixture, RendererOptions } from "./official-renderer-contracts";
import { OfficialRendererCapture } from "./official-renderer-capture";
import { OfficialRendererLifecycle, PlaywrightLoader } from "./official-renderer-lifecycle";
import { OfficialRendererSvg } from "./official-renderer-svg";

export class OfficialMermaidRenderer {
  private readonly lifecycle: OfficialRendererLifecycle;
  private readonly capture: OfficialRendererCapture;
  private readonly svg: OfficialRendererSvg;

  constructor(options: RendererOptions) {
    this.lifecycle = new OfficialRendererLifecycle(options);
    this.capture = new OfficialRendererCapture(this.lifecycle);
    this.svg = new OfficialRendererSvg(this.lifecycle);
  }

  prepareRasterInputs(fixtures: Parameters<OfficialRendererLifecycle["prepareRasterInputs"]>[0]) {
    return this.lifecycle.prepareRasterInputs(fixtures);
  }

  finishRasterReceipt() {
    return this.lifecycle.finishRasterReceipt();
  }

  start() {
    return this.lifecycle.start();
  }

  stop() {
    return this.lifecycle.stop();
  }

  baseHtml() {
    return this.svg.baseHtml();
  }

  async render(fixture: RenderFixture) {
    assertReferenceScope(this.lifecycle.options.referenceMode, this.lifecycle.options.referenceScope);
    if (
      this.lifecycle.options.referenceMode === "strictVendorOriginal" &&
      (fixture.originalFenceSource === undefined || fixture.canonicalSource === undefined)
    ) {
      throw new Error(`Strict reference requires original fence bytes: ${fixture.slug}`);
    }
    const page = await this.lifecycle.newPage();
    try {
      await this.renderPage(page, fixture);
    } finally {
      await page.close();
    }
  }

  private async renderPage(page: PageHandle, fixture: RenderFixture) {
    await page.setContent(this.svg.baseHtml(), { waitUntil: "load" });
    await this.capture.installStorage(page);
    await OfficialRendererDeterminism.install(page);
    await this.installModeRuntime(page);
    const strict = this.lifecycle.isStrictMode();
    const stages = await this.svg.renderSvg(page, fixture);
    this.validateRenderedStages(fixture, stages);
    const primarySvg =
      primaryStageForReferenceMode(this.lifecycle.options.referenceMode, stages.diagramType) ===
      "rawMermaid"
        ? stages.rawSvg
        : primarySvgForStages(stages);
    const provenancePath = this.writeRenderProvenance(fixture, stages, strict);
    if (strict) {
      const capturePage = await this.lifecycle.newPage();
      try {
        await capturePage.setContent(this.svg.baseHtml(), { waitUntil: "load" });
        await prepareStrictSvgCapture(capturePage, primarySvg);
        const loadedSvg = await assignStrictSvg(capturePage, primarySvg);
        await this.capture.capture(
          capturePage,
          fixture,
          primarySvg,
          true,
          provenancePath,
          true,
          loadedSvg,
        );
      } finally {
        await capturePage.close();
      }
      return;
    }
    await this.svg.setPrimarySvg(page, primarySvg);
    await this.capture.capture(
      page,
      fixture,
      primarySvg,
      this.lifecycle.isClassDiagram(stages.diagramType),
      provenancePath,
      false,
      null,
    );
  }

  private async installModeRuntime(page: PageHandle) {
    const strict = this.lifecycle.isStrictMode();
    if (!strict) await this.capture.installRuntime(page);
    await page.addScriptTag({ path: this.lifecycle.options.mermaidJs });
    await page.addScriptTag({ path: this.lifecycle.options.mermaidZenumlJs });
    if (!strict) await page.addScriptTag({ path: MermaidRuntimeScripts.zenumlBridgePath() });
  }

  private validateRenderedStages(fixture: RenderFixture, stages: MermaidSvgStages) {
    const strict = this.lifecycle.isStrictMode();
    if (strict) assertStrictOriginal(fixture.canonicalSource ?? "", stages);
    const primaryStage = primaryStageForDiagramType(stages.diagramType);
    const isClassDiagram = strict
      ? this.lifecycle.isClassDiagram(stages.diagramType)
      : primaryStage === "rawMermaid";
    const source = strict ? (fixture.canonicalSource ?? "") : fixture.source;
    if (
      isClassDiagram &&
      (stages.preprocessedSource !== source || stages.renderSource !== source)
    ) {
      throw new Error("classDiagram render source must exactly match the fixture source");
    }
    validateGeneratedClassReference({
      slug: fixture.slug,
      diagramType: isClassDiagram ? "classDiagram" : stages.diagramType,
      source,
      renderSource: stages.renderSource,
      rawSvg: stages.rawSvg,
      restoredSvg: stages.restoredSvg,
    });
  }

  private writeRenderProvenance(
    fixture: RenderFixture,
    stages: MermaidSvgStages,
    strict: boolean,
  ): string {
    const provenanceFixture = strict
      ? { ...fixture, source: fixture.canonicalSource ?? "" }
      : fixture;
    return writeOfficialRendererProvenance({
      outputDir: this.lifecycle.options.outputDir,
      fixture: provenanceFixture,
      stages,
      themeName: this.lifecycle.theme.name,
      themeVariables: this.lifecycle.theme.variables(),
      mermaidConfig: this.svg.mermaidConfig(),
      normalizationRequest: this.svg.normalizationRequest(),
      mermaidJs: this.lifecycle.options.mermaidJs,
      mermaidZenumlJs: this.lifecycle.options.mermaidZenumlJs,
      runtimeScripts: this.lifecycle.runtimeScriptPaths(strict),
      configSourceFiles: this.lifecycle.configSourcePaths(strict),
      referenceMode: this.lifecycle.options.referenceMode,
      referenceScope: this.lifecycle.options.referenceScope,
    });
  }
}

export { expandHome } from "./official-renderer-i18n";
export { PlaywrightLoader };
export { installSvgTransformBoundsBridge } from "./official-renderer-assets";
export type { RenderFixture, RendererOptions } from "./official-renderer-contracts";
