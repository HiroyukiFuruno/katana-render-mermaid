import fs from "node:fs";
import path from "node:path";
import { expect } from "playwright/test";
import { rasterizePaintProjectedReferenceBatch } from "./neutral-svg-browser-rasterizer";
import { test } from "./reference-geometry-browser-controls";
import { type PaintProjectionObservation, requirePaintProjectionObservation, projectionOutput, invalidProjectionInput } from "./reference-geometry-browser-projection-output";
import { type PaintProjectionFixture } from "./reference-geometry-browser-projection-fixture";

interface PaintProjectionScoreCase {
  title: string;
  label: string;
  pngPath: (fixture: PaintProjectionFixture) => string;
  passes: boolean;
}

const paintProjectionScoreCases: readonly PaintProjectionScoreCase[] = [
  {
    title: "keeps the color-only candidate exact while changing RGB and preserving SVG bytes",
    label: "color-only",
    pngPath: (fixture) => fixture.input.candidatePngPath,
    passes: true,
  },
  {
    title: "rejects a candidate with a missing label",
    label: "missing-label",
    pngPath: (fixture) => fixture.missingLabelPngPath,
    passes: false,
  },
  {
    title: "rejects a candidate with a missing edge",
    label: "missing-edge",
    pngPath: (fixture) => fixture.missingEdgePngPath,
    passes: false,
  },
];

export interface ProjectionSession {
  observation?: PaintProjectionObservation;
  pendingProjection?: ReturnType<typeof rasterizePaintProjectedReferenceBatch>;
}

export function registerProjectionCases(session: ProjectionSession): void {
  for (const item of paintProjectionScoreCases) {
    test(item.title, () => {
      const result = requirePaintProjectionObservation(session.observation);
      const score = result.magick.comparePaintProjectedImages(
        result.projectedReferencePngPath,
        item.pngPath(result.fixture),
        result.projectedDirectory,
        item.label,
      ).score;
      if (item.passes) {
        expect(score).toBe(100);
        expect(
          result.magick.compareNormalizedError(
            "RMSE",
            result.fixture.input.officialPngPath,
            result.fixture.input.candidatePngPath,
          ),
        ).toBeGreaterThan(0);
      } else {
        expect(score).toBeLessThan(99);
      }
    });
  }

  test("keeps the neutral geometry raster exact", () => {
    const result = requirePaintProjectionObservation(session.observation);
    expect(
      result.magick.compareGeometryImages(
        result.neutralOfficialPngPath,
        result.neutralCandidatePngPath,
        result.neutralDirectory,
        result.fixture.input.slug,
      ).fullCanvasScore,
    ).toBe(100);
  });

  test("parallel paint projection preserves input order and singleton PNG bytes", async () => {
    const current = requirePaintProjectionObservation(session.observation);
    const output = path.join(path.dirname(current.projectedDirectory), "parallel-order");
    const inputs = ["parallel-first", "parallel-second"].map((slug) =>
      projectionOutput(current.fixture.input, output, slug),
    );
    session.pendingProjection = rasterizePaintProjectedReferenceBatch(inputs, output, "dark");
    const result = await session.pendingProjection;
    expect(result.records.map((record) => record.slug)).toEqual(inputs.map((input) => input.slug));
    const singleton = fs.readFileSync(current.projectedReferencePngPath);
    for (const record of result.records) {
      expect(fs.readFileSync(record.projectedReferencePngPath)).toEqual(singleton);
    }
  });

  test("parallel paint projection drains the successful input before rejecting", async () => {
    const current = requirePaintProjectionObservation(session.observation);
    const root = path.dirname(current.projectedDirectory);
    const output = path.join(root, "parallel-drain");
    const invalid = invalidProjectionInput(root, output, "invalid-drain");
    const valid = projectionOutput(current.fixture.input, output, "valid-drain");
    session.pendingProjection = rasterizePaintProjectedReferenceBatch([invalid, valid], output, "dark");
    await expect(session.pendingProjection).rejects.toThrow(
      "Paint projection cannot map an SVG reference ID",
    );
    expect(fs.readFileSync(valid.outputPngPath)).toEqual(
      fs.readFileSync(current.projectedReferencePngPath),
    );
  });

  test("parallel paint projection preserves both input failures", async () => {
    const current = requirePaintProjectionObservation(session.observation);
    const root = path.dirname(current.projectedDirectory);
    const output = path.join(root, "parallel-errors");
    const inputs = ["invalid-first", "invalid-second"].map((slug) =>
      invalidProjectionInput(root, output, slug),
    );
    session.pendingProjection = rasterizePaintProjectedReferenceBatch(inputs, output, "dark");
    const error: unknown = await session.pendingProjection.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(AggregateError);
    if (!(error instanceof AggregateError)) throw new Error("Expected both projection errors");
    expect(error.errors).toHaveLength(inputs.length);
    for (const reason of error.errors) {
      expect(String(reason)).toContain("Paint projection cannot map an SVG reference ID");
    }
  });
}
