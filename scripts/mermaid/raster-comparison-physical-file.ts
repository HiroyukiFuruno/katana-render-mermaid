import fs from "node:fs";
import path from "node:path";
import type { RasterFileIdentity } from "./raster-production-binding";
import { rasterSha256 } from "./raster-production-binding";

export type DirectoryStamp = {
  path: string;
  dev: RasterFileIdentity["dev"];
  ino: RasterFileIdentity["ino"];
  mode: number;
  size: number;
  mtimeNs: string;
  ctimeNs: string;
};

export function physicalFileIdentity(filePath: string): RasterFileIdentity {
  return readPhysicalFile(filePath).identity;
}

export function readPhysicalFile(filePath: string): {
  identity: RasterFileIdentity;
  bytes: Buffer;
} {
  if (!path.isAbsolute(filePath) || path.resolve(filePath) !== filePath)
    throw new Error("Absolute normalized raster input path required");
  const before = fs.lstatSync(filePath, { bigint: true });
  const canonical = fs.realpathSync(filePath);
  if (!before.isFile() || before.isSymbolicLink())
    throw new Error(`Raster input must be a regular file: ${filePath}`);
  const fd = fs.openSync(filePath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const opened = fs.fstatSync(fd, { bigint: true });
    const sameStamp = (stamp: fs.BigIntStats) =>
      stamp.isFile() &&
      stamp.dev === before.dev &&
      stamp.ino === before.ino &&
      stamp.mode === before.mode &&
      stamp.size === before.size &&
      stamp.mtimeNs === before.mtimeNs &&
      stamp.ctimeNs === before.ctimeNs;
    if (!sameStamp(opened))
      throw new Error(`Raster comparison input changed while opening: ${filePath}`);
    const bytes = fs.readFileSync(fd);
    const after = fs.lstatSync(filePath, { bigint: true });
    let fdAfter: fs.BigIntStats | null = null;
    let canonicalAfter: string | null = null;
    const fdChanged = () => {
      fdAfter = fs.fstatSync(fd, { bigint: true });
      return !sameStamp(fdAfter);
    };
    const canonicalChanged = () => {
      canonicalAfter = fs.realpathSync(filePath);
      return canonicalAfter !== canonical;
    };
    if (
      after.isSymbolicLink() ||
      !sameStamp(after) ||
      fdChanged() ||
      canonicalChanged() ||
      BigInt(bytes.length) !== before.size
    ) {
      const diagnostic = {
        before: directoryStamp(before),
        after: directoryStamp(after),
        fdAfter: fdAfter === null ? null : directoryStamp(fdAfter),
        canonicalBefore: canonical,
        canonicalAfter,
        bytesLength: bytes.length,
        expectedSize: before.size.toString(),
      };
      throw new Error(
        `Raster comparison input changed while reading: ${filePath} ${JSON.stringify(diagnostic)}`,
      );
    }
    return {
      bytes,
      identity: {
        path: filePath,
        canonical,
        sha256: rasterSha256(bytes),
        size: boundedStatNumber(before.size, "size"),
        dev: before.dev.toString(),
        ino: before.ino.toString(),
        mode: boundedStatNumber(before.mode, "mode"),
      },
    };
  } finally {
    fs.closeSync(fd);
  }
}

function boundedStatNumber(value: bigint, label: string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0)
    throw new Error(`Raster ${label} exceeds safe integer`);
  return result;
}

export function directoryStamp(stamp: fs.BigIntStats): Omit<DirectoryStamp, "path"> {
  return {
    dev: stamp.dev.toString(),
    ino: stamp.ino.toString(),
    mode: boundedStatNumber(stamp.mode, "mode"),
    size: boundedStatNumber(stamp.size, "size"),
    mtimeNs: stamp.mtimeNs.toString(),
    ctimeNs: stamp.ctimeNs.toString(),
  };
}

export function sameDirectoryStamp(left: DirectoryStamp, right: DirectoryStamp): boolean {
  return (
    left.path === right.path &&
    String(left.dev) === String(right.dev) &&
    String(left.ino) === String(right.ino) &&
    left.mode === right.mode &&
    left.size === right.size &&
    left.mtimeNs === right.mtimeNs &&
    left.ctimeNs === right.ctimeNs
  );
}
