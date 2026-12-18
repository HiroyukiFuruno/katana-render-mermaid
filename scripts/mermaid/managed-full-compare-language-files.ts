import fs from "node:fs";
import path from "node:path";
import type { FixtureSourcePin } from "./managed-full-compare-input";
import { fileSha256 } from "./mermaid-pair-manifest";
import type { PaintProjectedReferenceEvidence } from "./managed-full-compare-results";
import type { FilePin } from "./managed-full-compare-language-types";
import { isNeutralGeometryTargetSlug } from "./reference_svg_geometry";

export function expectedGeometrySlugs(slugs: string[]): string[] {
  return slugs.filter(isNeutralGeometryTargetSlug);
}

export function createEmptyDirectory(directory: string): void {
  fs.mkdirSync(directory, { mode: 0o700 });
  const stat = fs.lstatSync(directory);
  if (stat.isSymbolicLink() || !stat.isDirectory() || fs.realpathSync(directory) !== directory) {
    throw new Error(`Managed output directory is not canonical: ${directory}`);
  }
}

export function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
}

export function filePin(filePath: string): FilePin {
  const stat = fs.statSync(filePath);
  return { path: filePath, sha256: fileSha256(filePath), size: stat.size };
}

export function copyNonemptyFixtures(
  sourceDirectory: string,
  destinationDirectory: string,
  sources: FixtureSourcePin[],
  expectedSlugs: string[],
): void {
  createEmptyDirectory(destinationDirectory);
  const selected = sources.filter((source) => !source.empty);
  if (
    JSON.stringify(selected.map((source) => source.slug).sort()) !== JSON.stringify(expectedSlugs)
  ) {
    throw new Error("Canonical fixture copy selection differs from the pinned nonempty inventory");
  }
  for (const source of selected) {
    const sourcePath = path.join(sourceDirectory, `${source.slug}.md`);
    const destinationPath = path.join(destinationDirectory, `${source.slug}.md`);
    if (source.path !== sourcePath || fileSha256(sourcePath) !== source.markdownSha256) {
      throw new Error(`Canonical fixture changed before raster session creation: ${source.slug}`);
    }
    fs.copyFileSync(sourcePath, destinationPath, fs.constants.COPYFILE_EXCL);
    if (fileSha256(destinationPath) !== source.markdownSha256) {
      throw new Error(`Canonical fixture copy differs from its source pin: ${source.slug}`);
    }
  }
  const copiedNames = fs.readdirSync(destinationDirectory).sort();
  if (
    copiedNames.length !== expectedSlugs.length ||
    copiedNames.some((name, index) => name !== `${expectedSlugs[index]}.md`)
  ) {
    throw new Error("Canonical fixture copy does not contain the exact nonempty inventory");
  }
}

export function assertProjectedEvidenceEnvelope(contextValue: unknown, evidencePath: string): void {
  if (typeof contextValue !== "object" || contextValue === null) {
    throw new Error("Paint-projected reference report context is invalid");
  }
  const evidenceRef = Reflect.get(contextValue, "paintProjectedReferenceEvidence");
  if (
    typeof evidenceRef !== "object" ||
    evidenceRef === null ||
    Reflect.get(evidenceRef, "path") !== path.basename(evidencePath) ||
    Reflect.get(evidenceRef, "sha256") !== fileSha256(evidencePath)
  ) {
    throw new Error("Paint-projected reference evidence differs from the score context pin");
  }
}

export function assertPaintProjectedReferenceFilePins(
  evidence: PaintProjectedReferenceEvidence,
  comparisonDirectory: string,
  officialDirectory: string,
  candidatePngDirectory: string,
  candidateSvgDirectory: string,
  projectedDirectory = comparisonDirectory,
  candidatePngBySlug?: ReadonlyMap<string, { path: string; sha256: string }>,
): void {
  const derivativeDirectory = path.join(
    projectedDirectory,
    "paint-projected-reference",
  );
  for (const pair of evidence.pairs) {
    const stem = pair.slug;
    assertPinnedFile(
      pair.official.svgPath,
      path.join(officialDirectory, `${stem}.svg`),
      pair.official.svgSha256,
    );
    assertPinnedFile(
      pair.official.sourcePngPath,
      path.join(officialDirectory, `${stem}.png`),
      pair.official.sourcePngSha256,
    );
    assertPinnedFile(
      pair.candidate.svgPath,
      path.join(candidateSvgDirectory, `${stem}.svg`),
      pair.candidate.svgSha256,
    );
    const candidatePng = candidatePngBySlug?.get(stem);
    assertPinnedFile(
      pair.candidate.sourcePngPath,
      candidatePng?.path ?? path.join(candidatePngDirectory, `${stem}.png`),
      candidatePng?.sha256 ?? pair.candidate.sourcePngSha256,
    );
    assertPinnedFile(
      pair.projectedReference.svgPath,
      path.join(derivativeDirectory, `${stem}-reference.svg`),
      pair.projectedReference.svgSha256,
    );
    assertPinnedFile(
      pair.projectedReference.pngPath,
      path.join(derivativeDirectory, `${stem}-reference.png`),
      pair.projectedReference.pngSha256,
    );
  }
  assertPinnedFile(
    evidence.browser.executablePath,
    evidence.browser.executablePath,
    evidence.browser.executableSha256,
  );
}

function assertPinnedFile(actualPath: string, expectedPath: string, expectedSha256: string): void {
  const resolved = path.resolve(actualPath);
  if (resolved !== path.resolve(expectedPath)) {
    throw new Error(`Paint-projected reference path differs: ${actualPath}`);
  }
  const stat = fs.lstatSync(resolved);
  if (!stat.isFile() || stat.isSymbolicLink() || fileSha256(resolved) !== expectedSha256) {
    throw new Error(`Paint-projected reference file pin differs: ${resolved}`);
  }
}
