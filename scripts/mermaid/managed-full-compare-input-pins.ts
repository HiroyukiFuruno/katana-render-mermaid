import fs from "node:fs";
import { fileSha256 } from "./mermaid-pair-manifest";
import { physicalFileIdentity } from "./raster-comparison-file";
import type { RasterFileIdentity } from "./raster-production-binding";
import type { ManagedFullCompareRequest, LanguageName } from "./managed-full-compare-input-schema";
import type { DirectoryIdentity } from "./managed-full-compare-input";
import { readOfficialRequestLayers } from "./managed-full-official-layers";

export function allFilePins(
  request: ManagedFullCompareRequest,
): Map<string, { path: string; sha256: string }> {
  const pins = new Map<string, { path: string; sha256: string }>();
  const add = (pin: { path: string; sha256: string }) => {
    const previous = pins.get(pin.path);
    if (previous !== undefined && previous.sha256 !== pin.sha256) {
      throw new Error(`Conflicting pinned SHA values for ${pin.path}`);
    }
    pins.set(pin.path, pin);
  };
  add(request.sourceManifest);
  add(request.protectedRegistry);
  add(request.runtime);
  for (const pin of Object.values(request.tools)) add(pin);
  for (const language of [request.languages.en, request.languages.ja]) {
    add(language.officialTemplate);
    add(language.officialReceipt);
    add(language.officialProcessEvidence);
    if (language.officialLayerPlan) add(language.officialLayerPlan);
    if (language.officialFreshTemplate) add(language.officialFreshTemplate);
    const layers = readOfficialRequestLayers(language);
    if (layers?.fresh) {
      add({ path: layers.fresh.role.receiptPath, sha256: layers.fresh.role.receiptSha256 });
      add({ path: layers.fresh.role.processEvidencePath, sha256: layers.fresh.role.processEvidenceSha256 });
    }
    if (language.nativeFrameEvidence !== undefined) add(language.nativeFrameEvidence);
    if (language.nativeFrameCapture !== undefined) {
      add(language.nativeFrameCapture.probeBinary);
      add(language.nativeFrameCapture.config);
      add(language.nativeFrameCapture.fontContext);
      add(language.nativeFrameCapture.buildProof.bundleManifest);
      add({
        path: language.nativeFrameCapture.buildProof.htmlValidator.path,
        sha256: language.nativeFrameCapture.buildProof.htmlValidator.sha256,
      });
    }
  }
  return pins;
}

export function allDirectories(request: ManagedFullCompareRequest): Map<string, DirectoryIdentity> {
  const directories = new Map<string, DirectoryIdentity>();
  for (const directory of [
    request.languages.en.fixtures,
    request.languages.en.officialPairDirectory,
    request.languages.ja.fixtures,
    request.languages.ja.officialPairDirectory,
  ]) {
    directories.set(directory, directoryIdentity(directory));
  }
  for (const language of Object.values(request.languages)) {
    const layers = readOfficialRequestLayers(language);
    for (const layer of [layers?.base, layers?.fresh]) {
      if (layer) directories.set(layer.role.pairDirectory, directoryIdentity(layer.role.pairDirectory));
    }
  }
  return directories;
}

export function assertFilePin(pin: { path: string; sha256: string }): RasterFileIdentity {
  const stat = fs.lstatSync(pin.path);
  if (stat.isSymbolicLink() || !stat.isFile() || fs.realpathSync(pin.path) !== pin.path) {
    throw new Error(`Pinned input must be a canonical regular file: ${pin.path}`);
  }
  if (fileSha256(pin.path) !== pin.sha256)
    throw new Error(`Pinned input SHA mismatch: ${pin.path}`);
  const identity = physicalFileIdentity(pin.path);
  if (identity.sha256 !== pin.sha256)
    throw new Error(`Pinned input changed while reading: ${pin.path}`);
  return identity;
}

export function assertExecutableProbeBinary(filePath: string, language: LanguageName): void {
  try {
    fs.accessSync(filePath, fs.constants.X_OK);
  } catch {
    throw new Error(`${language} native frame probe binary is not executable: ${filePath}`);
  }
}

export function assertCanonicalDirectory(directory: string, label: string): void {
  const stat = fs.lstatSync(directory);
  if (stat.isSymbolicLink() || !stat.isDirectory() || fs.realpathSync(directory) !== directory) {
    throw new Error(`${label} must be a canonical directory: ${directory}`);
  }
}

export function directoryIdentity(directory: string): DirectoryIdentity {
  assertCanonicalDirectory(directory, "input directory");
  const stat = fs.statSync(directory, { bigint: true });
  return {
    path: directory,
    dev: stat.dev.toString(),
    ino: stat.ino.toString(),
    mode: Number(stat.mode),
    mtimeNs: stat.mtimeNs.toString(),
    ctimeNs: stat.ctimeNs.toString(),
  };
}

export function sameDirectoryIdentity(left: DirectoryIdentity, right: DirectoryIdentity): boolean {
  return (
    left.path === right.path &&
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.mode === right.mode &&
    left.mtimeNs === right.mtimeNs &&
    left.ctimeNs === right.ctimeNs
  );
}
