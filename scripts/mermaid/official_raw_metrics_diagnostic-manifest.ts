import fs from "node:fs";
import path from "node:path";
import { DiagramTheme } from "./diagram_theme";
import { fileSha256, parseJsonValue, sha256 } from "./mermaid-pair-manifest";
import { canonicalRegularFile } from "./native-build-receipt";
import { referenceMode } from "./official-reference-mode";
import type { DiagnosticManifest } from "./official_raw_metrics_diagnostic-types";
import { parseMermaidConfig, readPinnedAsset, objectValue, objectField, stringField, booleanField, shaField } from "./official_raw_metrics_diagnostic_manifest_fields";

export function readDiagnosticManifest(manifestPath: string): DiagnosticManifest {
  const canonicalManifestPath = canonicalRegularFile(path.resolve(manifestPath), "manifest");
  const root = objectValue(
    parseJsonValue(fs.readFileSync(canonicalManifestPath, "utf8"), "official renderer provenance"),
    "official renderer provenance",
  );
  if (stringField(root, "schema", "manifest schema") !== "katana-mermaid-render-provenance-v1") {
    throw new Error("Unsupported official renderer provenance schema");
  }
  if (booleanField(root, "diagnosticOnly", "manifest diagnosticOnly") !== true) {
    throw new Error("Official renderer provenance must be diagnostic-only");
  }
  if (booleanField(root, "accepted", "manifest accepted") !== false) {
    throw new Error("Official renderer provenance must not be accepted");
  }
  const fixture = objectField(root, "fixture", "fixture");
  const slug = stringField(fixture, "slug", "fixture slug");
  const canonicalSource = stringField(fixture, "canonicalSource", "canonical source");
  if (slug.trim() === "" || canonicalSource.trim() === "") {
    throw new Error("Official renderer provenance requires canonical source and slug");
  }
  if (
    sha256(Buffer.from(canonicalSource, "utf8")) !==
    shaField(fixture, "canonicalSourceSha256", "canonical source")
  ) {
    throw new Error("Official renderer canonical source digest differs");
  }
  const config = objectField(root, "config", "config");
  const mermaidConfig = parseMermaidConfig(objectField(config, "mermaid", "Mermaid config"));
  const themeRecord = objectField(root, "theme", "theme");
  const theme = DiagramTheme.parse(stringField(themeRecord, "name", "theme name")).name;
  if (mermaidConfig.theme !== DiagramTheme.parse(theme).mermaidTheme) {
    throw new Error("Official renderer theme and Mermaid config theme differ");
  }
  const referenceModeValue = referenceMode(stringField(root, "referenceMode", "reference mode"));
  const referenceScope = stringField(root, "referenceScope", "reference scope");
  if (referenceScope !== "formal" && referenceScope !== "diagnostic") {
    throw new Error(`Unsupported reference scope: ${referenceScope}`);
  }
  const primaryStage = stringField(root, "primaryStage", "primary stage");
  if (primaryStage !== "rawMermaid") {
    throw new Error("Raw metrics diagnostic requires a rawMermaid primary stage");
  }
  const primarySvgSha256 = shaField(root, "primarySvgSha256", "primary SVG");
  const assets = objectField(root, "rendererAssets", "renderer assets");
  const mermaidJs = readPinnedAsset(
    objectField(assets, "mermaid", "Mermaid asset"),
    "Mermaid asset",
  );
  const mermaidZenumlJs = readPinnedAsset(
    objectField(assets, "zenuml", "ZenUML asset"),
    "ZenUML asset",
  );
  const rawStage = objectField(
    objectField(root, "stages", "stages"),
    "rawMermaid",
    "raw SVG stage",
  );
  const rawStagePath = resolveManifestStagePath(
    canonicalManifestPath,
    stringField(rawStage, "path", "raw SVG stage path"),
  );
  if (fileSha256(rawStagePath) !== shaField(rawStage, "sha256", "raw SVG stage")) {
    throw new Error("Official renderer raw SVG stage digest differs");
  }
  if (fileSha256(rawStagePath) !== primarySvgSha256) {
    throw new Error("Official renderer primary SVG digest differs from raw SVG stage");
  }
  return {
    manifestPath: canonicalManifestPath,
    slug,
    canonicalSource,
    mermaidConfig,
    theme,
    referenceMode: referenceModeValue,
    mermaidJs,
    mermaidZenumlJs,
    primarySvgSha256,
  };
}

export function resolveManifestStagePath(manifestPath: string, stagePath: string): string {
  const manifestDirectory = path.dirname(manifestPath);
  const resolved = path.isAbsolute(stagePath)
    ? path.resolve(stagePath)
    : path.resolve(manifestDirectory, stagePath);
  const relative = path.relative(manifestDirectory, resolved);
  if (relative === "" || relative === ".." || relative.startsWith(`..${path.sep}`)) {
    throw new Error("Raw SVG stage path escapes provenance manifest directory");
  }
  return canonicalRegularFile(resolved, "raw SVG stage");
}
