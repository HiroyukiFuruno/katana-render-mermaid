import { expect, test } from "bun:test";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { MagickOps } from "katana-render-validation/reference-score/reference_image_ops";
import { fileSha256 } from "./mermaid-pair-manifest";
import { scoreNativeProductRows } from "./native-product-score";
import { drawDiagram, scoreFixture, withFixture, WIDTH, HEIGHT } from "./native_product_score_cases_helpers";
test("native C4 shape score uses actual PNG RGB edge support and keeps RGB separate", () =>
  withFixture((fixture) => {
    const recolored = path.join(fixture.root, "recolored.png");
    drawDiagram(fixture.projectedPath, { inverted: true });
    drawDiagram(recolored, { inverted: true });
    const row = scoreFixture(fixture, recolored, "palette-inversion");
    expect(row?.actualPngShape?.score).toBe(100);
    expect(row?.rgbScore).toBeLessThan(99);
    expect(row?.passed).toBe(true);
    expect(row?.actualPngShape?.policy).toBe("paint-aligned-rgb-channel-edge-support-v2");
    expect(row?.scoreSemantics).toBe(
      "actual-png-paint-aligned-rgb-channel-edge-support-v2+paint-projected-reference-v1",
    );
    expect(row?.actualPngShape?.projectedReferencePngSha256).toBe(
      fileSha256(fixture.projectedPath),
    );
  }));

test("native C4 shape score rejects an unpinned projected reference", () =>
  withFixture((fixture) => {
    const actual = path.join(fixture.root, "unverified-reference.png");
    drawDiagram(actual);
    const frame = { slug: fixture.pair.slug, png: { path: actual, sha256: fileSha256(actual) } };
    expect(() =>
      scoreNativeProductRows(
        [fixture.pair],
        [frame],
        new Map([
          [
            fixture.pair.slug,
            {
              policy: "raw-svg-geometry-candidate-computed-paint-v1" as const,
              score: 100,
              structuralIntegrityAccepted: true,
              reasons: [],
              maxTransformDelta: 0,
              fullCanvasRmseScore: 100,
              fullCanvasMaeScore: 100,
              contentRmseScore: 100,
              contentMaeScore: 100,
              width: WIDTH,
              height: HEIGHT,
              evidenceSha256: "a".repeat(64),
            },
          ],
        ]),
        new Map(),
        new MagickOps(path.join(fixture.root, "unverified-reference"), null, "dark"),
        path.join(fixture.root, "unverified-reference"),
      ),
    ).toThrow("Missing native paint reference pin");
  }));

test("native C4 shape score rejects missing interior text despite projected score 100", () =>
  withFixture((fixture) => {
    const actual = path.join(fixture.root, "missing-text.png");
    drawDiagram(actual, { text: false });
    const row = scoreFixture(fixture, actual, "missing-text");
    expect(row?.paintProjectedReference?.score).toBe(100);
    expect(row?.actualPngShape?.score).toBeLessThan(99);
    expect(row?.score).toBeLessThan(99);
    expect(row?.passed).toBe(false);
  }));

test("native C4 shape score rejects missing connector and shifted geometry", () =>
  withFixture((fixture) => {
    const missingLine = path.join(fixture.root, "missing-line.png"),
      shifted = path.join(fixture.root, "shifted.png");
    drawDiagram(missingLine, { connector: false });
    drawDiagram(shifted, { shiftX: 3 });
    for (const row of [
      scoreFixture(fixture, missingLine, "missing-line"),
      scoreFixture(fixture, shifted, "shifted"),
    ]) {
      expect(row?.actualPngShape?.score).toBeLessThan(99);
      expect(row?.passed).toBe(false);
    }
  }));

test("native C4 edge support retains a quantized equal-luminance RGB boundary", () =>
  withFixture((fixture) => {
    const swapped = path.join(fixture.root, "equal-luminance-swapped.png"),
      removed = path.join(fixture.root, "equal-luminance-boundary-removed.png");
    const gray8 = (color: string) =>
      execFileSync(
        "magick",
        [`xc:${color}`, "-colorspace", "Gray", "-format", "%[fx:round(255*intensity)]", "info:"],
        { encoding: "utf8" },
      );
    expect(gray8("#ff0000")).toBe(gray8("#004b00"));
    drawDiagram(fixture.officialPath, { splitPalette: "red-green" });
    drawDiagram(fixture.projectedPath, { splitPalette: "red-green" });
    drawDiagram(swapped, { splitPalette: "green-red" });
    drawDiagram(removed, { splitPalette: "red-red" });
    expect(scoreFixture(fixture, swapped, "equal-luminance-swapped")?.actualPngShape?.score).toBe(
      100,
    );
    expect(
      scoreFixture(fixture, removed, "equal-luminance-boundary-removed")?.actualPngShape?.score,
    ).toBeLessThan(99);
  }));

test("native C4 edge support rejects actual PNG dimension mismatch", () =>
  withFixture((fixture) => {
    const wrongSize = path.join(fixture.root, "wrong-size.png");
    drawDiagram(wrongSize, { width: WIDTH - 1 });
    expect(() =>
      new MagickOps(
        path.join(fixture.root, "dimension-check"),
        null,
        "dark",
      ).compareRgbChannelEdgeSupportImages(
        fixture.officialPath,
        wrongSize,
        path.join(fixture.root, "dimension-check", "work"),
        fixture.pair.slug,
      ),
    ).toThrow("Actual PNG dimensions differ");
  }));

test("native product RGB score reads actual frame PNG and rejects missing frames", () =>
  withFixture((fixture) => {
    const browserPath = path.join(fixture.root, "browser.png"),
      nativePath = path.join(fixture.root, "native.png");
    drawDiagram(browserPath);
    drawDiagram(nativePath, { shiftX: 3 });
    const browserScore = new MagickOps(path.join(fixture.root, "browser-magick"), null, "dark");
    browserScore.prepare();
    expect(
      browserScore.comparePaintProjectedImages(
        fixture.officialPath,
        browserPath,
        path.join(fixture.root, "browser-magick", "work"),
        fixture.pair.slug,
      ).score,
    ).toBe(100);
    expect(scoreFixture(fixture, nativePath, "rgb-mismatch")?.passed).toBe(false);
    expect(scoreFixture(fixture, fixture.officialPath, "rgb-match")?.passed).toBe(true);
    expect(() =>
      scoreNativeProductRows(
        [fixture.pair],
        [],
        new Map(),
        new Map(),
        new MagickOps(path.join(fixture.root, "missing"), null, "dark"),
        path.join(fixture.root, "missing"),
      ),
    ).toThrow("Native product frame inventory differs");
  }, "native-product-score-fixture"));
