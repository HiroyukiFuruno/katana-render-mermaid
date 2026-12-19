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

export interface HistoricalTrustedRole {
  receiptPath: string;
  receiptSha256: string;
  attempt: string;
  nonce: string;
  observedEndpoints: RasterEndpoint[];
  observedPairManifests: Array<{ slug: string; sha256: string }>;
  observedCaptures: Array<{
    slug: string;
    loadedSvgSha256: string;
    capture: ReturnType<typeof rasterCaptureFixture>;
  }>;
  browserProcess: Record<string, unknown>;
}

export function historicalRasterFixture() {
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "katana-mermaid-v2-"),
  );
  const directory = path.join(root, "synthetic");
  fs.mkdirSync(directory);
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
  );
  const png = Buffer.from("unit PNG bytes: not a real browser capture");
  const config = {
    viewport: { width: 1, height: 1, deviceScaleFactor: 1 },
    theme: "dark",
    referenceMode: "strictVendorOriginal",
    captureResize: "capture-box-only-raw-svg-v1",
    sourceFontUrls: [],
    externalImageWaitPolicy:
      "svg-image-load-decode-positive-dimensions-and-frame-v2",
  };
  const capture = rasterCaptureFixture(svg, "DOM");
  const endpoints: RasterEndpoint[] = (
    [
      "producer",
      "browser",
      "playwright",
      "lock",
      "runtime",
      "font",
      "config",
    ] as const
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
    configSha256: rasterSha256(Buffer.from(JSON.stringify(config))),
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
    rawSvgSha256: rasterSha256(Buffer.from("raw")),
    stageSvgSha256: manifest.renderedSvgSha256,
    canonicalSourceSha256: rasterSha256(Buffer.from("canonical")),
    provenanceSha256: rasterSha256(Buffer.from("provenance")),
    loadedSvgSha256: manifest.sourceSvgSha256,
    capture,
  });
  const roles = Object.fromEntries(
    (["official", "candidate"] as const).map((role) => {
      const observed = pair(role);
      const receipt: RasterProductionReceipt = {
        schema: "katana-mermaid-raster-production-v1",
        diagnosticOnly: true,
        accepted: false,
        producerSucceeded: true,
        role,
        attempt: path.join(directory, role),
        nonce: `${role}-nonce`,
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
      const receiptBytes = createRasterProductionReceipt(receipt);
      const receiptPath = path.join(directory, `${role}-receipt.json`);
      fs.writeFileSync(receiptPath, receiptBytes);
      const pairBytes = Buffer.from(
        JSON.stringify({ ...manifest, role, runtimeAssets: ["unit-runtime"] }),
      );
      fs.writeFileSync(path.join(directory, `${role}.pair.json`), pairBytes);
      const browser = endpoints.find((row) => row.kind === "browser");
      if (browser === undefined) throw new Error("Missing browser endpoint");
      return [
        role,
        {
          receiptPath,
          receiptSha256: rasterSha256(receiptBytes),
          attempt: receipt.attempt,
          nonce: receipt.nonce,
          observedEndpoints: endpoints,
          observedPairManifests: [
            { slug: "unit", sha256: rasterSha256(pairBytes) },
          ],
          observedCaptures: [
            {
              slug: "unit",
              loadedSvgSha256: observed.loadedSvgSha256,
              capture,
            },
          ],
          browserProcess: {
            pid: 102,
            startIdentity: "browser",
            producerPid: 101,
            producerStartIdentity: "100.000001",
            parentChain: [{ pid: 101, startIdentity: "100.000001" }],
            executable: browser.end,
            argv: [browser.end.path, "--unit"],
            version: browser.version,
            beforeEndEqual: true,
            producerExitCode: 0,
            reaped: true,
            groupGone: true,
          },
        },
      ];
    }),
  );
  const trustedConfig = {
    schema: "katana-mermaid-trusted-raster-comparison-v1",
    diagnosticOnly: true,
    accepted: false,
    trustedRepositoryRoot: directory,
    roles: roles as Record<RasterRole, HistoricalTrustedRole>,
  };
  const configPath = path.join(directory, "trusted.json");
  const bytes = Buffer.from(JSON.stringify(trustedConfig));
  fs.writeFileSync(configPath, bytes);
  return {
    directory,
    trustedConfig,
    configPath,
    originalExpectedSha: rasterSha256(bytes),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}
