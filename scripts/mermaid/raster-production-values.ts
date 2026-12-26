import { createHash } from "node:crypto";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { JsonInput, JsonObject } from "./raster-json-input";
import type { RasterFileIdentity, RasterIdentityInteger, RasterRole } from "./raster-production-types";

export function rasterSha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function record(value: JsonInput, keys: string[], label: string): JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid ${label}: object required`);
  }
  const result = value as JsonObject;
  if (Object.keys(result).sort().join("\0") !== [...keys].sort().join("\0")) {
    throw new Error(`Invalid ${label}: exact fields required`);
  }
  return result;
}
export function text(value: JsonInput, label: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`Invalid ${label}`);
  return value;
}
export function digest(value: JsonInput): string {
  const result = text(value, "digest");
  if (!/^[a-f0-9]{64}$/.test(result)) throw new Error("Invalid digest");
  return result;
}
export function number(value: JsonInput, minimum: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum) {
    throw new Error("Invalid capture number");
  }
  return value;
}
function integer(value: JsonInput, minimum = 0): number {
  const result = number(value, minimum);
  if (!Number.isSafeInteger(result)) throw new Error("Invalid identity integer");
  return result;
}
function identityInteger(value: JsonInput, minimum: bigint, label: string): RasterIdentityInteger {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < Number(minimum))
      throw new Error(`Invalid ${label}`);
    return value;
  }
  if (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value))
    throw new Error(`Invalid ${label}`);
  const parsed = BigInt(value);
  if (parsed < minimum) throw new Error(`Invalid ${label}`);
  return value;
}
export function list(value: JsonInput): JsonInput[] {
  if (!Array.isArray(value)) throw new Error("Invalid inventory: array required");
  return value;
}
export function role(value: JsonInput): RasterRole {
  if (value !== "official" && value !== "candidate") throw new Error("Invalid raster role");
  return value;
}
export function absolute(value: JsonInput): string {
  const result = text(value, "absolute path");
  if (!path.isAbsolute(result) || path.normalize(result) !== result)
    throw new Error("Invalid absolute path");
  return result;
}
export function dimensions(value: JsonInput): { width: number; height: number } {
  const row = record(value, ["width", "height"], "dimensions");
  return { width: integer(row.width, 1), height: integer(row.height, 1) };
}
export function parseRasterFileIdentity(value: JsonInput): RasterFileIdentity {
  const row = record(
    value,
    ["path", "canonical", "sha256", "size", "dev", "ino", "mode"],
    "file identity",
  );
  return {
    path: absolute(row.path),
    canonical: absolute(row.canonical),
    sha256: digest(row.sha256),
    size: integer(row.size, 1),
    dev: identityInteger(row.dev, 0n, "identity device"),
    ino: identityInteger(row.ino, 1n, "identity inode"),
    mode: integer(row.mode),
  };
}
export function sameRasterFileIdentity(
  left: RasterFileIdentity,
  right: RasterFileIdentity,
): boolean {
  return (
    left.path === right.path &&
    left.canonical === right.canonical &&
    left.sha256 === right.sha256 &&
    left.size === right.size &&
    identityIntegerKey(left.dev, 0n) === identityIntegerKey(right.dev, 0n) &&
    identityIntegerKey(left.ino, 1n) === identityIntegerKey(right.ino, 1n) &&
    left.mode === right.mode
  );
}
function identityIntegerKey(value: RasterIdentityInteger, minimum: bigint): string {
  return String(identityInteger(value, minimum, "identity integer"));
}
export function inventory(values: JsonInput): string[] {
  const result = list(values).map((value) => text(value, "fixture slug"));
  if (
    result.length === 0 ||
    new Set(result).size !== result.length ||
    result.some(
      (slug) => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || slug === "." || slug === "..",
    )
  ) {
    throw new Error("Invalid exact fixture inventory");
  }
  return result;
}
export function equal<Actual, Expected>(actual: Actual, expected: Expected, label: string): void {
  if (!isDeepStrictEqual(actual, expected)) throw new Error(label);
}
