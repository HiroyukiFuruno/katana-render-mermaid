import fs from "node:fs";
import path from "node:path";
import {
  fileSha256,
  type JsonValue,
  parseJsonValue,
  sha256,
} from "katana-render-validation/native-build/file-records";

import { decodePng, verifyPngFile } from "./mermaid-pair-image";
import {
  requireReferenceMode,
  requireStrictRenderedPair,
  verifyMermaidPairFiles,
} from "./mermaid-pair-files";
import {
  assertPairTargetsSafe,
  commitPair,
  createAttemptWorkspace,
  pairPaths,
  rollbackPair,
  writeStagedPair,
} from "./mermaid-pair-storage";
import { validateRuntimeAssets } from "./mermaid-pair-runtime-assets";
import type { MermaidPairInput, MermaidPairManifest } from "./mermaid-pair-types";

export { fileSha256, type JsonValue, parseJsonValue, sha256 };
export type { MermaidPairInput, MermaidPairManifest } from "./mermaid-pair-types";
export {
  requireReferenceMode,
  requireStrictRenderedPair,
  verifyMermaidPairFiles,
} from "./mermaid-pair-files";

export function publishMermaidPair(input: MermaidPairInput): MermaidPairManifest {
  assertSafeSlug(input.slug);
  fs.mkdirSync(input.directory, { recursive: true });
  const paths = pairPaths(input.directory, input.slug);
  assertPairTargetsSafe(paths);
  validateRuntimeAssets(input.runtimeAssets);
  const widthHeight = decodePng(input.png);
  const manifest: MermaidPairManifest = {
    schema: "katana-mermaid-image-pair-v1",
    diagnosticOnly: true,
    accepted: false,
    slug: input.slug,
    role: input.role,
    sourceSvgSha256: sha256(input.sourceSvg),
    renderedSvgSha256: sha256(input.renderedSvg),
    renderedSvgMatchesSource: input.sourceSvg.equals(input.renderedSvg),
    pngSha256: sha256(input.png),
    png: widthHeight,
    provenance: input.provenance,
    config: input.config,
    configSha256: sha256(Buffer.from(JSON.stringify(input.config))),
    runtimeAssets: input.runtimeAssets,
  };
  const parent = createAttemptWorkspace(input);
  const staged = {
    svg: path.join(parent, `${input.slug}.svg`),
    renderedSvg: path.join(parent, `${input.slug}.rendered.svg`),
    png: path.join(parent, `${input.slug}.png`),
    manifest: path.join(parent, `${input.slug}.pair.json`),
  };
  const backups = new Map<string, string | null>();
  let committed = false;
  try {
    writeStagedPair(staged, input, manifest);
    verifyPngFile(staged.png, widthHeight);
    commitPair(paths, staged, parent, backups);
    verifyMermaidPair(input.directory, input.slug, input.role);
    committed = true;
    return manifest;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    try {
      rollbackPair(paths, backups, parent);
    } catch (rollbackError) {
      const rollbackDetail =
        rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
      throw new Error(
        `Mermaid pair publication failed; rollback failed and attempt is retained at ${parent}: ${detail}; ${rollbackDetail}`,
      );
    }
    throw new Error(
      `Mermaid pair publication failed; previous pair restored and attempt retained at ${parent}: ${detail}`,
    );
  } finally {
    if (committed) fs.rmSync(parent, { recursive: true, force: true });
  }
}

export function verifyMermaidPair(
  directory: string,
  slug: string,
  role: MermaidPairManifest["role"],
): MermaidPairManifest {
  const manifest = verifyMermaidPairFiles(directory, slug, role);
  validateRuntimeAssets(manifest.runtimeAssets);
  return manifest;
}

function assertSafeSlug(slug: string) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || slug === "." || slug === "..") {
    throw new Error(`Unsafe Mermaid fixture slug: ${slug}`);
  }
}
