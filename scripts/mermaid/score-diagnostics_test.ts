import { expect, test } from "bun:test";
import { scoreSummary } from "./score-diagnostics";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { producerDiagnostic } from "./score-japanese-preflight";

test("Japanese preflight reports source locations without exposing stderr", () => {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "score-test-"));
  try {
    expect(producerDiagnostic(dir)).toBe("no producer stderr");
    fs.mkdirSync(path.join(dir, "batch"));
    const raw = '  File "/private/process_proof.py", line 44, in secret\nValueError: private';
    fs.writeFileSync(path.join(dir, "batch/evidence.stderr"), raw);
    expect(producerDiagnostic(dir)).toBe(`ValueError process_proof.py line 44 stderr bytes ${raw.length}`);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

test("diagnostics report sorted indices without disclosing fixture text", () => {
  expect(
    scoreSummary("en", "product", ["private", "another"], {
      minimumScore: 0,
      accepted: false,
      scores: [{ slug: "private", passed: false, score: 98.5 }],
      failures: [
        {
          slug: "another",
          reason: "private",
          official: { width: 100, height: 75 },
          actual: { width: 100, height: 74 },
        },
      ],
    }),
  ).toEqual([
    "score-check en product minimum 0.000000 accepted 0",
    "score-check en product fixture 1 score 98.500000",
    "score-check en product fixture 0 dimensions 100x75 100x74",
  ]);
});
