import fs from "node:fs";
import {
  createRasterProductionReceipt,
  type RasterCaptureState,
  type RasterProductionReceipt,
  type RasterRole,
  rasterSha256,
} from "./raster-production-binding";
import { rasterCaptureFixture } from "./raster_binding_test_fixtures";
import { fixture, hash } from "./raster_comparison_test_support";

export function repinSyntheticCapture(
  f: ReturnType<typeof fixture>,
  role: RasterRole,
  actual: RasterCaptureState,
  declared = f.config,
) {
  const binding = f.trustedConfig.roles[role];
  const receipt = JSON.parse(
    fs.readFileSync(binding.receiptPath, "utf8"),
  ) as RasterProductionReceipt;
  const row = receipt.rows[0];
  if (row === undefined) throw new Error("Missing unit row");
  row.capture = actual;
  row.configSha256 = hash(JSON.stringify(declared));
  const bytes = createRasterProductionReceipt(receipt);
  fs.writeFileSync(binding.receiptPath, bytes);
  binding.receiptSha256 = rasterSha256(bytes);
  const observedCapture = binding.observedCaptures[0];
  if (observedCapture === undefined) throw new Error("Missing synthetic capture observation");
  observedCapture.capture = actual;
  const original = f.pair(role);
  return {
    ...original,
    config: declared,
    capture: actual,
    manifest: { ...original.manifest, configSha256: row.configSha256 },
  };
}

export function rawViewportPair(
  f: ReturnType<typeof fixture>,
  role: RasterRole,
  rawSvg: string,
  viewport: { width: number; height: number },
) {
  const source = Buffer.from(rawSvg);
  const actual = rasterCaptureFixture(source, "raw viewport DOM");
  actual.viewport = viewport;
  actual.bounds = { x: 0, y: 0, ...viewport };
  const declared = {
    ...f.config,
    captureResize: "raw-svg-viewbox-viewport-before-assignment-v1",
    viewport: { ...viewport, deviceScaleFactor: 1 },
  };
  const pair = f.pair(role);
  const roleConfig = f.trustedConfig.roles[role];
  const receipt = JSON.parse(
    fs.readFileSync(roleConfig.receiptPath, "utf8"),
  ) as RasterProductionReceipt;
  const row = receipt.rows[0];
  if (row === undefined) throw new Error("Missing raw viewport test row");
  const sourceHash = rasterSha256(source);
  row.capture = actual;
  row.configSha256 = hash(JSON.stringify(declared));
  row.sourceSvgSha256 = sourceHash;
  row.renderedSvgSha256 = sourceHash;
  row.loadedSvgSha256 = sourceHash;
  row.stageSvgSha256 = sourceHash;
  const observed = roleConfig.observedCaptures[0];
  if (observed === undefined) throw new Error("Missing raw viewport test observation");
  observed.capture = actual;
  observed.loadedSvgSha256 = sourceHash;
  const bytes = createRasterProductionReceipt(receipt);
  fs.writeFileSync(roleConfig.receiptPath, bytes);
  roleConfig.receiptSha256 = rasterSha256(bytes);
  return {
    ...pair,
    config: declared,
    capture: actual,
    sourceSvg: source,
    renderedSvg: source,
    loadedSvgSha256: sourceHash,
    stageSvgSha256: sourceHash,
    manifest: {
      ...pair.manifest,
      sourceSvgSha256: sourceHash,
      renderedSvgSha256: sourceHash,
      configSha256: row.configSha256,
    },
  };
}
