import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect } from "playwright/test";
import { rasterizePaintProjectedReferenceBatch } from "./neutral-svg-browser-rasterizer";
import { test } from "./reference-geometry-browser-controls";
import { createPaintProjectionInput, paintProjectionSvgWithIds } from "./reference-geometry-browser-projection-fixture";

const paintProjectionIdMapCases = [
  {
    name: "same mapping",
    candidateIds: ["candidate-root", "shared", "shared"] as const,
    officialIds: ["official-root", "target-shared", "target-shared"] as const,
    rejected: false,
  },
  {
    name: "source maps to different targets",
    candidateIds: ["candidate-root", "shared", "shared"] as const,
    officialIds: ["official-root", "target-a", "target-b"] as const,
    rejected: true,
  },
  {
    name: "targets map from different sources",
    candidateIds: ["candidate-root", "source-a", "source-b"] as const,
    officialIds: ["official-root", "target-shared", "target-shared"] as const,
    rejected: true,
  },
];

export function registerProjectionIds(): void {
  for (const item of paintProjectionIdMapCases) {
    test(`paint projection allows repeated IDs only for one-to-one repeated mappings: ${item.name}`, async () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "krr-paint-id-map-"));
      try {
        const input = createPaintProjectionInput(
          root,
          paintProjectionSvgWithIds(item.officialIds, "#444444"),
          paintProjectionSvgWithIds(item.candidateIds, "#4682d8"),
        );
        const run = rasterizePaintProjectedReferenceBatch(
          [input],
          path.join(root, "projected"),
          "dark",
        );
        if (item.rejected) {
          await expect(run).rejects.toThrow("Paint projection cannot map an SVG reference ID");
        } else {
          await expect(run).resolves.toMatchObject({ records: [{ slug: input.slug }] });
        }
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  }
}
