import fs from "node:fs";
import path from "node:path";
import type { ManagedCommandResult, ManagedToolPin } from "./managed-full-compare-process-types";
import { managedToolStillMatches, resolveManagedTool, validateManagedCommand } from "./managed-full-compare-process-route";
import { spawnManagedRoute } from "./managed-full-compare-process-spawn";
import { writeExclusive } from "./managed-full-compare-process-outcomes";

export function runManagedCommand(
  outputRoot: string,
  label: string,
  argv: string[],
  cwd: string,
  tool: ManagedToolPin,
): ManagedCommandResult {
  const route = validateManagedCommand(argv, tool);
  const pathSnapshot = process.env.PATH ?? "";
  const resolvedTool = resolveManagedTool(tool, pathSnapshot);
  const childEnvironment = { ...process.env, PATH: pathSnapshot };
  const normalizedArgv = [resolvedTool.name, ...argv.slice(1)];
  const logRoot = path.join(outputRoot, "logs");
  fs.mkdirSync(logRoot, { recursive: true, mode: 0o700 });
  const stdoutPath = path.join(logRoot, `${label}.stdout.raw`);
  const stderrPath = path.join(logRoot, `${label}.stderr.raw`);
  const exitPath = path.join(logRoot, `${label}.exit.json`);
  const commandPath = path.join(logRoot, `${label}.command.json`);
  writeExclusive(commandPath, {
    argv: normalizedArgv,
    cwd,
    executable: resolvedTool.name,
    resolvedExecutablePath: resolvedTool.path,
    resolvedExecutableSha256: tool.sha256,
  });
  const stdoutFd = fs.openSync(stdoutPath, "wx", 0o600);
  let stderrFd: number | null = null;
  let exitCode: number | null = null;
  let signal: NodeJS.Signals | null = null;
  let spawnError: string | null = null;
  try {
    stderrFd = fs.openSync(stderrPath, "wx", 0o600);
    const child = spawnManagedRoute(route, argv, cwd, childEnvironment, stdoutFd, stderrFd);
    exitCode = child.status;
    signal = child.signal;
    spawnError = child.error?.message ?? null;
    if (!managedToolStillMatches(tool, resolvedTool.path)) {
      spawnError = "Managed command executable changed during execution";
    }
  } catch (error) {
    spawnError = error instanceof Error ? error.message : String(error);
  } finally {
    if (stderrFd !== null) fs.closeSync(stderrFd);
    fs.closeSync(stdoutFd);
  }
  const result: ManagedCommandResult = {
    label,
    argv: normalizedArgv,
    cwd,
    stdoutPath,
    stderrPath,
    exitPath,
    exitCode,
    signal,
    spawnError,
  };
  writeExclusive(exitPath, {
    label,
    actualExitCode: exitCode,
    signal,
    spawnError,
    stdoutPath,
    stderrPath,
  });
  return result;
}
