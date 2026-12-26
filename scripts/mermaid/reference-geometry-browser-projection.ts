import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { expect } from "playwright/test";
import { fileSha256 } from "./mermaid-pair-manifest";
import { NATIVE_FRAME_TARGETS, scoreNativeFramePaintProjection } from "./native-frame-evidence";
import { rasterizeNeutralSvgBatch, rasterizePaintProjectedReferenceBatch } from "./neutral-svg-browser-rasterizer";
import { type PageHandle } from "./official-renderer-types";
import { MagickOps } from "./reference_image_ops";
import { test } from "./reference-geometry-browser-controls";
import { type ProjectionSession, registerProjectionCases } from "./reference-geometry-browser-projection-cases";
import { createNativeShapeBridgeFixture, requirePaintProjectionObservation } from "./reference-geometry-browser-projection-output";
import { createPaintProjectionFixture } from "./reference-geometry-browser-projection-fixture";

export function registerProjectionSuite(): void {
  test.describe("paint projection evaluates actual candidate pixels", () => {
    let root: string | undefined;
    const session: ProjectionSession = {};
    let fixturePage: PageHandle | undefined;
    let pendingScore: ReturnType<typeof scoreNativeFramePaintProjection> | undefined;

    test.beforeAll(async ({ browser }) => {
      const fixtureRoot = fs.realpathSync(
        fs.mkdtempSync(path.join(os.tmpdir(), "krr-paint-projection-")),
      );
      root = fixtureRoot;
      fixturePage = await browser.newPage({
        viewport: { width: 1520, height: 845 },
        deviceScaleFactor: 1,
      });
      const fixture = await createPaintProjectionFixture(fixtureRoot, fixturePage),
        [projectedResult, neutralResult] = await Promise.allSettled([
          rasterizePaintProjectedReferenceBatch(
            [fixture.input],
            path.join(fixtureRoot, "projected"),
            "dark",
          ),
          rasterizeNeutralSvgBatch(
            [fixture.neutralOfficial, fixture.neutralCandidate],
            path.join(fixtureRoot, "neutral"),
            "dark",
          ),
        ] as const);
      if (projectedResult.status === "rejected" && neutralResult.status === "rejected") {
        throw new AggregateError(
          [projectedResult.reason, neutralResult.reason],
          "Paint projection raster batches failed",
        );
      }
      if (projectedResult.status === "rejected") throw projectedResult.reason;
      if (neutralResult.status === "rejected") throw neutralResult.reason;
      const projected = projectedResult.value,
        neutral = neutralResult.value,
        magick = new MagickOps(path.join(fixtureRoot, "magick"), null, "dark"),
        projectedRecord = projected.records[0],
        neutralOfficial = neutral.records.find((record) => record.role === "official"),
        neutralCandidate = neutral.records.find((record) => record.role === "candidate");
      if (
        projectedRecord === undefined ||
        neutralOfficial === undefined ||
        neutralCandidate === undefined
      ) {
        throw new Error("Paint projection fixture did not produce every expected raster");
      }
      session.observation = {
        fixture,
        projectedBrowser: {
          path: projected.browserExecutablePath,
          sha256: projected.browserExecutableSha256,
        },
        neutralBrowser: {
          path: neutral.browserExecutablePath,
          sha256: neutral.browserExecutableSha256,
        },
        projectedReferencePngPath: projectedRecord.projectedReferencePngPath,
        neutralOfficialPngPath: neutralOfficial.neutralPngPath,
        neutralCandidatePngPath: neutralCandidate.neutralPngPath,
        magick,
        projectedDirectory: path.join(fixtureRoot, "projected"),
        neutralDirectory: path.join(fixtureRoot, "neutral"),
      };
    });

    test("raster batches use the launched Chromium executable", async () => {
      const { projectedBrowser, neutralBrowser } = requirePaintProjectionObservation(session.observation);
      const identityServer = await chromium.launchServer({ headless: true });
      try {
        const spawnedExecutable = identityServer.process().spawnfile;
        if (spawnedExecutable === undefined || !path.isAbsolute(spawnedExecutable)) {
          throw new Error("Launched Chromium process executable path is unavailable");
        }
        const actualExecutable = fs.realpathSync(spawnedExecutable);
        const actualSha256 = fileSha256(actualExecutable);
        expect(projectedBrowser.path).toBe(actualExecutable);
        expect(neutralBrowser.path).toBe(actualExecutable);
        expect(projectedBrowser.sha256).toBe(actualSha256);
        expect(neutralBrowser.sha256).toBe(actualSha256);
      } finally {
        await identityServer.close();
      }
    });

    test.afterAll(async () => {
      try {
        await pendingScore;
        await Promise.allSettled(session.pendingProjection === undefined ? [] : [session.pendingProjection]);
        if (session.observation !== undefined) {
          expect(session.observation.fixture.input.candidateSvgSha256).toBe(
            fileSha256(session.observation.fixture.input.candidateSvgPath),
          );
        }
      } finally {
        try {
          await fixturePage?.close();
        } finally {
          if (root !== undefined) fs.rmSync(root, { recursive: true, force: true });
        }
      }
    });
    registerProjectionCases(session);

    test("component scorer forwards frame PNG and preserves paint shape controls", async () => {
      const currentObservation = requirePaintProjectionObservation(session.observation);
      const fixtureRoot = path.dirname(currentObservation.projectedDirectory);
      const bridgeRoot = path.join(fixtureRoot, "native-shape-bridge");
      fs.mkdirSync(bridgeRoot, { recursive: true, mode: 0o700 });
      const bridge = createNativeShapeBridgeFixture(currentObservation.fixture);
      pendingScore = scoreNativeFramePaintProjection(
        bridge.pairs,
        bridge.evidence,
        bridgeRoot,
        "dark",
        new MagickOps(path.join(fixtureRoot, "bridge-magick"), null, "dark"),
      );
      const result = await pendingScore;
      expect([...result.scores.keys()]).toEqual([...NATIVE_FRAME_TARGETS]);
      for (const [slug, score] of result.scores) {
        if (bridge.alteredPngs.has(slug)) expect(score.score, slug).toBeLessThan(99);
        else expect(score.score, slug).toBe(100);
      }
    });
  });
}
