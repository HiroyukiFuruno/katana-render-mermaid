import { afterEach, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { materializeOfficialLayerView } from "./official-reference-layer-view";
import { routeOfficialLayers } from "./layered-official-routing";
import { writeOfficialLane } from "./prepare-official-differential";
import { readPinnedLayeredOfficialPlan } from "./official-layered-raster-config";

const runs: string[] = [];
afterEach(() => {
  for (const run of runs.splice(0)) fs.rmSync(run, { recursive: true });
});

function inputs() {
  const run = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "mermaid-view-"));
  runs.push(run);
  const base = path.join(run, "base"), fresh = path.join(run, "fresh"), output = path.join(run, "view");
  fs.mkdirSync(base);
  fs.mkdirSync(fresh);
  for (const suffix of [".svg", ".rendered.svg", ".png", ".pair.json"]) {
    fs.writeFileSync(path.join(base, `a${suffix}`), `old a${suffix}`);
    fs.writeFileSync(path.join(base, `b${suffix}`), `old b${suffix}`);
    fs.writeFileSync(path.join(fresh, `b${suffix}`), `new b${suffix}`);
  }
  const routes = routeOfficialLayers(
    ["a", "b"], { reuse: ["a"], generate: ["b"] }, ["a", "b"], ["b"],
  );
  return { base, fresh, output, routes };
}

test("full reuse emits a pinned base-only plan for the current candidate", () => {
  const { base, output } = inputs();
  fs.mkdirSync(output);
  const inventory = ["a", "b"];
  const plan = { reuse: inventory, generate: [] };
  const pin = (name: string) => ({ path: path.join(base, name), sha256: "a".repeat(64) });
  const role = {
    pairDirectory: base, receiptPath: pin("receipt").path, receiptSha256: pin("receipt").sha256,
    processEvidencePath: pin("process").path, processEvidenceSha256: pin("process").sha256,
  };
  const lane = writeOfficialLane("en", {
    fixtures: base, officialTemplate: pin("template"), officialReceipt: pin("receipt"),
    officialProcessEvidence: pin("process"), officialPairDirectory: base,
  }, output, {
    base: { inventory, role }, fresh: null, plan,
    routes: routeOfficialLayers(inventory, plan, inventory, []),
  });
  expect(lane.officialFreshTemplate).toBeUndefined();
  const registered = lane.officialLayerPlan;
  expect(registered).toBeDefined();
  expect(readPinnedLayeredOfficialPlan(registered.path, registered.sha256)).toEqual({
    base: { inventory, role }, fresh: null, ...plan,
  });
});

test("materializes the fresh override and does not link mutable originals", () => {
  const { base, fresh, output, routes } = inputs();
  const result = materializeOfficialLayerView(output, { base, fresh }, routes);
  expect(fs.readFileSync(path.join(result.directory, "a.png"), "utf8")).toBe("old a.png");
  expect(fs.readFileSync(path.join(result.directory, "b.png"), "utf8")).toBe("new b.png");
  expect(fs.statSync(path.join(result.directory, "a.png")).ino).not.toBe(fs.statSync(path.join(base, "a.png")).ino);
  fs.writeFileSync(path.join(base, "a.png"), "changed");
  expect(() => result.assertUnchanged()).toThrow("input changed");
});

test("rejects a symlink and does not overwrite an existing view", () => {
  const { base, fresh, output, routes } = inputs();
  fs.unlinkSync(path.join(fresh, "b.svg"));
  fs.symlinkSync(path.join(base, "b.svg"), path.join(fresh, "b.svg"));
  expect(() => materializeOfficialLayerView(output, { base, fresh }, routes)).toThrow("regular file");
  expect(() => materializeOfficialLayerView(output, { base, fresh }, routes)).toThrow();
});
