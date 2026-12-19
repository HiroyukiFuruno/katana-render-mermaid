import { describe, test } from "bun:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { type NormalizeParallelOptions, normalizeReferencePairs } from "./normalize-parallel";
import { MagickOps, type NormalizedPair } from "./reference_image_ops";
import type { ReferencePair } from "./reference_pair_repository";

const pair = (slug: string): ReferencePair => ({
  slug,
  officialPath: `tests/fixtures/mermaid/representative/official-dark/${slug}.png`,
  katanaPath: `tests/fixtures/mermaid/representative/official-dark/${slug}.png`,
  officialSvgPath: "",
  katanaSvgPath: "",
});

const result = (input: ReferencePair): NormalizedPair => ({
  pair: input,
  officialCanvasPath: `${input.slug}-official.png`,
  katanaCanvasPath: `${input.slug}-katana.png`,
  officialContentPath: `${input.slug}-official-content.png`,
  katanaContentPath: `${input.slug}-katana-content.png`,
  pairImagePath: `${input.slug}.png`,
});

const options: NormalizeParallelOptions = {
  pairs: [pair("01-flowchart"), pair("08-03-c4-container"), pair("16-02-pie-chart-pets")],
  outputDir: "/tmp/mermaid-normalize-test",
  crop: null,
  theme: "dark",
  workers: 2,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("normalizeReferencePairs", () => {
  test("preserves input order while work completes out of order", async () => {
    const gates = options.pairs.map(() => deferred<NormalizedPair>());
    const pending = normalizeReferencePairs(
      options,
      async (_options, input) => gates[options.pairs.indexOf(input)].promise,
    );
    gates[1].resolve(result(options.pairs[1]));
    gates[0].resolve(result(options.pairs[0]));
    gates[2].resolve(result(options.pairs[2]));
    const actual = await pending;
    assert.deepEqual(
      actual.map((item) => item.pair.slug),
      options.pairs.map((item) => item.slug),
    );
  });

  test("rejects duplicate slugs before starting a worker", async () => {
    let started = 0;
    await assert.rejects(
      normalizeReferencePairs({ ...options, pairs: [pair("same"), pair("same")] }, async () => {
        started += 1;
        return result(pair("same"));
      }),
      /duplicate reference slug/,
    );
    assert.equal(started, 0);
  });

  test("stops scheduling after a worker failure and recovers the failure", async () => {
    let started = 0;
    let completed = false;
    const gate = deferred<NormalizedPair>();
    const pending = normalizeReferencePairs(options, async (_options, input) => {
      started += 1;
      if (input.slug === "01-flowchart") throw new Error("fixture failure");
      const value = await gate.promise;
      completed = true;
      return value;
    });
    gate.resolve(result(options.pairs[1]));
    await assert.rejects(pending, /fixture failure/);
    assert.equal(started, options.workers);
    assert.equal(completed, true);
  });

  test("matches sequential normalization for a representative PNG", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-normalize-"));
    const sequentialDir = path.join(root, "sequential");
    const parallelDir = path.join(root, "parallel");
    const representative = [pair("01-flowchart")];
    try {
      const sequential = new MagickOps(sequentialDir, null, "dark");
      sequential.prepare();
      const expected = sequential.renderPair(representative[0]);
      const parallel = new MagickOps(parallelDir, null, "dark");
      parallel.prepare();
      const actual = await normalizeReferencePairs({
        ...options,
        pairs: representative,
        outputDir: parallelDir,
        workers: 1,
      });
      const actualPair = actual[0];
      assert.ok(actualPair);
      assert.equal(actualPair.pair.slug, expected.pair.slug);
      for (const key of [
        "officialCanvasPath",
        "katanaCanvasPath",
        "officialContentPath",
        "katanaContentPath",
        "pairImagePath",
      ] as const) {
        const comparison = Bun.spawnSync({
          cmd: ["magick", "compare", "-metric", "AE", actualPair[key], expected[key], "null:"],
          stdout: "pipe",
          stderr: "pipe",
        });
        assert.equal(comparison.exitCode, 0);
        assert.match(comparison.stderr.toString().trim(), /^0(?:\s|$)/);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
