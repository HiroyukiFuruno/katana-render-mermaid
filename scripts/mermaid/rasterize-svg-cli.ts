import path from "node:path";
import { DiagramTheme, type DiagramThemeName } from "./diagram_theme";
import {
  assertReferenceScope,
  type OfficialReferenceMode,
  referenceMode,
} from "./official-reference-mode";
import type { RasterProductionSession } from "./raster-production-session";

export interface CliParsedOptions {
  inputDir: string;
  outputDir: string;
  theme: DiagramThemeName;
  fixturesDir?: string;
  fixtureGlob?: string;
  nativeBindingsPath?: string;
  referenceMode: OfficialReferenceMode;
  referenceScope: "formal" | "diagnostic";
  rasterSession?: RasterProductionSession;
  rasterSessionConfigPath?: string;
  rasterSessionConfigSha256?: string;
}

export const CliOptions = {
  parse(argv: string[]): CliParsedOptions {
    CliOptions.exitIfHelp(argv);
    const mode = referenceMode(CliOptions.get(argv, "--reference-mode", "strictVendorOriginal"));
    const scope = CliOptions.get(argv, "--reference-scope", "formal");
    if (scope !== "formal" && scope !== "diagnostic") {
      throw new Error(`Unsupported reference scope: ${scope}`);
    }
    assertReferenceScope(mode, scope);
    const fixturesDir = CliOptions.getOptional(argv, "--fixtures-dir");
    const fixtureGlob = CliOptions.getOptional(argv, "--fixture-glob");
    if ((fixturesDir === undefined) !== (fixtureGlob === undefined)) {
      throw new Error("Fixture source binding requires both --fixtures-dir and --fixture-glob");
    }
    if (mode === "strictVendorOriginal" && fixturesDir === undefined) {
      throw new Error("Strict rasterization requires --fixtures-dir and --fixture-glob");
    }
    const inputDir = path.resolve(CliOptions.get(argv, "--input", "tmp/mermaid-sample-official"));
    const nativeBindingsPath = CliOptions.getOptional(argv, "--native-bindings");
    if (mode === "strictVendorOriginal" && nativeBindingsPath !== undefined) {
      throw new Error("Strict native render bindings must be beside the input SVG files");
    }
    return {
      inputDir,
      outputDir: path.resolve(CliOptions.get(argv, "--output", "tmp/mermaid-sample-browser")),
      theme: DiagramTheme.parse(CliOptions.get(argv, "--theme", "dark")).name,
      ...(fixturesDir === undefined ? {} : { fixturesDir: path.resolve(fixturesDir) }),
      ...(fixtureGlob === undefined ? {} : { fixtureGlob }),
      ...(nativeBindingsPath === undefined
        ? mode === "strictVendorOriginal"
          ? { nativeBindingsPath: path.join(inputDir, "render-bindings.json") }
          : {}
        : { nativeBindingsPath: path.resolve(nativeBindingsPath) }),
      referenceMode: mode,
      referenceScope: scope,
      rasterSessionConfigPath: CliOptions.get(argv, "--raster-session-config", ""),
      rasterSessionConfigSha256: CliOptions.get(argv, "--raster-session-config-sha", ""),
    };
  },

  get(argv: string[], name: string, fallback: string): string {
    const index = argv.indexOf(name);
    return index >= 0 ? (argv.at(index + 1) ?? fallback) : fallback;
  },

  getOptional(argv: string[], name: string): string | undefined {
    const index = argv.indexOf(name);
    return index < 0 ? undefined : argv.at(index + 1);
  },

  exitIfHelp(argv: string[]) {
    if (argv.includes("--help")) {
      console.log(
        "Usage: bun run scripts/mermaid/rasterize-svg-dir.ts --input DIR --output DIR [--theme dark|light] [--reference-mode strictVendorOriginal|legacyNormalized] [--reference-scope formal|diagnostic] [--fixtures-dir DIR --fixture-glob GLOB]",
      );
      process.exit(0);
    }
  },
};
