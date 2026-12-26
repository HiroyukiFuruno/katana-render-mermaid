export interface ManagedToolPin {
  kind: "bun" | "python3";
  path: string;
  sha256: string;
}

export interface ManagedCommandRoute {
  kind: ManagedToolPin["kind"];
  script: string;
}

export interface ManagedCommandResult {
  label: string;
  argv: string[];
  cwd: string;
  stdoutPath: string;
  stderrPath: string;
  exitPath: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  spawnError: string | null;
}
