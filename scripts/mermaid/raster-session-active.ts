import { browserIdentityCore, validateBrowserObservation } from "./raster-session-browser";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { BrowserHandle } from "./official-renderer-types";
import {
  collectorPath,
  type ObservedBrowserIdentity,
  observeActualBrowserIdentity,
  requireApprovedBrowserObservationRoute,
} from "./raster-browser-observation";
import { physicalFileIdentity } from "./raster-comparison-binding";
import { readPinnedRasterSessionConfig, validateRasterSessionMetadata } from "./raster-session-config";
import { publicationRow, type RasterPublication } from "./raster-session-publication";
import {
  createRasterProductionReceipt,
  type RasterBindingRow,
  type RasterEndpoint,
  type RasterFileIdentity,
  type RasterRole,
  rasterSha256,
} from "./raster-production-binding";

export interface RasterProductionSessionOptions {
  role: RasterRole;
  attempt: string;
  nonce: string;
  inventory: string[];
  outputDir: string;
  observerPython: string;
  endpoints: Array<{
    name: string;
    kind: Exclude<RasterEndpoint["kind"], "browser">;
    version: string;
    path: string;
  }>;
}

export class RasterProductionSession {
  static fromPinnedConfig(configPath: string, expectedSha256: string) {
    const { options, bytes } = readPinnedRasterSessionConfig(configPath, expectedSha256);
    const session = new RasterProductionSession(options);
    session.pinInput(configPath, bytes);
    return session;
  }

  private readonly files = new Map<string, RasterFileIdentity>();
  private readonly endpoints: RasterEndpoint[];
  private readonly rows: RasterBindingRow[] = [];
  private browserBefore: ObservedBrowserIdentity | null = null;
  private browserEnd: ObservedBrowserIdentity | null = null;
  private closed = false;

  constructor(readonly options: RasterProductionSessionOptions) {
    validateRasterSessionMetadata(options);
    this.endpoints = options.endpoints.map((spec) => {
      const identity = this.pin(spec.path);
      return {
        name: spec.name,
        kind: spec.kind,
        version: spec.version,
        before: identity,
        end: identity,
      };
    });
  }

  requireReady(role: RasterRole, outputDir: string, inventory: string[]) {
    if (
      this.options.role !== role ||
      this.options.outputDir !== outputDir ||
      !isDeepStrictEqual(inventory, this.options.inventory)
    ) {
      throw new Error("Raster session role/output/exact inventory differs");
    }
    requireApprovedBrowserObservationRoute(this.options.observerPython);
    this.pin(this.options.observerPython);
    this.pin(collectorPath());
  }

  async observeBrowserBefore(browser: BrowserHandle) {
    if (this.browserBefore !== null) throw new Error("Raster browser observation reused");
    this.browserBefore = await observeActualBrowserIdentity(browser, this.options);
    validateBrowserObservation(this.browserBefore, (file) => this.pin(file));
  }

  async observeBrowserEnd(browser: BrowserHandle) {
    const observation = await observeActualBrowserIdentity(browser, this.options);
    validateBrowserObservation(observation, (file) => this.pin(file));
    if (
      this.browserBefore === null ||
      !isDeepStrictEqual(browserIdentityCore(this.browserBefore), browserIdentityCore(observation))
    ) {
      throw new Error("Actual raster browser identity changed");
    }
    this.browserEnd = observation;
  }

  markBrowserClosed() {
    this.closed = true;
  }

  pinInput(filePath: string, consumed: Buffer) {
    if (rasterSha256(consumed) !== this.pin(filePath).sha256)
      throw new Error("Consumed raster input differs from observed physical source");
  }

  pinAssets(assets: Array<{ path: string; sha256: string }>) {
    for (const asset of assets) {
      const observed = this.pin(path.resolve(asset.path));
      if (observed.sha256 !== asset.sha256)
        throw new Error(`Consumed raster runtime asset differs: ${asset.path}`);
    }
  }

  recordPublishedPair(input: RasterPublication) {
    if (this.browserBefore === null || this.browserEnd !== null || this.closed)
      throw new Error("Raster capture has no live observed browser");
    const { manifest } = input;
    if (
      manifest.role !== this.options.role ||
      this.options.inventory[this.rows.length] !== manifest.slug
    ) {
      throw new Error("Raster publication exact order/role differs");
    }
    const row = publicationRow(input);
    this.pinAssets(manifest.runtimeAssets);
    for (const extension of ["svg", "rendered.svg", "png", "pair.json"])
      this.pin(path.join(this.options.outputDir, `${manifest.slug}.${extension}`));
    this.rows.push(row);
  }

  finish() {
    if (
      !this.closed ||
      this.browserBefore === null ||
      this.browserEnd === null ||
      !isDeepStrictEqual(
        this.rows.map((row) => row.slug),
        this.options.inventory,
      )
    ) {
      throw new Error(
        "Raster receipt cannot be issued without complete actual browser/capture closure",
      );
    }
    for (const [filePath, before] of this.files) {
      if (!isDeepStrictEqual(before, physicalFileIdentity(filePath)))
        throw new Error(`Raster source/tool/published input changed: ${filePath}`);
    }
    const browser = this.browserBefore.endpoint;
    const observedFiles: RasterEndpoint[] = [...this.files]
      .filter(
        ([filePath]) =>
          !this.endpoints.some((row) => row.before.path === filePath) &&
          browser.before.path !== filePath,
      )
      .map(([filePath, before], index) => ({
        name: `observed-physical-file-${index}`,
        kind: "config",
        version: "physical-observation-v1",
        before,
        end: physicalFileIdentity(filePath),
      }));
    const endpoints = [
      ...this.endpoints.map((row) => ({ ...row, end: physicalFileIdentity(row.end.path) })),
      browser,
      ...observedFiles,
    ];
    const bytes = createRasterProductionReceipt({
      schema: "katana-mermaid-raster-production-v1",
      diagnosticOnly: true,
      accepted: false,
      producerSucceeded: true,
      role: this.options.role,
      attempt: this.options.attempt,
      nonce: this.options.nonce,
      inventory: this.options.inventory,
      endpoints,
      rows: this.rows,
    });
    const receiptPath = path.join(this.options.attempt, "raster-production-receipt.json");
    fs.writeFileSync(receiptPath, bytes, { flag: "wx" });
    // 期待SHAやtrusted comparison configは発行しない。終了後の外部orchestrationが独立に固定する。
    return receiptPath;
  }

  private pin(filePath: string) {
    const identity = physicalFileIdentity(filePath),
      before = this.files.get(filePath);
    if (before !== undefined && !isDeepStrictEqual(before, identity))
      throw new Error(`Raster observed file changed: ${filePath}`);
    this.files.set(filePath, identity);
    return identity;
  }
}
