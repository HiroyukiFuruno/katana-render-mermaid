import type { MermaidConfig, MermaidI18nWindow } from "./official-renderer-types";
import type { RenderedRawSvg, RawMetricsSnapshot, RawMetricsWindow } from "./official_raw_metrics_diagnostic-types";

export function renderRawMermaid({
  config,
  slug,
  source,
}: {
  config: MermaidConfig;
  slug: string;
  source: string;
}): Promise<RenderedRawSvg> {
  const runtime = window as MermaidI18nWindow;
  const mermaid = runtime.mermaid;
  if (mermaid === undefined) throw new Error("Vendor Mermaid runtime was not registered");
  const zenuml = runtime["mermaid-zenuml"];
  if (zenuml === undefined) throw new Error("Vendor ZenUML runtime was not registered");
  mermaid.initialize(config);
  return mermaid.registerExternalDiagrams([zenuml]).then(() =>
    mermaid.render(`official-${slug}`, source).then((result) => ({
      svg: result.svg,
      diagramType: result.diagramType,
    })),
  );
}

export function readRawMetricsSnapshot(): RawMetricsSnapshot {
  const host = window as RawMetricsWindow;
  if (host.__katanaRawMetrics === undefined) {
    throw new Error("Raw metrics observer is not registered");
  }
  return {
    bboxCalls: host.__katanaRawMetrics.bboxCalls.map(({ node, ...call }) => ({
      ...call,
      finalClassName: node.getAttribute("class"),
      finalTransform: node.getAttribute("transform"),
      finalText: node.textContent,
    })),
    canvasMeasureTextCalls: host.__katanaRawMetrics.canvasMeasureTextCalls,
  };
}
