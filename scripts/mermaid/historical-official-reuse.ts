import {
  type JsonValue,
  type MermaidPairManifest,
  requireReferenceMode,
  requireStrictRenderedPair,
  sha256,
  verifyMermaidPairFiles,
} from "./mermaid-pair-manifest";
import type { OfficialReferenceIdentity } from "./historical-official-plan";
import type { RasterBindingRow } from "./raster-production-binding";

export interface HistoricalOfficialInput {
  directory: string;
  slug: string;
  trustedRow: Pick<
    RasterBindingRow,
    | "slug"
    | "sourceSvgSha256"
    | "renderedSvgSha256"
    | "pngSha256"
    | "publishedPngSha256"
    | "configSha256"
    | "provenanceSha256"
  >;
  fixtureSha256: string;
  mermaidJsSha256: string;
  mermaidZenumlJsSha256: string;
}

function record(value: JsonValue | undefined): { [key: string]: JsonValue } {
  if (value === undefined || value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Historical official provenance is incomplete");
  }
  return value;
}

// producer証跡と残るcapture検査は呼出側で検証し、単独で品質合格にしない。
export function verifyHistoricalOfficialReuseInputs(input: HistoricalOfficialInput) {
  const pair = verifyMermaidPairFiles(input.directory, input.slug, "official");
  verifyHistoricalOfficialManifest(input, pair);
  return pair;
}

// 画像を開かずに不一致を早期検出する。画像本体の判定は採点時に行う。
export function verifyHistoricalOfficialManifest(
  input: HistoricalOfficialInput,
  pair: MermaidPairManifest,
): void {
  const row = input.trustedRow;
  if (
    pair.role !== "official" ||
    pair.slug !== input.slug ||
    !pair.provenance.path.startsWith("embedded:") ||
    row.slug !== pair.slug ||
    row.sourceSvgSha256 !== pair.sourceSvgSha256 ||
    row.renderedSvgSha256 !== pair.renderedSvgSha256 ||
    row.pngSha256 !== pair.pngSha256 ||
    row.publishedPngSha256 !== pair.pngSha256 ||
    row.configSha256 !== pair.configSha256 ||
    row.provenanceSha256 !== pair.provenance.sha256 ||
    row.configSha256 !== sha256(Buffer.from(JSON.stringify(pair.config))) ||
    row.provenanceSha256 !== sha256(Buffer.from(JSON.stringify(pair.provenance.document)))
  ) {
    throw new Error("Historical official pair differs from trusted receipt");
  }
  requireReferenceMode(pair, "strictVendorOriginal", "formal");
  requireStrictRenderedPair(pair);
  const identity = historicalOfficialIdentity(pair);
  if (
    identity.fixtureSha256 !== input.fixtureSha256 ||
    identity.mermaidJsSha256 !== input.mermaidJsSha256 ||
    identity.mermaidZenumlJsSha256 !== input.mermaidZenumlJsSha256
  ) {
    throw new Error("Historical official inputs differ from current inputs");
  }
}

// The manifest alone is not trusted; the caller still verifies its receipt and images.
export function historicalOfficialIdentity(pair: MermaidPairManifest): OfficialReferenceIdentity {
  const config = record(pair.config);
  const document = record(pair.provenance.document);
  const fixture = record(document.fixture);
  const assets = record(document.rendererAssets);
  const mermaid = record(assets.mermaid);
  const zenuml = record(assets.zenuml);
  const fixtureSha256 = config.sourceMarkdownSha256;
  const mermaidJsSha256 = mermaid.sha256;
  const mermaidZenumlJsSha256 = zenuml.sha256;
  if (
    typeof fixtureSha256 !== "string" || typeof mermaidJsSha256 !== "string" ||
    typeof mermaidZenumlJsSha256 !== "string" ||
    ![fixtureSha256, mermaidJsSha256, mermaidZenumlJsSha256].every(
      (sha) => /^[a-f0-9]{64}$/.test(sha),
    ) ||
    fixture.markdownSha256 !== fixtureSha256
  ) {
    throw new Error("Historical official inputs differ from current inputs");
  }
  return { slug: pair.slug, fixtureSha256, mermaidJsSha256, mermaidZenumlJsSha256 };
}
