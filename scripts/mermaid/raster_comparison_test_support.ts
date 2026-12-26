import { afterAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rasterCaptureFixture } from "./raster_binding_test_fixtures";
import {
  createRasterProductionReceipt,
  type RasterEndpoint,
  type RasterPairObservation,
  type RasterProductionReceipt,
  type RasterRole,
  rasterSha256,
} from "./raster-production-binding";
import { physicalFileIdentity } from "./raster-comparison-binding";

// この合成fixtureは外部信頼境界の拒否検査専用で、実producerの観測証拠には使わない。
export const configuredFixtureRoot = process.env.MERMAID_RASTER_BINDING_TEST_ROOT;
const systemTmp = fs.realpathSync(os.tmpdir());
const allowedFixtureParents = [systemTmp];
const repositoryTmp = path.resolve("tmp");
if (fs.existsSync(repositoryTmp) && fs.statSync(repositoryTmp).isDirectory()) {
  allowedFixtureParents.push(fs.realpathSync(repositoryTmp));
}
let fixtureParent = systemTmp;
if (configuredFixtureRoot !== undefined) {
  if (!path.isAbsolute(configuredFixtureRoot)) {
    throw new Error("MERMAID_RASTER_BINDING_TEST_ROOT must be an absolute existing TMP directory");
  }
  fixtureParent = fs.realpathSync(configuredFixtureRoot);
  const isScoped = allowedFixtureParents.some((allowed) => {
    const relative = path.relative(allowed, fixtureParent);
    return (
      relative === "" ||
      (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
    );
  });
  if (!isScoped) {
    throw new Error("MERMAID_RASTER_BINDING_TEST_ROOT must remain under an approved TMP directory");
  }
}
export const fixtureRoot = fs.mkdtempSync(path.join(fixtureParent, "katana-mermaid-raster-binding-test-"));
afterAll(() => {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
});
export const hash = (text: string) => rasterSha256(Buffer.from(text));
export const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
export const png = Buffer.from("unit PNG bytes: not a real browser capture");

export function fixture() {
  const directory = fs.mkdtempSync(path.join(fixtureRoot as string, "synthetic-"));
  const config = {
    viewport: { width: 1, height: 1, deviceScaleFactor: 1 },
    theme: "dark",
    referenceMode: "strictVendorOriginal",
    captureResize: "capture-box-only-raw-svg-v1",
    sourceFontUrls: [],
    externalImageWaitPolicy: "svg-image-load-decode-positive-dimensions-and-frame-v2",
  };
  const capture = rasterCaptureFixture(svg, "DOM");
  const endpoints: RasterEndpoint[] = (
    ["producer", "browser", "playwright", "lock", "runtime", "font", "config"] as const
  ).map((kind) => {
    const filePath = path.join(directory, kind);
    fs.writeFileSync(filePath, `synthetic ${kind}`);
    const identity = physicalFileIdentity(filePath);
    return {
      name: kind,
      kind,
      version: "synthetic-unit-only",
      before: identity,
      end: { ...identity },
    };
  });
  const manifest = {
    sourceSvgSha256: rasterSha256(svg),
    renderedSvgSha256: rasterSha256(svg),
    pngSha256: rasterSha256(png),
    configSha256: hash(JSON.stringify(config)),
  };
  const pair = (role: RasterRole): RasterPairObservation => ({
    slug: "unit",
    role,
    sourceSvg: svg,
    renderedSvg: svg,
    png,
    publishedPng: png,
    pngDimensions: { width: 1, height: 1 },
    config,
    manifest,
    rawSvgSha256: hash("raw"),
    stageSvgSha256: manifest.renderedSvgSha256,
    canonicalSourceSha256: hash("canonical"),
    provenanceSha256: hash("provenance"),
    loadedSvgSha256: manifest.sourceSvgSha256,
    capture,
  });
  const roleBinding = (role: RasterRole) => {
    const observed = pair(role);
    const receipt: RasterProductionReceipt = {
      schema: "katana-mermaid-raster-production-v1",
      diagnosticOnly: true,
      accepted: false,
      producerSucceeded: true,
      role,
      attempt: path.join(directory, role),
      nonce: `${role}-synthetic-nonce`,
      inventory: ["unit"],
      endpoints,
      rows: [
        {
          slug: "unit",
          ...manifest,
          loadedSvgSha256: observed.loadedSvgSha256,
          rawSvgSha256: observed.rawSvgSha256,
          stageSvgSha256: observed.stageSvgSha256,
          canonicalSourceSha256: observed.canonicalSourceSha256,
          provenanceSha256: observed.provenanceSha256,
          publishedPngSha256: manifest.pngSha256,
          png: observed.pngDimensions,
          capture,
        },
      ],
    };
    const bytes = createRasterProductionReceipt(receipt);
    const receiptPath = path.join(directory, `${role}-receipt.json`);
    fs.writeFileSync(receiptPath, bytes);
    const manifestBytes = Buffer.from(
      JSON.stringify({ ...manifest, role, runtimeAssets: ["unit-runtime"] }),
    );
    fs.writeFileSync(path.join(directory, `${role}.pair.json`), manifestBytes);
    const browser = endpoints.find((row) => row.kind === "browser");
    if (browser === undefined) throw new Error("Missing unit browser endpoint");
    return {
      receiptPath,
      receiptSha256: rasterSha256(bytes),
      attempt: receipt.attempt,
      nonce: receipt.nonce,
      inventory: receipt.inventory,
      observedEndpoints: endpoints,
      observedPairManifests: [{ slug: "unit", sha256: rasterSha256(manifestBytes) }],
      observedCaptures: [{ slug: "unit", loadedSvgSha256: observed.loadedSvgSha256, capture }],
      browserProcess: {
        pid: 102,
        startIdentity: "unit-browser-start",
        producerPid: 101,
        producerStartIdentity: "100.000001",
        parentChain: [{ pid: 101, startIdentity: "100.000001" }],
        executable: browser.end,
        argv: [browser.end.path, "--unit-only"],
        version: browser.version,
        beforeEndEqual: true,
        producerExitCode: 0,
        reaped: true,
        groupGone: true,
      },
    };
  };
  const trustedConfig = {
    schema: "katana-mermaid-trusted-raster-comparison-v1",
    diagnosticOnly: true,
    accepted: false,
    trustedRepositoryRoot: directory,
    roles: { official: roleBinding("official"), candidate: roleBinding("candidate") },
  };
  const configPath = path.join(directory, "externally-pinned-unit-config.json");
  const save = () => {
    const bytes = Buffer.from(JSON.stringify(trustedConfig));
    fs.writeFileSync(configPath, bytes);
    return rasterSha256(bytes);
  };
  const originalExpectedSha = save();
  return { directory, trustedConfig, configPath, originalExpectedSha, save, pair, config };
}
