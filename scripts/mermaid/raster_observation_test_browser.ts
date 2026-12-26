import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  browserMismatchProjection,
  parseOwnedBrowserMeasurement,
  sameBrowserExecutable,
  uniqueOwnBrowserPid,
} from "./raster-browser-observation";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { assertScreenshotPublishedBytes } from "./raster-production-session";
import {
  mutateProcessSample,
  processSample,
  root,
} from "./raster_observation_test_support";

test("browser executable matching accepts the same inode and rejects a byte-identical copy", () => {
  const directory = fs.mkdtempSync(path.join(root, "browser-executable-"));
  const argvPath = path.join(directory, "argv-browser"),
    osPath = path.join(directory, "os-browser"),
    copyPath = path.join(directory, "copy-browser");
  fs.writeFileSync(argvPath, "same bytes");
  fs.linkSync(argvPath, osPath);
  fs.copyFileSync(argvPath, copyPath);
  const identity = physicalFileIdentity(argvPath);
  const linked = fs.statSync(osPath, { bigint: true });
  expect([linked.dev.toString(), linked.ino.toString()]).toEqual([
    String(identity.dev),
    String(identity.ino),
  ]);
  const copy = physicalFileIdentity(copyPath);
  expect(copy.ino).not.toBe(identity.ino);
  expect(copy.sha256).toBe(identity.sha256);
  expect(sameBrowserExecutable(identity, osPath)).toBe(true);
  expect(sameBrowserExecutable(identity, copyPath)).toBe(false);
});

test("browser mismatch projection exposes only fixed comparisons", () => {
  const directory = fs.mkdtempSync(path.join(root, "browser-identity-"));
  const first = path.join(directory, "first"),
    second = path.join(directory, "second");
  fs.writeFileSync(first, "same bytes");
  fs.writeFileSync(second, "same bytes");
  const projection = browserMismatchProjection(physicalFileIdentity(first), second, 3);
  expect(projection).toEqual({
    schema: "katana-browser-mismatch-projection-v1",
    pidAndAncestryVerified: true,
    observationBeforeEndEqual: true,
    argc: 3,
    osIdentityAvailable: true,
    realpathEqual: false,
    deviceInodeEqual: false,
    sha256Equal: true,
  });
  expect(JSON.stringify(projection)).not.toContain(directory);
  expect(
    browserMismatchProjection(physicalFileIdentity(first), path.join(directory, "missing"), 3),
  ).toMatchObject({
    osIdentityAvailable: false,
    realpathEqual: null,
    deviceInodeEqual: null,
    sha256Equal: null,
  });
});
test("own-browser CDP selects only the unique browser PID", () => {
  expect(
    uniqueOwnBrowserPid({
      processInfo: [
        { type: "renderer", id: 201 },
        { type: "browser", id: 103 },
      ],
    }),
  ).toBe(103);
  for (const input of [
    {},
    { processInfo: [] },
    {
      processInfo: [
        { type: "browser", id: 103 },
        { type: "browser", id: 104 },
      ],
    },
    { processInfo: [{ type: "browser", id: 1.5 }] },
  ])
    expect(() => uniqueOwnBrowserPid(input)).toThrow();
});
test("owned OS identity parser retains PID/start/argv and linked producer ancestry", () => {
  const parsed = parseOwnedBrowserMeasurement(processSample(), 103, 101);
  expect(parsed.parentChain).toEqual([
    { pid: 102, startIdentity: "unit-driver" },
    { pid: 101, startIdentity: "unit-producer" },
  ]);
  expect(parsed.argv).toEqual(["/unit/browser", "--unit"]);
});
test("OS identity rejects PID mismatch, missing closure and foreign parent chain", () => {
  for (const field of ["pid", "closure", "parent", "start", "collector"] as const) {
    const input = processSample();
    mutateProcessSample(input, field);
    expect(() => parseOwnedBrowserMeasurement(input, 103, 101)).toThrow();
  }
});
test("screenshot returned Buffer must equal both temporary and published bytes", () => {
  const original = Buffer.from("unit-image"),
    changed = Buffer.from("white-replacement");
  expect(() => assertScreenshotPublishedBytes(original, original, original)).not.toThrow();
  expect(() => assertScreenshotPublishedBytes(original, changed, original)).toThrow();
  expect(() => assertScreenshotPublishedBytes(original, original, changed)).toThrow();
});
