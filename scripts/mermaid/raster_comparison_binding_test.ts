import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "bun:test";
import { rasterComparisonInventory } from "./raster-comparison-binding";

describe("raster comparison inventory", () => {
  test("excludes only whitespace-only Mermaid fences", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "katana-mermaid-raster-inventory-"));
    try {
      fs.writeFileSync(root + "/01-valid.md", "# valid\n\n```mermaid\nflowchart LR\nA --> B\n```\n");
      fs.writeFileSync(root + "/29-empty.md", "# empty\n\n```mermaid\n \n\t\n```\n");
      expect(rasterComparisonInventory(root)).toEqual(["01-valid"]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
