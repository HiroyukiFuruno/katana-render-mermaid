import fs from "node:fs";
import path from "node:path";
import type { Fixture } from "./diagram_update_fixtures";
import { fileSha256, parseJsonValue, sha256 } from "./mermaid-pair-manifest";
import type { VerifiedNativeRenderBinding } from "./native-render-provenance";
import { SvgSourceFonts } from "./rasterize_svg_fonts";
import type { CliParsedOptions } from "./rasterize-svg-cli";

type PairViewport = { width: number; height: number } | null;

export function createSvgPairConfig(
  options: CliParsedOptions,
  themeName: string,
  fixture: Fixture | undefined,
  svg: string,
  viewport: PairViewport,
  nativeBindings: Map<string, VerifiedNativeRenderBinding>,
) {
  const packageJson = parseJsonValue(
    fs.readFileSync(path.resolve("node_modules/playwright/package.json"), "utf8"),
    "Playwright package metadata",
  );
  if (
    typeof packageJson !== "object" ||
    packageJson === null ||
    Array.isArray(packageJson) ||
    typeof packageJson.version !== "string"
  )
    throw new Error("Playwright package metadata has no version");
  const strict = options.referenceMode === "strictVendorOriginal";
  const binding = strict ? nativeBindingConfig(fixture, nativeBindings) : {};
  return {
    theme: themeName,
    viewport: { ...(viewport ?? { width: 1520, height: 845 }), deviceScaleFactor: 1 },
    initialViewport: { width: 1520, height: 845, deviceScaleFactor: 1 },
    captureResize: strict
      ? "raw-svg-viewbox-viewport-before-assignment-v1"
      : "svg-viewbox-or-dimensions-ceil-plus-24px-padding-v1",
    sourceFontUrls: strict ? [] : SvgSourceFonts.urls(svg),
    externalImageWaitPolicy: strict
      ? "svg-image-load-decode-positive-dimensions-and-frame-v2"
      : null,
    nodeVersion: process.version,
    bunVersion: process.versions.bun ?? null,
    playwrightVersion: packageJson.version,
    referenceMode: options.referenceMode,
    referenceScope: options.referenceScope,
    originalFenceLanguage: fixture?.fenceLanguage ?? null,
    originalFenceSourceSha256:
      fixture?.originalFenceSource === undefined
        ? null
        : sha256(Buffer.from(fixture.originalFenceSource)),
    canonicalSourceSha256:
      fixture?.canonicalSource === undefined ? null : sha256(Buffer.from(fixture.canonicalSource)),
    sourceAdapterPolicy:
      fixture?.fenceLanguage === "zenuml" ? "zenuml-prefix-v1" : "mermaid-fence-lines-v1",
    sourceMarkdownSha256: fixture === undefined ? null : fileSha256(fixture.filePath),
    ...binding,
  };
}

function nativeBindingConfig(
  fixture: Fixture | undefined,
  nativeBindings: Map<string, VerifiedNativeRenderBinding>,
) {
  if (!fixture) throw new Error("Strict native render binding requires a fixture");
  const binding = nativeBindings.get(fixture.slug);
  if (!binding) throw new Error(`Strict native render binding is missing ${fixture.slug}`);
  return {
    nativeRenderBindingsSha256: binding.receiptSha256,
    nativeRenderBinarySha256: binding.receipt.binarySha256After,
    nativeSourceParserSha256: binding.receipt.sourceParserSha256After,
    nativeInputMarkdownSha256: binding.row.inputMarkdownSha256,
    nativeOutputSvgSha256: binding.row.outputSvgSha256,
  };
}
