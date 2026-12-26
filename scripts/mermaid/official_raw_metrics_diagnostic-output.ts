import fs from "node:fs";
import path from "node:path";
import type { RawMetricsDiagnosticReceipt, RawMetricsSnapshot } from "./official_raw_metrics_diagnostic-types";

export const OUTPUT_FILES = { svg: "raw.svg", bbox: "bbox.json", canvas: "canvas.json", receipt: "diagnostic.json" } as const;

export function writeDiagnosticOutputs(
  outputDir: string,
  rawSvg: Buffer,
  snapshot: RawMetricsSnapshot,
  receipt: RawMetricsDiagnosticReceipt,
) {
  const directory = path.resolve(outputDir);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, OUTPUT_FILES.svg), rawSvg, { flag: "wx" });
  fs.writeFileSync(
    path.join(directory, OUTPUT_FILES.bbox),
    `${JSON.stringify(
      {
        schema: "katana-mermaid-svg-bbox-observations-v1",
        diagnosticOnly: true,
        accepted: false,
        calls: snapshot.bboxCalls,
      },
      null,
      2,
    )}\n`,
    { flag: "wx" },
  );
  fs.writeFileSync(
    path.join(directory, OUTPUT_FILES.canvas),
    `${JSON.stringify(
      {
        schema: "katana-mermaid-canvas-measure-text-observations-v1",
        diagnosticOnly: true,
        accepted: false,
        calls: snapshot.canvasMeasureTextCalls,
      },
      null,
      2,
    )}\n`,
    { flag: "wx" },
  );
  fs.writeFileSync(
    path.join(directory, OUTPUT_FILES.receipt),
    `${JSON.stringify(receipt, null, 2)}\n`,
    { flag: "wx" },
  );
}
