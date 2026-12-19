import { isDeepStrictEqual } from "node:util";
import type { JsonValue } from "./mermaid-pair-manifest";
import { configValue, recordValue } from "./reference_pair_repository_values";

export function validateStrictCaptureContext(
  slug: string,
  official: JsonValue,
  candidate: JsonValue,
  scope: "formal" | "diagnostic" | undefined,
) {
  const current = "raw-svg-viewbox-viewport-before-assignment-v1";
  const officialPolicy = configValue(official, "captureResize"),
    candidatePolicy = configValue(candidate, "captureResize");
  if (
    scope === "formal" &&
    (officialPolicy !== current || candidatePolicy !== current)
  ) {
    throw new Error(
      `Strict formal capture requires raw viewport policy for ${slug}`,
    );
  }
  for (const key of [
    "theme",
    "captureResize",
    "sourceFontUrls",
    "externalImageWaitPolicy",
  ] as const) {
    if (
      !isDeepStrictEqual(
        configValue(official, key),
        configValue(candidate, key),
      )
    ) {
      throw new Error(`Strict capture context mismatch for ${slug}: ${key}`);
    }
  }
  const officialViewport = configValue(official, "viewport"),
    candidateViewport = configValue(candidate, "viewport");
  if (officialPolicy !== current) {
    if (!isDeepStrictEqual(officialViewport, candidateViewport)) {
      throw new Error(`Strict capture context mismatch for ${slug}: viewport`);
    }
    return;
  }
  const officialScale = strictViewportScale(officialViewport),
    candidateScale = strictViewportScale(candidateViewport);
  if (officialScale !== candidateScale) {
    throw new Error(
      `Strict capture context mismatch for ${slug}: deviceScaleFactor`,
    );
  }
}

export function validateStrictOfficialSourceProvenance(input: {
  slug: string;
  document: JsonValue;
  sourceSvgSha256: string;
  fenceSource: string;
  canonicalSource: string;
  expected: {
    originalFenceSourceSha256: string;
    canonicalSourceSha256: string;
    originalFenceLanguage: string | undefined;
    sourceAdapterPolicy: string;
    sourceMarkdownSha256: string;
    referenceScope: "formal" | "diagnostic";
  };
}) {
  const document = recordValue(input.document, "document");
  const fixture = recordValue(document.fixture ?? null, "fixture");
  const sources = recordValue(document.sources ?? null, "sources");
  const rendererAssets = recordValue(
    document.rendererAssets ?? null,
    "renderer assets",
  );
  const stages = recordValue(document.stages ?? null, "stages");
  const raw = recordValue(stages.rawMermaid ?? null, "raw stage");
  const restored = recordValue(stages.restored ?? null, "restored stage");
  const normalized = recordValue(stages.normalized ?? null, "normalized stage");
  const runtimeScripts = rendererAssets.runtimeScripts;
  const rawSha = stringValue(raw.sha256, "raw stage hash");
  if (
    document.schema !== "katana-mermaid-render-provenance-v1" ||
    document.diagnosticOnly !== true ||
    document.accepted !== false ||
    document.referenceMode !== "strictVendorOriginal" ||
    document.referenceScope !== input.expected.referenceScope ||
    document.primaryStage !== "rawMermaid" ||
    document.primarySvgSha256 !== rawSha ||
    rawSha !== input.sourceSvgSha256 ||
    restored.sha256 !== rawSha ||
    normalized.sha256 !== rawSha ||
    !Array.isArray(runtimeScripts) ||
    runtimeScripts.length !== 0
  ) {
    throw new Error(
      `Official strict stage provenance is inconsistent for ${input.slug}`,
    );
  }
  if (
    fixture.capturedFenceSource !== input.fenceSource ||
    fixture.capturedFenceSourceSha256 !==
      input.expected.originalFenceSourceSha256 ||
    fixture.originalSource !== input.canonicalSource ||
    fixture.canonicalSource !== input.canonicalSource ||
    fixture.canonicalSourceSha256 !== input.expected.canonicalSourceSha256 ||
    fixture.sourceAdapterPolicy !== input.expected.sourceAdapterPolicy ||
    fixture.fenceLanguage !== (input.expected.originalFenceLanguage ?? null) ||
    fixture.markdownSha256 !== input.expected.sourceMarkdownSha256 ||
    sources.preprocessed !== input.canonicalSource ||
    sources.preprocessedSha256 !== input.expected.canonicalSourceSha256 ||
    sources.renderInput !== input.canonicalSource ||
    sources.renderInputSha256 !== input.expected.canonicalSourceSha256
  ) {
    throw new Error(
      `Official strict source provenance does not match fixture ${input.slug}`,
    );
  }
}

function strictViewportScale(value: JsonValue | undefined): number {
  const viewport = recordValue(value ?? null, "capture viewport");
  if (
    typeof viewport.width !== "number" ||
    !Number.isSafeInteger(viewport.width) ||
    viewport.width <= 0 ||
    typeof viewport.height !== "number" ||
    !Number.isSafeInteger(viewport.height) ||
    viewport.height <= 0 ||
    typeof viewport.deviceScaleFactor !== "number" ||
    !Number.isFinite(viewport.deviceScaleFactor) ||
    viewport.deviceScaleFactor <= 0
  ) {
    throw new Error("Invalid strict capture viewport");
  }
  return viewport.deviceScaleFactor;
}

function stringValue(value: JsonValue | undefined, label: string): string {
  if (typeof value !== "string")
    throw new Error(`Invalid strict provenance ${label}`);
  return value;
}
