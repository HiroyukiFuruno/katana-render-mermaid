import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeForComparison } from "./normalize-comparison";
import type { CliParsedOptions } from "./reference_compare_options";
import { MagickOps } from "./reference_image_ops";
import type { ReferencePair } from "./reference_pair_repository";
import { ReferenceScorer } from "./reference_score";

test("parallel normalization preserves real representative images and scores", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-score-comparison-"));
  const previousJobs = process.env.MERMAID_SCORE_JOBS;
  const previousGroups = process.env.MERMAID_ACTIVE_GROUPS;
  const names = ["01-flowchart", "11-01-gantt-chart-status-colors", "16-02-pie-chart-pets"];
  const fixtureDir = path.resolve("tests/fixtures/mermaid/representative/official-dark");
  const pairs: ReferencePair[] = names.map((slug) => ({
    slug,
    officialPath: path.join(fixtureDir, `${slug}.png`),
    katanaPath: path.join(
      fixtureDir,
      `${slug === "16-02-pie-chart-pets" ? "01-flowchart" : slug}.png`,
    ),
    officialSvgPath: path.join(fixtureDir, `${slug}.svg`),
    katanaSvgPath: path.join(fixtureDir, `${slug}.svg`),
  }));
  try {
    const sequentialDir = path.join(root, "sequential");
    const parallelDir = path.join(root, "parallel");
    const sequential = new MagickOps(sequentialDir, null, "dark");
    sequential.prepare();
    const before = performance.now();
    const expected = pairs.map((pair) => sequential.renderPair(pair));
    const expectedScores = new ReferenceScorer(sequential, 95).score(expected);
    const expectedSheet = sequential.renderContactSheet(expected.map((pair) => pair.pairImagePath));
    const sequentialMs = performance.now() - before;

    const parallel = new MagickOps(parallelDir, null, "dark");
    parallel.prepare();
    process.env.MERMAID_SCORE_JOBS = "3";
    process.env.MERMAID_ACTIVE_GROUPS = "1";
    const options: CliParsedOptions = {
      officialDir: fixtureDir,
      katanaDir: fixtureDir,
      outputDir: parallelDir,
      katanaCrop: null,
      baselineScoresPath: null,
      minScore: 95,
      theme: "dark",
    };
    const started = performance.now();
    const actual = await normalizeForComparison(pairs, options);
    const actualScores = new ReferenceScorer(parallel, 95).score(actual);
    const actualSheet = parallel.renderContactSheet(actual.map((pair) => pair.pairImagePath));
    const parallelMs = performance.now() - started;
    expect(actualScores).toEqual(expectedScores);
    expect(actualScores).toHaveLength(3);
    expect(actualScores.some((score) => !score.passed)).toBe(true);
    for (const [left, right] of [
      ...expected.map((item, index) => [item.pairImagePath, actual[index]?.pairImagePath]),
      [expectedSheet, actualSheet],
    ]) {
      if (left === undefined || right === undefined) throw new Error("comparison image missing");
      const comparison = Bun.spawnSync({
        cmd: ["magick", "compare", "-metric", "AE", left, right, "null:"],
        stderr: "pipe",
      });
      expect(comparison.exitCode).toBe(0);
      expect(comparison.stderr.toString().trim()).toMatch(/^0(?:\s|$)/);
    }
    console.log(
      `Mermaid 3-fixture diagnostic: sequential=${sequentialMs.toFixed(0)}ms parallel=${parallelMs.toFixed(0)}ms`,
    );
  } finally {
    if (previousJobs === undefined) delete process.env.MERMAID_SCORE_JOBS;
    else process.env.MERMAID_SCORE_JOBS = previousJobs;
    if (previousGroups === undefined) delete process.env.MERMAID_ACTIVE_GROUPS;
    else process.env.MERMAID_ACTIVE_GROUPS = previousGroups;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
