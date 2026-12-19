import fs from "node:fs";

import { sha256 } from "katana-render-validation/native-build/file-records";
import { parsePairManifest } from "./mermaid-pair-json";
import { verifyPngFile } from "./mermaid-pair-image";
import { pairPaths } from "./mermaid-pair-storage";
import type { MermaidPairManifest } from "./mermaid-pair-types";

export function verifyMermaidPairFiles(
  directory: string,
  slug: string,
  role: MermaidPairManifest["role"],
): MermaidPairManifest {
  assertSafeSlug(slug);
  if (fs.lstatSync(directory).isSymbolicLink()) {
    throw new Error(`Mermaid pair directory must not be a symlink: ${directory}`);
  }
  const paths = pairPaths(directory, slug);
  for (const filePath of Object.values(paths)) {
    if (!fs.existsSync(filePath) || fs.lstatSync(filePath).isSymbolicLink()) {
      throw new Error(`Mermaid pair is incomplete or unsafe for ${slug}: ${filePath}`);
    }
  }
  const manifest = parsePairManifest(fs.readFileSync(paths.manifest, "utf8"));
  if (!manifest.provenance.path.startsWith("embedded:")) {
    throw new Error(`Mermaid pair provenance must be embedded for ${slug}`);
  }
  const svg = fs.readFileSync(paths.svg);
  const renderedSvg = fs.readFileSync(paths.renderedSvg);
  const png = fs.readFileSync(paths.png);
  if (
    manifest.schema !== "katana-mermaid-image-pair-v1" ||
    manifest.slug !== slug ||
    manifest.role !== role ||
    manifest.diagnosticOnly !== true ||
    manifest.accepted !== false ||
    manifest.sourceSvgSha256 !== sha256(svg) ||
    manifest.renderedSvgSha256 !== sha256(renderedSvg) ||
    manifest.renderedSvgMatchesSource !== svg.equals(renderedSvg) ||
    manifest.pngSha256 !== sha256(png) ||
    manifest.configSha256 !== sha256(Buffer.from(JSON.stringify(manifest.config))) ||
    manifest.provenance.sha256 !== sha256(Buffer.from(JSON.stringify(manifest.provenance.document)))
  ) {
    throw new Error(`Mermaid pair manifest does not match its files for ${slug}`);
  }
  verifyPngFile(paths.png, manifest.png);
  return manifest;
}

export function requireStrictRenderedPair(manifest: MermaidPairManifest) {
  if (!manifest.renderedSvgMatchesSource) {
    throw new Error(`Mermaid strict pair rejected ${manifest.slug}: rendered SVG bytes differ`);
  }
}

export function requireReferenceMode(manifest: MermaidPairManifest, mode: string, scope: string) {
  const config = manifest.config;
  if (
    typeof config !== "object" ||
    config === null ||
    Array.isArray(config) ||
    config.referenceMode !== mode ||
    config.referenceScope !== scope
  ) {
    throw new Error(`Mermaid pair has incompatible reference mode or scope: ${manifest.slug}`);
  }
}

function assertSafeSlug(slug: string) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || slug === "." || slug === "..") {
    throw new Error(`Unsafe Mermaid fixture slug: ${slug}`);
  }
}
