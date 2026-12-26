import { expect, test } from "bun:test";
import path from "node:path";
import { MagickOps } from "katana-render-validation/reference-score/reference_image_ops";
import { fileSha256 } from "./mermaid-pair-manifest";
import { scoreNativeProductRows } from "./native-product-score";
import { drawDiagram, withFixture, WIDTH, HEIGHT } from "./native_product_score_cases_helpers";
test("native product scoring records known dimension failures and continues the batch", () =>
  withFixture((fixture) => {
    const wrongSize = path.join(fixture.root, "wrong-size-native.png");
    drawDiagram(wrongSize, { width: WIDTH - 1 });
    const batch = scoreNativeProductRows(
      [fixture.pair],
      [{ slug: fixture.pair.slug, png: { path: wrongSize, sha256: fileSha256(wrongSize) } }],
      new Map(),
      new Map(),
      new MagickOps(path.join(fixture.root, "known-dimension-failure"), null, "dark"),
      path.join(fixture.root, "known-dimension-failure"),
    );
    expect(batch.scores).toEqual([]);
    expect(batch.failures).toEqual([
      {
        slug: fixture.pair.slug,
        reason: "paint-projected-raster-dimensions-differ",
        official: { width: WIDTH, height: HEIGHT },
        actual: { width: WIDTH - 1, height: HEIGHT },
      },
    ]);
  }, "native-product-known-dimension-failure"));

test("native product scoring rethrows non-dimension failures", () =>
  withFixture((fixture) => {
    const frame = {
      slug: fixture.pair.slug,
      png: { path: fixture.officialPath, sha256: "0".repeat(64) },
    };
    expect(() =>
      scoreNativeProductRows(
        [fixture.pair],
        [frame],
        new Map(),
        new Map(),
        new MagickOps(path.join(fixture.root, "unexpected-failure"), null, "dark"),
        path.join(fixture.root, "unexpected-failure"),
      ),
    ).toThrow("Native product PNG digest differs from its evidence");
  }, "native-product-unexpected-failure"));
