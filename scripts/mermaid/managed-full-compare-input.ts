import fs from "node:fs";
import path from "node:path";
import { managedFullCompareRequestSchema, type ManagedFullCompareRequest, type LanguageName } from "./managed-full-compare-input-schema";
import { captureCanonicalFixtureSources } from "./managed-full-compare-fixture-inputs";
import {
  allFilePins, allDirectories, assertCanonicalDirectory, assertFilePin, assertExecutableProbeBinary,
  directoryIdentity, sameDirectoryIdentity,
} from "./managed-full-compare-input-pins";
import { readOfficialRequestLayers } from "./managed-full-official-layers";
export { managedFullCompareRequestSchema, captureCanonicalFixtureSources };
export type { ManagedFullCompareRequest, LanguageName };
import { mermaidOwnerProfile } from "./owner-profile";
import { fileSha256 } from "./mermaid-pair-manifest";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { type RasterFileIdentity, sameRasterFileIdentity } from "./raster-production-binding";
import { readPinnedRasterSessionConfig, RasterProductionSession } from "./raster-production-session";

export interface PinnedInputs {
  files: Map<string, RasterFileIdentity>;
  directories: Map<string, DirectoryIdentity>;
  fixtureSources: Record<LanguageName, FixtureSourcePin[]>;
}

export interface FixtureSourcePin {
  slug: string;
  path: string;
  markdownSha256: string;
  originalFenceSourceSha256: string;
  canonicalSourceSha256: string;
  empty: boolean;
}

export interface LanguageFixtureInventory {
  slugs: string[];
  sources: FixtureSourcePin[];
}

export interface DirectoryIdentity {
  path: string;
  dev: string;
  ino: string;
  mode: number;
  mtimeNs: string;
  ctimeNs: string;
}

export function parseManagedFullCompareRequest(value: unknown): ManagedFullCompareRequest {
  return managedFullCompareRequestSchema.parse(value);
}

export function validatePinnedInputs(request: ManagedFullCompareRequest): PinnedInputs {
  assertCanonicalDirectory(request.repositoryRoot, "repository root");
  if (request.binary !== path.join(request.repositoryRoot, "target/debug", mermaidOwnerProfile.binaryName)) {
    throw new Error("Managed full-run binary must use the canonical workspace target path");
  }
  assertManagedOutputRoot(request.outputRoot, request.repositoryRoot);
  const filePins = allFilePins(request);
  const files = new Map<string, RasterFileIdentity>();
  for (const pin of filePins.values()) files.set(pin.path, assertFilePin(pin));
  for (const language of ["en", "ja"] as const) {
    const probe = request.languages[language].nativeFrameCapture?.probeBinary;
    if (probe !== undefined) assertExecutableProbeBinary(probe.path, language);
  }
  const ignoreFile = path.join(request.repositoryRoot, ".gitignore");
  const ignoreIdentity = assertFilePin({ path: ignoreFile, sha256: fileSha256(ignoreFile) });
  if (files.has(ignoreFile)) throw new Error("Repository ignore file conflicts with an input pin");
  files.set(ignoreFile, ignoreIdentity);
  const fixtureSources = {
    en: captureCanonicalFixtureSources(request.repositoryRoot, "en", files).sources,
    ja: captureCanonicalFixtureSources(request.repositoryRoot, "ja", files).sources,
  };
  const directories = allDirectories(request);
  return { files, directories, fixtureSources };
}

export function validateFreshInputState(
  request: ManagedFullCompareRequest,
  pins: PinnedInputs,
): void {
  for (const [filePath, expected] of pins.files) {
    if (!sameRasterFileIdentity(expected, physicalFileIdentity(filePath))) {
      throw new Error(`Input file identity changed: ${filePath}`);
    }
  }
  for (const [directoryPath, expected] of pins.directories) {
    if (!sameDirectoryIdentity(expected, directoryIdentity(directoryPath))) {
      throw new Error(`Input directory changed: ${directoryPath}`);
    }
  }
  if (fileSha256(request.sourceManifest.path) !== request.sourceManifest.sha256) {
    throw new Error("Expected source manifest changed during full comparison");
  }
}

export function validateLanguageInventory(
  request: ManagedFullCompareRequest,
  language: LanguageName,
  expectedSources: FixtureSourcePin[],
): LanguageFixtureInventory {
  const input = request.languages[language];
  const sourceRoot = path.join(request.repositoryRoot, "tests/fixtures/mermaid", language);
  if (input.fixtures !== sourceRoot) {
    throw new Error(`${language} fixture path must be the canonical repository source`);
  }
  assertCanonicalDirectory(input.fixtures, `${language} fixtures`);
  assertCanonicalDirectory(input.officialPairDirectory, `${language} official pairs`);
  const inventory = captureCanonicalFixtureSources(request.repositoryRoot, language);
  if (JSON.stringify(inventory.sources) !== JSON.stringify(expectedSources)) {
    throw new Error(`${language} fixture source hashes changed after initial pinning`);
  }
  const slugs = inventory.slugs;
  const layers = readOfficialRequestLayers(input);
  const official = layers === undefined
    ? RasterProductionSession.fromPinnedConfig(input.officialTemplate.path, input.officialTemplate.sha256)
    : readPinnedRasterSessionConfig(input.officialTemplate.path, input.officialTemplate.sha256);
  const templateSlugs = layers?.base.inventory ?? slugs;
  if (
    official.options.role !== "official" ||
    JSON.stringify(official.options.inventory) !== JSON.stringify(templateSlugs)
  ) {
    throw new Error(`${language} official template does not bind the exact fixture inventory`);
  }
  return inventory;
}

export function assertManagedOutputRoot(outputRoot: string, repositoryRoot: string): void {
  const tmpRoot = path.join(repositoryRoot, "tmp");
  assertCanonicalDirectory(tmpRoot, "ignored tmp output root");
  const ignoreRules = fs.readFileSync(path.join(repositoryRoot, ".gitignore"), "utf8");
  if (
    !ignoreRules.split(/\r?\n/).includes("tmp") ||
    fs.existsSync(path.join(tmpRoot, ".gitignore"))
  ) {
    throw new Error("Repository tmp output must remain ignored by the root .gitignore");
  }
  const relativeToTmp = path.relative(tmpRoot, outputRoot);
  const parent = path.dirname(outputRoot);
  if (fs.realpathSync(parent) !== parent || fs.existsSync(outputRoot)) {
    throw new Error("Full comparison output root must be new under a canonical parent");
  }
  if (
    relativeToTmp === "" ||
    relativeToTmp === ".." ||
    relativeToTmp.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeToTmp)
  ) {
    throw new Error(
      "Full comparison output root must be inside the ignored repository tmp directory",
    );
  }
}
