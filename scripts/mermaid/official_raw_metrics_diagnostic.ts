import path from "node:path";
import { parseArgs } from "node:util";
import { fileSha256, sha256 } from "./mermaid-pair-manifest";
import { OfficialMermaidRenderer, PlaywrightLoader } from "./official-renderer";
import { OfficialRendererDeterminism } from "./official-renderer-determinism";
import { installRawMetricsObserver } from "./official_raw_metrics_diagnostic-browser";
import { readRawMetricsSnapshot, renderRawMermaid } from "./official_raw_metrics_diagnostic-browser-snapshot";
import { readDiagnosticManifest } from "./official_raw_metrics_diagnostic-manifest";
import type { RawMetricsDiagnosticOptions, RawMetricsDiagnosticReceipt } from "./official_raw_metrics_diagnostic-types";
import { OUTPUT_FILES, writeDiagnosticOutputs } from "./official_raw_metrics_diagnostic-output";
export { resolveManifestStagePath } from "./official_raw_metrics_diagnostic-manifest";

const VIEWPORT = { width: 1520, height: 845, deviceScaleFactor: 1 } as const;

export type {
  BBoxObservation,
  CanvasMeasureTextObservation,
  RawMetricsDiagnosticOptions,
  RawMetricsDiagnosticReceipt,
  SvgLengthListObservation,
  SvgTextGeometryObservation,
} from "./official_raw_metrics_diagnostic-types";

export function parseRawMetricsDiagnosticArgs(
  args: readonly string[],
): RawMetricsDiagnosticOptions {
  const { values, positionals } = parseArgs({
    args: [...args],
    options: {
      manifest: { type: "string" },
      "output-dir": { type: "string" },
    },
    strict: true,
    allowPositionals: false,
  });
  if (
    positionals.length !== 0 ||
    typeof values.manifest !== "string" ||
    typeof values["output-dir"] !== "string"
  ) {
    throw new Error(
      "Usage: bun run scripts/mermaid/official_raw_metrics_diagnostic.ts --manifest ABSOLUTE_MANIFEST --output-dir ABSOLUTE_OUTPUT_DIR",
    );
  }
  return {
    manifestPath: path.resolve(values.manifest),
    outputDir: path.resolve(values["output-dir"]),
  };
}

export function isRawSvgUsableForDiagnosis(
  expectedPrimarySvgSha256: string,
  actualRawSvgSha256: string,
): boolean {
  return expectedPrimarySvgSha256 === actualRawSvgSha256;
}

export function buildRawMetricsDiagnosticReceipt(input: {
  slug: string;
  sourceManifestSha256: string;
  canonicalSourceSha256: string;
  expectedPrimarySvgSha256: string;
  actualRawSvgSha256: string;
  bboxCallCount: number;
  canvasMeasureTextCallCount: number;
}): RawMetricsDiagnosticReceipt {
  return {
    schema: "katana-mermaid-raw-metrics-diagnostic-v1",
    diagnosticOnly: true,
    accepted: false,
    slug: input.slug,
    sourceManifestSha256: input.sourceManifestSha256,
    canonicalSourceSha256: input.canonicalSourceSha256,
    expectedPrimarySvgSha256: input.expectedPrimarySvgSha256,
    actualRawSvgSha256: input.actualRawSvgSha256,
    usableForDiagnosis: isRawSvgUsableForDiagnosis(
      input.expectedPrimarySvgSha256,
      input.actualRawSvgSha256,
    ),
    output: {
      svg: OUTPUT_FILES.svg,
      bbox: OUTPUT_FILES.bbox,
      canvas: OUTPUT_FILES.canvas,
    },
    bboxCallCount: input.bboxCallCount,
    canvasMeasureTextCallCount: input.canvasMeasureTextCallCount,
  };
}

export async function runRawMetricsDiagnostic(
  options: RawMetricsDiagnosticOptions,
): Promise<RawMetricsDiagnosticReceipt> {
  const manifest = readDiagnosticManifest(options.manifestPath);
  const sourceManifestSha256 = fileSha256(manifest.manifestPath);
  const renderer = new OfficialMermaidRenderer({
    outputDir: options.outputDir,
    mermaidJs: manifest.mermaidJs,
    mermaidZenumlJs: manifest.mermaidZenumlJs,
    theme: manifest.theme,
    referenceMode: manifest.referenceMode,
    referenceScope: "diagnostic",
  });
  const playwright = await new PlaywrightLoader().load();
  const browser = await playwright.chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  try {
    await page.setContent(renderer.baseHtml(), { waitUntil: "load" });
    await OfficialRendererDeterminism.install(page);
    await page.addScriptTag({ path: manifest.mermaidJs });
    await page.addScriptTag({ path: manifest.mermaidZenumlJs });
    await installRawMetricsObserver(page);
    const rendered = await page.evaluate(renderRawMermaid, {
      config: manifest.mermaidConfig,
      slug: manifest.slug,
      source: manifest.canonicalSource,
    });
    const snapshot = await page.evaluate(readRawMetricsSnapshot);
    const rawSvg = Buffer.from(rendered.svg, "utf8");
    const actualRawSvgSha256 = sha256(rawSvg);
    const receipt = buildRawMetricsDiagnosticReceipt({
      slug: manifest.slug,
      sourceManifestSha256,
      canonicalSourceSha256: sha256(Buffer.from(manifest.canonicalSource, "utf8")),
      expectedPrimarySvgSha256: manifest.primarySvgSha256,
      actualRawSvgSha256,
      bboxCallCount: snapshot.bboxCalls.length,
      canvasMeasureTextCallCount: snapshot.canvasMeasureTextCalls.length,
    });
    writeDiagnosticOutputs(options.outputDir, rawSvg, snapshot, receipt);
    return receipt;
  } finally {
    await page.close();
    await browser.close();
  }
}


if (import.meta.main) {
  try {
    const options = parseRawMetricsDiagnosticArgs(process.argv.slice(2));
    const receipt = await runRawMetricsDiagnostic(options);
    process.stdout.write(`${JSON.stringify(receipt)}\n`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${detail}\n`);
    process.exitCode = 1;
  }
}
