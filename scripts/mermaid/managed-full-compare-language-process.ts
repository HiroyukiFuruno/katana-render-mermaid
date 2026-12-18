import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import {
  type ManagedCommandResult,
  type ManagedToolPin,
  requireCommandSuccess,
  runManagedCommand,
} from "./managed-full-compare-process";
import type { ManagedStep } from "./managed-full-compare-language-types";

export function candidateFixtureArgumentPairs(candidateFixtures: string): {
  nativeRender: ["--fixtures-dir", string];
  rasterProcess: ["--fixtures", string];
} {
  return {
    nativeRender: ["--fixtures-dir", candidateFixtures],
    rasterProcess: ["--fixtures", candidateFixtures],
  };
}

export function runStep(
  request: ManagedFullCompareRequest,
  outputRoot: string,
  steps: ManagedStep[],
  label: string,
  argv: string[],
  cwd = request.repositoryRoot,
): ManagedCommandResult {
  const result = runManagedCommand(outputRoot, label, argv, cwd, commandTool(request, argv));
  recordManagedStep(steps, result);
  requireCommandSuccess(result);
  return result;
}

export function runScoringStep(
  request: ManagedFullCompareRequest,
  outputRoot: string,
  steps: ManagedStep[],
  label: string,
  argv: string[],
): ManagedCommandResult {
  const result = runManagedCommand(outputRoot, label, argv, request.repositoryRoot, commandTool(request, argv));
  recordManagedStep(steps, result);
  if (result.spawnError !== null || result.signal !== null || ![0, 1].includes(result.exitCode ?? -1)) {
    requireCommandSuccess(result);
  }
  return result;
}

function commandTool(request: ManagedFullCompareRequest, argv: string[]): ManagedToolPin {
  if (argv[0] === request.tools.bun.path) return { kind: "bun", ...request.tools.bun };
  if (argv[0] === request.tools.python.path) return { kind: "python3", ...request.tools.python };
  throw new Error("Managed command executable does not match its pinned Bun/Python tool");
}

function recordManagedStep(steps: ManagedStep[], result: ManagedCommandResult): void {
  steps.push({
    label: result.label,
    argv: result.argv,
    cwd: result.cwd,
    stdoutPath: result.stdoutPath,
    stderrPath: result.stderrPath,
    exitPath: result.exitPath,
    actualExitCode: result.exitCode,
    signal: result.signal,
    spawnError: result.spawnError,
  });
}
