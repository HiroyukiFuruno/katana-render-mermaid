import fs from "node:fs";
import type { ManagedCommandResult } from "./managed-full-compare-process-types";

export function requireCommandSuccess(result: ManagedCommandResult): void {
  if (result.spawnError !== null)
    throw new Error(`${result.label} failed to spawn: ${result.spawnError}`);
  if (result.exitCode !== 0 || result.signal !== null) {
    throw new Error(
      `${result.label} exited unsuccessfully: ${String(result.exitCode)} ${String(result.signal)}`,
    );
  }
}

export function requireScoreProcessOutcome(result: ManagedCommandResult, accepted: boolean): void {
  if (
    result.spawnError !== null ||
    result.signal !== null ||
    ![0, 1].includes(result.exitCode ?? -1)
  ) {
    requireCommandSuccess(result);
  }
  const expectedExitCode = accepted ? 0 : 1;
  if (result.exitCode !== expectedExitCode) {
    throw new Error(`${result.label} exit does not match its complete score evidence`);
  }
}

export function writeExclusive(filePath: string, value: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });
}

export function parseChildJson<T>(result: ManagedCommandResult, label: string): T {
  try {
    return JSON.parse(fs.readFileSync(result.stdoutPath, "utf8")) as T;
  } catch {
    throw new Error(`${label} stdout did not contain its required JSON response`);
  }
}
