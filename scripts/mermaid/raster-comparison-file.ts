import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { JsonInput, JsonObject } from "./raster-json-input";
import {
  parseRasterFileIdentity,
  sameRasterFileIdentity,
  type RasterEndpoint,
  type RasterFileIdentity,
} from "./raster-production-binding";
import {
  directoryStamp,
  physicalFileIdentity,
  readPhysicalFile,
  sameDirectoryStamp,
  type DirectoryStamp,
} from "./raster-comparison-physical-file";
export { physicalFileIdentity } from "./raster-comparison-physical-file";
export { readPhysicalFile } from "./raster-comparison-physical-file";

export interface ComparisonFileState {
  repositoryRoot: string;
  repositoryStamp: DirectoryStamp | null;
  relativeAssetAncestors: Map<string, DirectoryStamp[]>;
  pins: Map<string, RasterFileIdentity>;
}

export function absolute(value: JsonInput): string {
  const result = text(value);
  if (!path.isAbsolute(result) || path.resolve(result) !== result)
    throw new Error("Absolute normalized raster input path required");
  return result;
}

export function digest(value: JsonInput): string {
  const result = text(value);
  if (!/^[0-9a-f]{64}$/.test(result)) throw new Error("Raster expected SHA256 required");
  return result;
}

export function text(value: JsonInput): string {
  if (typeof value !== "string" || value.length === 0)
    throw new Error("Missing raster binding text");
  return value;
}

export function object(value: JsonInput, label: string): JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error(`Invalid ${label}`);
  return value as JsonObject;
}

export function keys(value: JsonObject, expected: string[]): void {
  if (!isDeepStrictEqual(Object.keys(value).sort(), [...expected].sort()))
    throw new Error("Unexpected raster binding fields");
}

export function positiveInteger(value: JsonInput): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
    throw new Error("Invalid trusted process identity");
  return value;
}

export function initializeRepositoryRoot(
  state: ComparisonFileState,
  repositoryRoot: string,
): void {
  state.repositoryRoot = absolute(repositoryRoot);
  state.repositoryStamp = observeRepositoryRoot(state);
}

export function observeRepositoryRoot(state: ComparisonFileState): DirectoryStamp {
  const stamp = fs.lstatSync(state.repositoryRoot, { bigint: true });
  if (
    !stamp.isDirectory() ||
    stamp.isSymbolicLink() ||
    fs.realpathSync(state.repositoryRoot) !== state.repositoryRoot
  )
    throw new Error("Trusted raster repository root must be a canonical directory");
  const identity = { path: state.repositoryRoot, ...directoryStamp(stamp) };
  if (state.repositoryStamp !== null && !sameDirectoryStamp(identity, state.repositoryStamp))
    throw new Error("Trusted raster repository root changed");
  return identity;
}

export function readObservedFile(state: ComparisonFileState, filePath: string): Buffer {
  assertRelativeAssetBoundary(state, filePath);
  const { identity, bytes } = readPhysicalFile(filePath);
  if (state.relativeAssetAncestors.has(filePath) && identity.canonical !== filePath)
    throw new Error("Relative raster runtime asset canonical target changed while reading");
  const previous = state.pins.get(filePath);
  if (previous !== undefined && !sameRasterFileIdentity(previous, identity))
    throw new Error(`Raster comparison input changed: ${filePath}`);
  assertRelativeAssetBoundary(state, filePath);
  state.pins.set(filePath, identity);
  return bytes;
}

export function resolveRuntimeAsset(state: ComparisonFileState, assetPath: string): string {
  if (path.isAbsolute(assetPath)) return absolute(assetPath);
  if (
    assetPath === "" ||
    path.normalize(assetPath) !== assetPath ||
    assetPath.split(path.sep).some((part) => part === ".." || part === ".")
  )
    throw new Error("Unsafe relative raster runtime asset path");
  const resolved = path.resolve(state.repositoryRoot, assetPath);
  const relative = path.relative(state.repositoryRoot, resolved);
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative) ||
    fs.realpathSync(resolved) !== resolved
  )
    throw new Error("Relative raster runtime asset escapes trusted canonical repository root");
  observeRepositoryRoot(state);
  const ancestors = observeAssetAncestors(state, resolved);
  const previous = state.relativeAssetAncestors.get(resolved);
  if (previous !== undefined && !isDeepStrictEqual(previous, ancestors))
    throw new Error("Relative raster runtime asset ancestors changed");
  state.relativeAssetAncestors.set(resolved, ancestors);
  readObservedFile(state, resolved);
  return resolved;
}

function observeAssetAncestors(
  state: ComparisonFileState,
  filePath: string,
): DirectoryStamp[] {
  const relative = path.relative(state.repositoryRoot, filePath);
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  )
    throw new Error("Relative raster runtime asset escapes trusted canonical repository root");
  const directories: string[] = [];
  for (const part of relative.split(path.sep).slice(0, -1))
    directories.push(path.join(directories.at(-1) ?? state.repositoryRoot, part));
  return directories.map((directory) => {
    const stamp = fs.lstatSync(directory, { bigint: true });
    if (
      !stamp.isDirectory() ||
      stamp.isSymbolicLink() ||
      fs.realpathSync(directory) !== directory
    )
      throw new Error("Relative raster runtime asset escapes trusted canonical repository root");
    return { path: directory, ...directoryStamp(stamp) };
  });
}

export function assertRelativeAssetBoundary(state: ComparisonFileState, filePath: string): void {
  const expected = state.relativeAssetAncestors.get(filePath);
  if (expected === undefined) return;
  if (
    !isDeepStrictEqual(expected, observeAssetAncestors(state, filePath)) ||
    fs.realpathSync(filePath) !== filePath
  )
    throw new Error("Relative raster runtime asset boundary changed");
}

export function sameEndpointList(value: JsonInput, expected: RasterEndpoint[]): boolean {
  if (!Array.isArray(value) || value.length !== expected.length) return false;
  return value.every((candidate, index) => {
    const target = expected[index];
    if (target === undefined) return false;
    try {
      const row = object(candidate, "observed raster endpoint");
      keys(row, ["name", "kind", "version", "before", "end"]);
      const before = parseRasterFileIdentity(row.before);
      const end = parseRasterFileIdentity(row.end);
      return (
        text(row.name) === target.name &&
        row.kind === target.kind &&
        text(row.version) === target.version &&
        sameRasterFileIdentity(before, target.before) &&
        sameRasterFileIdentity(end, target.end)
      );
    } catch {
      return false;
    }
  });
}
