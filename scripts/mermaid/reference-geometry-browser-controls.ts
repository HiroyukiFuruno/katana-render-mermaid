import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { type Browser } from "playwright";
import { test as base, expect } from "playwright/test";
import { parsePaintProjectedReferenceEvidence } from "./managed-full-compare-results";
import { fileSha256 } from "./mermaid-pair-manifest";
import { scoreNativeProductRows } from "./native-product-score";
import { type PageHandle } from "./official-renderer-types";
import { MagickOps } from "./reference_image_ops";
import { type ReferencePair } from "./reference_pair_repository";
import { scorePaintProjectedReferenceTargets } from "./reference_svg_geometry_scoring";
import { renderAaColorControl } from "./reference-geometry-browser-aa";

type LowContrastC4 = {
  root: string;
  pair: ReferencePair;
  projection: Awaited<ReturnType<typeof scorePaintProjectedReferenceTargets>>;
};

export const test = base.extend<{ lowContrastC4: LowContrastC4 }>({
  lowContrastC4: [
    async ({ browser }, use) => {
      const root = fs.realpathSync(
        fs.mkdtempSync(path.join(os.tmpdir(), "krr-c4-low-contrast-control-")),
      );
      try {
        await use(await prepareLowContrastC4(root, browser));
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    },
    // 実画像の取得とImageMagickの採点が終わるまで、一時ディレクトリを保持する。
    { timeout: 10_000 },
  ],
});

async function prepareLowContrastC4(root: string, browser: Browser): Promise<LowContrastC4> {
  const page = await browser.newPage({
    viewport: { width: 1520, height: 845 },
    deviceScaleFactor: 1,
  });
  let pair: ReferencePair;
  try {
    pair = await captureLowContrastC4Control(root, page);
  } finally {
    await page.close();
  }
  const output = path.join(root, "projection");
  fs.mkdirSync(output);
  const magick = new MagickOps(path.join(root, "projection-metrics"), null, "dark");
  magick.prepare();
  const projection = await scorePaintProjectedReferenceTargets([pair], output, "dark", magick);
  return { root, pair, projection };
}

async function captureLowContrastC4Control(root: string, page: PageHandle): Promise<ReferencePair> {
  const sourcePath = path.resolve("tests/fixtures/mermaid/en/official-dark/08-04-c4-component.svg");
  const storedSource = fs.readFileSync(sourcePath, "utf8");
  const source = storedSource.replaceAll("#e0e0e0", "#444444");
  const colored = source.replaceAll("#444444", "#e0e0e0");
  expect(colored).not.toBe(source);
  const pair = {
    slug: "08-04-c4-component",
    officialSvgPath: path.join(root, "official.svg"),
    officialPath: path.join(root, "official.png"),
    katanaSvgPath: path.join(root, "candidate.svg"),
    katanaPath: path.join(root, "actual.png"),
  };
  fs.writeFileSync(pair.officialSvgPath, source, { flag: "wx" });
  fs.writeFileSync(pair.katanaSvgPath, colored, { flag: "wx" });
  await renderAaColorControl(page, source, pair.officialPath);
  const originalGeometry = await readColorControlGeometry(page);
  await renderAaColorControl(page, colored, pair.katanaPath);
  expect(await readColorControlGeometry(page)).toEqual(originalGeometry);
  expect(fs.readFileSync(sourcePath, "utf8")).toBe(storedSource);
  return pair;
}

function readColorControlGeometry(page: PageHandle) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll("#diagram svg text"), (node) => {
      const text = node as SVGTextElement;
      const box = text.getBBox();
      const matrix = text.getScreenCTM();
      if (matrix === null) throw new Error("C4 control text has no screen transform");
      const style = getComputedStyle(text);
      return {
        text: text.textContent,
        box: [box.x, box.y, box.width, box.height],
        matrix: [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f],
        font: [style.fontFamily, style.fontSize, style.fontWeight, style.fontStyle],
      };
    }),
  );
}

export function expectLowContrastC4ProductScore(
  root: string,
  pair: ReferencePair,
  projected: Awaited<ReturnType<typeof scorePaintProjectedReferenceTargets>>,
) {
  const evidence = parsePaintProjectedReferenceEvidence(
    JSON.parse(fs.readFileSync(projected.evidencePath, "utf8")),
  );
  const expected = evidence.pairs[0];
  if (expected === undefined) throw new Error("C4 control produced no paint projection");
  const frame = {
    slug: pair.slug,
    png: { path: pair.katanaPath, sha256: fileSha256(pair.katanaPath) },
  };
  const bindings = new Map([
    [
      pair.slug,
      {
        projectedPng: {
          path: expected.projectedReference.pngPath,
          sha256: expected.projectedReference.pngSha256,
        },
        officialPngSha256: fileSha256(pair.officialPath),
        actualPngSha256: frame.png.sha256,
        evidenceSha256: projected.evidenceSha256,
      },
    ],
  ]);
  const directory = path.join(root, "native-score");
  const row = scoreNativeProductRows(
    [pair],
    [frame],
    projected.scores,
    bindings,
    new MagickOps(directory, null, "dark"),
    directory,
  ).scores[0];
  expect(row?.rgbScore).toBeLessThan(99);
  expect(row?.actualPngShape?.score).toBeGreaterThanOrEqual(99);
  expect(row?.passed).toBe(true);
}
