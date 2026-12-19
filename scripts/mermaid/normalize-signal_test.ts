import { test } from "bun:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";

const modulePath = path.join(import.meta.dir, "normalize-parallel.ts");
const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];
const posixSignalTest = process.platform === "win32" ? test.skip : test;

const grandchildSource = `
process.stdout.write("GRANDCHILD_READY\\n");
process.stdin.on("data", (chunk) => {
  if (chunk.toString().includes("release")) {
    process.stdout.write("GRANDCHILD_RELEASED\\n");
    process.exit(0);
  }
});
`;
const workerSource = `
const { spawn } = require("node:child_process");
const grandchild = spawn(process.execPath, ["-e", process.argv[1]], {
  stdio: ["inherit", "inherit", "inherit"],
});
grandchild.once("close", () => process.stdout.write("WORKER_REAPED\\n"));
`;

const harnessSource = (signal: NodeJS.Signals) => `
import { spawn } from "node:child_process";
import { normalizeReferencePairs } from ${JSON.stringify(modulePath)};
const pair = (slug) => ({
  slug, officialPath: "", katanaPath: "", officialSvgPath: "", katanaSvgPath: "",
});
const result = (input) => ({
  pair: input, officialCanvasPath: "", katanaCanvasPath: "",
  officialContentPath: "", katanaContentPath: "", pairImagePath: "",
});
const grandchild = ${JSON.stringify(grandchildSource)};
process.on(${JSON.stringify(signal)}, () => process.stdout.write("SIGNAL_OBSERVED\\n"));
let started = 0;
const execute = async (_options, input) => {
  started += 1;
  if (input.slug !== "first") {
    process.stdout.write("QUEUED\\n");
    throw new Error("unexpected queued worker");
  }
  const worker = spawn(process.execPath, ["-e", ${JSON.stringify(workerSource)}, grandchild], {
    stdio: ["inherit", "inherit", "inherit"],
  });
  return await new Promise((resolve, reject) => {
    worker.once("error", reject);
    worker.once("close", () => resolve(result(input)));
  });
};
try {
  await normalizeReferencePairs({
    pairs: [pair("first"), pair("second")], outputDir: "", crop: null,
    theme: "dark", workers: 1,
  }, execute);
  process.stdout.write("UNEXPECTED_SUCCESS\\n");
} catch (error) {
  process.stdout.write("INTERRUPTED:" + String(error.message) + "\\n");
}
process.stdout.write("HARNESS_DONE\\n");
`;

for (const signal of signals) {
  posixSignalTest(`waits for worker descendants on ${signal} (POSIX signal delivery)`, async () => {
    const child = spawn(process.execPath, ["-e", harnessSource(signal)], {
      cwd: process.cwd(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    if (child.stdout === null) throw new Error("harness stdout is unavailable");
    const reader = createInterface({ input: child.stdout });
    const lines = reader[Symbol.asyncIterator]();
    const nextLine = async (): Promise<string> => {
      const item = await lines.next();
      if (item.done) throw new Error("harness exited before reporting completion");
      return item.value;
    };
    try {
      assert.equal(await nextLine(), "GRANDCHILD_READY");
      child.kill(signal);
      assert.equal(await nextLine(), "SIGNAL_OBSERVED");
      assert.equal(child.exitCode, null);
      child.stdin?.write("release\n");
      const completed: string[] = [];
      while (completed.at(-1) !== "HARNESS_DONE") completed.push(await nextLine());
      assert.ok(completed.includes("WORKER_REAPED"));
      assert.ok(completed.includes(`INTERRUPTED:normalization interrupted by ${signal}`));
      assert.equal(completed.includes("QUEUED"), false);
      const exitCode =
        child.exitCode ??
        (await new Promise<number | null>((resolve) =>
          child.once("close", (code) => resolve(code)),
        ));
      assert.equal(exitCode, 0);
    } finally {
      child.stdin?.end();
      reader.close();
    }
  });
}
