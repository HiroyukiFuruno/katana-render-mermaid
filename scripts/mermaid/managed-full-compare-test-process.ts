import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  type ManagedCommandResult,
  parseChildJson,
  requireScoreProcessOutcome,
  runManagedCommand,
} from "./managed-full-compare-process";
import { fileSha256 } from "./mermaid-pair-manifest";
import { ensureIgnoredTmpParent, expectManagedToolRejections } from "./managed-full-compare-test-common";

test("managed Python route pins the resolved tool and preserves raw logs", () => {
  const root = fs.mkdtempSync(
    path.join(ensureIgnoredTmpParent(path.resolve(process.cwd())), "managed-python-route-"),
  );
  const outputRoot = path.join(root, "run");
  fs.mkdirSync(outputRoot, { mode: 0o700 });
  try {
    const resolvedPython = Bun.which("python3");
    if (resolvedPython === null) throw new Error("test requires the standard python3 tool");
    const pythonPath = fs.realpathSync(resolvedPython);
    const tool = { kind: "python3" as const, path: pythonPath, sha256: fileSha256(pythonPath) };
    const child = runManagedCommand(
      outputRoot,
      "python-usage",
      [pythonPath, "scripts/mermaid/produce_raster_process_evidence.py"],
      process.cwd(),
      tool,
    );
    expect(child.exitCode).toBe(2);
    expect(fs.readFileSync(child.stderrPath, "utf8")).toContain("usage:");
    expect(child.argv[0]).toBe("python3");
    expect(() => parseChildJson(child, "Python usage child")).toThrow();
    const command = JSON.parse(
      fs.readFileSync(path.join(outputRoot, "logs", "python-usage.command.json"), "utf8"),
    ) as { executable: string; resolvedExecutablePath: string; resolvedExecutableSha256: string };
    expect(command).toMatchObject({
      argv: ["python3", "scripts/mermaid/produce_raster_process_evidence.py"],
      executable: "python3",
      resolvedExecutablePath: pythonPath,
      resolvedExecutableSha256: tool.sha256,
    });
    expectManagedToolRejections(outputRoot, root, tool);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("managed Bun route uses the pinned literal script invocation", () => {
  const root = fs.mkdtempSync(
    path.join(ensureIgnoredTmpParent(path.resolve(process.cwd())), "managed-bun-route-"),
  );
  const outputRoot = path.join(root, "run");
  fs.mkdirSync(outputRoot, { mode: 0o700 });
  try {
    const resolvedBun = Bun.which("bun");
    if (resolvedBun === null) throw new Error("test requires the standard bun tool");
    const bunPath = fs.realpathSync(resolvedBun);
    const tool = { kind: "bun" as const, path: bunPath, sha256: fileSha256(bunPath) };
    const child = runManagedCommand(
      outputRoot,
      "bun-help",
      [bunPath, "run", "scripts/mermaid/raster-production-session.ts", "--help"],
      process.cwd(),
      tool,
    );
    expect(child.exitCode).toBe(0);
    expect(fs.readFileSync(child.stdoutPath, "utf8")).toContain("--seed-official");
    const command = JSON.parse(
      fs.readFileSync(path.join(outputRoot, "logs", "bun-help.command.json"), "utf8"),
    ) as { argv: string[]; executable: string; resolvedExecutableSha256: string };
    expect(command).toMatchObject({
      argv: ["bun", "run", "scripts/mermaid/raster-production-session.ts", "--help"],
      executable: "bun",
      resolvedExecutableSha256: tool.sha256,
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("score process exit must match complete score evidence", () => {
  const failed: ManagedCommandResult = {
    label: "score",
    argv: ["bun", "run", "scripts/mermaid/reference-compare.ts"],
    cwd: process.cwd(),
    stdoutPath: "stdout",
    stderrPath: "stderr",
    exitPath: "exit",
    exitCode: 1,
    signal: null,
    spawnError: null,
  };
  expect(() => requireScoreProcessOutcome(failed, false)).not.toThrow();
  expect(() => requireScoreProcessOutcome(failed, true)).toThrow();
  expect(() => requireScoreProcessOutcome({ ...failed, exitCode: 2 }, false)).toThrow();
});
