import { spawnSync } from "node:child_process";
import type { ManagedCommandRoute } from "./managed-full-compare-process-types";

export function spawnManagedRoute(
  route: ManagedCommandRoute,
  argv: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  stdoutFd: number,
  stderrFd: number,
) {
  const stdio: ["ignore", number, number] = ["ignore", stdoutFd, stderrFd];
  if (route.kind === "python3") {
    if (route.script === "scripts/release/verify_html_performance_evidence.py") {
      return spawnSync(
        "python3",
        ["scripts/release/verify_html_performance_evidence.py", ...argv.slice(2)],
        {
          cwd,
          env,
          stdio,
        },
      );
    }
    return route.script === "scripts/mermaid/produce_native_cli_build_receipt.py"
      ? spawnSync(
          "python3",
          ["scripts/mermaid/produce_native_cli_build_receipt.py", ...argv.slice(2)],
          { cwd, env, stdio },
        )
      : spawnSync(
          "python3",
          ["scripts/mermaid/produce_raster_process_evidence.py", ...argv.slice(2)],
          { cwd, env, stdio },
        );
  }
  switch (route.script) {
    case "scripts/mermaid/raster-production-session.ts":
      return spawnSync(
        "bun",
        ["run", "scripts/mermaid/raster-production-session.ts", ...argv.slice(3)],
        { cwd, env, stdio },
      );
    case "scripts/mermaid/native-render-provenance.ts":
      return spawnSync(
        "bun",
        ["run", "scripts/mermaid/native-render-provenance.ts", ...argv.slice(3)],
        { cwd, env, stdio },
      );
    case "scripts/mermaid/raster-comparison-binding.ts":
      return spawnSync(
        "bun",
        ["run", "scripts/mermaid/raster-comparison-binding.ts", ...argv.slice(3)],
        { cwd, env, stdio },
      );
    case "scripts/mermaid/reference-compare.ts":
      return spawnSync("bun", ["run", "scripts/mermaid/reference-compare.ts", ...argv.slice(3)], {
        cwd,
        env,
        stdio,
      });
    default:
      throw new Error("Managed command script route was not validated");
  }
}
