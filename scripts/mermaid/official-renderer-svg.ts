import { OfficialSourceNormalizer } from "./official-source-normalizer";
import type { MermaidI18nWindow, MermaidSvgStages, PageHandle, MermaidConfig } from "./official-renderer-types";
import type { RenderFixture, MermaidNormalizationRequest } from "./official-renderer-contracts";
import { OfficialRendererLifecycle } from "./official-renderer-lifecycle";

export class OfficialRendererSvg {
  constructor(private readonly lifecycle: OfficialRendererLifecycle) {}
  public renderSvg(page: PageHandle, fixture: RenderFixture): Promise<MermaidSvgStages> {
    if (this.lifecycle.options.referenceMode === "strictVendorOriginal") {
      return this.renderVendorOriginalSvg(page, fixture);
    }
    const input = {
      ...fixture,
      originalSource: fixture.source,
      source: OfficialSourceNormalizer.normalize(fixture.source),
    };
    return page.evaluate(
      async ({ config, input, request }) => {
        const i18nWindow = window as MermaidI18nWindow;
        const requireMermaid = (runtime: MermaidI18nWindow) => {
          if (runtime.mermaid === undefined) {
            throw new Error("Mermaid runtime was not registered");
          }
          return runtime.mermaid;
        };
        const requireDiagramType = (runtime: MermaidI18nWindow) => {
          if (runtime.katanaMermaidDiagramType === undefined) {
            throw new Error("Mermaid diagram-type helper was not registered");
          }
          return runtime.katanaMermaidDiagramType;
        };
        const requireNormalizer = (runtime: MermaidI18nWindow) => {
          if (runtime.katanaNormalizeMermaidSourceI18n === undefined) {
            throw new Error("Mermaid i18n normalizer was not registered");
          }
          return runtime.katanaNormalizeMermaidSourceI18n;
        };
        const requireRestore = (runtime: MermaidI18nWindow) => {
          if (runtime.katanaRestoreMermaidI18nText === undefined) {
            throw new Error("Mermaid i18n restore helper was not registered");
          }
          return runtime.katanaRestoreMermaidI18nText;
        };
        const requireSvgNormalizer = (runtime: MermaidI18nWindow) => {
          if (runtime.katanaNormalizeMermaidSvg === undefined) {
            throw new Error("Mermaid SVG normalizer was not registered");
          }
          return runtime.katanaNormalizeMermaidSvg;
        };
        const normalized = requireNormalizer(i18nWindow)(input.source);
        const mermaidValue = requireMermaid(i18nWindow);
        mermaidValue.initialize(config);
        if (requireDiagramType(i18nWindow)(normalized.source) === "zenuml") {
          if (i18nWindow.__katanaMermaidZenuml === undefined) {
            throw new Error("ZenUML runtime asset was not registered");
          }
          await mermaidValue.registerExternalDiagrams([i18nWindow.__katanaMermaidZenuml]);
        }
        const diagramType = requireDiagramType(i18nWindow)(normalized.source);
        return mermaidValue.render(`official-${input.slug}`, normalized.source).then((result) => {
          const restored = requireRestore(i18nWindow)(result.svg, normalized.replacements);
          const normalizedSvg = requireSvgNormalizer(i18nWindow)(restored, {
            ...request,
            source: normalized.source,
          });
          if (diagramType === "classdiagram" && normalized.source !== input.source) {
            throw new Error("classDiagram source normalization changed the render input");
          }
          return {
            diagramType,
            rawSvg: result.svg,
            restoredSvg: restored,
            normalizedSvg,
            originalSource: input.originalSource,
            preprocessedSource: input.source,
            renderSource: normalized.source,
            replacements: normalized.replacements,
            mermaidVersion: mermaidValue.version ?? null,
          };
        });
      },
      {
        config: this.mermaidConfig(),
        input,
        request: this.normalizationRequest(),
      },
    );
  }

  private renderVendorOriginalSvg(
    page: PageHandle,
    fixture: RenderFixture,
  ): Promise<MermaidSvgStages> {
    const source = fixture.originalFenceSource;
    if (source === undefined) throw new Error(`Missing original fence bytes: ${fixture.slug}`);
    const canonicalSource = fixture.canonicalSource;
    if (canonicalSource === undefined) throw new Error(`Missing canonical source: ${fixture.slug}`);
    return page.evaluate(
      async ({ config, input }) => {
        const runtime = window as MermaidI18nWindow;
        const mermaid = runtime.mermaid;
        if (mermaid === undefined) throw new Error("Vendor Mermaid runtime was not registered");
        const zenuml = runtime["mermaid-zenuml"];
        if (zenuml === undefined) throw new Error("Vendor ZenUML runtime was not registered");
        mermaid.initialize(config);
        await mermaid.registerExternalDiagrams([zenuml]);
        const result = await mermaid.render(`official-${input.slug}`, input.source);
        const diagramType =
          result.diagramType.toLowerCase() === "class" ? "classDiagram" : result.diagramType;
        return {
          diagramType,
          rawSvg: result.svg,
          restoredSvg: result.svg,
          normalizedSvg: result.svg,
          originalSource: input.source,
          preprocessedSource: input.source,
          renderSource: input.source,
          replacements: [],
          mermaidVersion: mermaid.version ?? null,
        };
      },
      { config: this.mermaidConfig(), input: { slug: fixture.slug, source: canonicalSource } },
    );
  }

  public async setPrimarySvg(page: PageHandle, svg: string) {
    return page.evaluate(
      ({ value }) => {
        const diagramElement = document.getElementById("diagram") as HTMLElement;
        diagramElement.innerHTML = value;
      },
      { value: svg },
    );
  }

  public normalizationRequest(): MermaidNormalizationRequest {
    return {
      theme: this.lifecycle.theme.mermaidTheme,
      text: this.lifecycle.theme.text,
      fill: this.lifecycle.theme.getFill(),
      stroke: this.lifecycle.theme.getStroke(),
      arrow: this.lifecycle.theme.getArrow(),
      background: "transparent",
      source: "",
    };
  }

  public mermaidConfig(): MermaidConfig {
    return {
      startOnLoad: false,
      securityLevel: "loose",
      htmlLabels: false,
      theme: this.lifecycle.theme.mermaidTheme,
      flowchart: { htmlLabels: false, useMaxWidth: false },
      sequence: { useMaxWidth: false },
      themeVariables: this.lifecycle.theme.variables(),
    };
  }

  baseHtml() {
    return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:${this.lifecycle.theme.canvasBackground};color:${this.lifecycle.theme.text};color-scheme:${this.lifecycle.theme.colorScheme()};font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#capture{display:flex;align-items:center;justify-content:center;overflow:hidden;padding:12px;box-sizing:border-box;background:${this.lifecycle.theme.canvasBackground}}
#diagram{max-width:100%;max-height:100%;display:flex;align-items:center;justify-content:center}
#diagram svg{max-width:100%;max-height:100%}
</style></head><body><div id="capture"><div id="diagram"></div></div></body></html>`;
  }
}
