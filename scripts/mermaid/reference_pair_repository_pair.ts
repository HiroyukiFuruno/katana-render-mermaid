import { createHash } from "node:crypto";
import fs from "node:fs";
import { FixtureRepository } from "./diagram_update_fixtures";
import { readHistoricalOfficialPair } from "./reference_pair_repository_historical";
import {
  requireReferenceMode,
  requireStrictRenderedPair,
  sha256,
  type JsonValue,
  verifyMermaidPair,
} from "./mermaid-pair-manifest";
import {
  validateStrictCaptureContext,
  validateStrictOfficialSourceProvenance,
} from "./reference_pair_repository_provenance";
import type {
  ReferencePair,
  ReferencePairRepositoryState,
} from "./reference_pair_repository_types";
import { configValue } from "./reference_pair_repository_values";

export function validatePair(
  state: ReferencePairRepositoryState,
  pair: ReferencePair,
) {
  const { options } = state;
  for (const filePath of [pair.officialPath, pair.katanaPath]) {
    if (!fs.existsSync(filePath))
      throw new Error(`Mermaid fixture inventory missing image: ${filePath}`);
  }
  const official = state.rasterBinding?.isHistoricalOfficial()
    ? readHistoricalOfficialPair(state, pair.slug)
    : verifyMermaidPair(options.officialDir, pair.slug, "official");
  const candidate = verifyMermaidPair(
    options.katanaDir,
    pair.slug,
    "candidate",
  );
  if (
    options.referenceMode !== undefined &&
    options.referenceScope !== undefined
  ) {
    requireReferenceMode(
      official,
      options.referenceMode,
      options.referenceScope,
    );
    requireReferenceMode(
      candidate,
      options.referenceMode,
      options.referenceScope,
    );
  }
  if (options.referenceMode === "strictVendorOriginal") {
    requireStrictRenderedPair(official);
    requireStrictRenderedPair(candidate);
    validateCanonicalSourceBinding(state, pair.slug, official, candidate);
    validateStrictCaptureContext(
      pair.slug,
      official.config,
      candidate.config,
      options.referenceScope,
    );
  }
  const candidateSvgPath = pair.katanaSvgPath;
  if (
    !fs.existsSync(candidateSvgPath) ||
    fs.lstatSync(candidateSvgPath).isSymbolicLink()
  ) {
    throw new Error(
      `Mermaid fixture inventory missing or unsafe candidate SVG: ${candidateSvgPath}`,
    );
  }
  const candidateSvgSha = createHash("sha256")
    .update(fs.readFileSync(candidateSvgPath))
    .digest("hex");
  if (candidateSvgSha !== candidate.sourceSvgSha256) {
    throw new Error(
      `Mermaid candidate SVG differs from rasterized source for ${pair.slug}`,
    );
  }
  return { official, candidate };
}

function validateCanonicalSourceBinding(
  state: ReferencePairRepositoryState,
  slug: string,
  official: ReturnType<typeof verifyMermaidPair>,
  candidate: ReturnType<typeof verifyMermaidPair>,
) {
  const { options } = state;
  if (options.fixturesDir === undefined) {
    throw new Error(`Strict source binding has no fixture directory: ${slug}`);
  }
  const fixture = new FixtureRepository(options.fixturesDir).read(`${slug}.md`);
  const fenceSource = fixture.originalFenceSource;
  const canonicalSource = fixture.canonicalSource;
  if (fenceSource === undefined || canonicalSource === undefined) {
    throw new Error(`Strict source binding is incomplete for ${slug}`);
  }
  const expected = {
    originalFenceSourceSha256: sha256(Buffer.from(fenceSource, "utf8")),
    canonicalSourceSha256: sha256(Buffer.from(canonicalSource, "utf8")),
    originalFenceLanguage: fixture.fenceLanguage,
    sourceAdapterPolicy:
      fixture.fenceLanguage === "zenuml"
        ? "zenuml-prefix-v1"
        : "mermaid-fence-lines-v1",
    sourceMarkdownSha256: sha256(Buffer.from(fixture.markdown, "utf8")),
    referenceScope: options.referenceScope ?? "formal",
  };
  for (const [key, value] of Object.entries(expected)) {
    if (
      configValue(official.config, key) !== value ||
      configValue(candidate.config, key) !== value
    ) {
      throw new Error(`Strict source binding mismatch for ${slug}: ${key}`);
    }
  }
  validateNativePairBinding(state, slug, candidate);
  validateStrictOfficialSourceProvenance({
    slug,
    document: official.provenance.document,
    sourceSvgSha256: official.sourceSvgSha256,
    fenceSource,
    canonicalSource,
    expected,
  });
}

function validateNativePairBinding(
  state: ReferencePairRepositoryState,
  slug: string,
  candidate: ReturnType<typeof verifyMermaidPair>,
) {
  const nativeBinding = state.nativeBindings.get(slug);
  if (nativeBinding === undefined)
    throw new Error(`Strict native render binding is missing ${slug}`);
  const nativeExpected = {
    nativeRenderBindingsSha256: nativeBinding.receiptSha256,
    nativeRenderBinarySha256: nativeBinding.receipt.binarySha256After,
    nativeSourceParserSha256: nativeBinding.receipt.sourceParserSha256After,
    nativeInputMarkdownSha256: nativeBinding.row.inputMarkdownSha256,
    nativeOutputSvgSha256: nativeBinding.row.outputSvgSha256,
  };
  for (const [key, value] of Object.entries(nativeExpected)) {
    if (configValue(candidate.config, key) !== value) {
      throw new Error(`Strict native render pair binding mismatch for ${slug}`);
    }
  }
}

export type { JsonValue };
