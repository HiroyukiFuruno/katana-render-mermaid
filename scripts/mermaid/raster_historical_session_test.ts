import { expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { candidateSessionArgv } from "./managed-full-compare-language-argv";
import type { ManagedFullCompareRequest } from "./managed-full-compare-input";
import type { ManagedLanguagePaths } from "./managed-full-compare-language-types";
import {
  RasterProductionSession,
  readPinnedRasterSessionConfig,
  writeCandidateRasterSessionConfig,
} from "./raster-production-session";
import { rasterSha256 } from "./raster-production-binding";

function fixture() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mermaid-historical-session-")));
  const attempt = path.join(root, "attempt"), output = path.join(root, "output");
  fs.mkdirSync(attempt);
  fs.mkdirSync(output);
  const endpoints = (["producer", "playwright", "lock", "runtime", "font", "config"] as const)
    .map((kind) => {
      const endpoint = path.join(root, kind);
      fs.writeFileSync(endpoint, kind);
      return { name: kind, kind, version: "historical", path: endpoint };
    });
  const configPath = path.join(root, "official.json");
  const python = Bun.which("python3");
  if (!python) throw new Error("python3 not available");
  const observerPython = fs.realpathSync(python);
  const config = {
    schema: "katana-mermaid-raster-producer-input-v1",
    diagnosticOnly: true,
    accepted: false,
    role: "official",
    attempt,
    nonce: "historical-nonce",
    inventory: ["unit"],
    outputDir: output,
    observerPython,
    endpoints,
  };
  const save = () => {
    const bytes = Buffer.from(JSON.stringify(config));
    fs.writeFileSync(configPath, bytes);
    return rasterSha256(bytes);
  };
  return { root, attempt, output, endpoints, configPath, config, save };
}

test("historical metadata stays readable after an old endpoint is removed", () => {
  const f = fixture();
  try {
    const runtime = f.endpoints.find((row) => row.kind === "runtime");
    if (runtime === undefined) throw new Error("runtime endpoint missing");
    const sha = f.save();
    fs.rmSync(runtime.path);
    expect(() => readPinnedRasterSessionConfig(f.configPath, sha)).not.toThrow();
    expect(() => RasterProductionSession.fromPinnedConfig(f.configPath, sha)).toThrow();
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("historical metadata still rejects non-string endpoint kinds", () => {
  const f = fixture();
  try {
    f.config.endpoints.push({
      name: "invalid-runtime",
      kind: ["runtime"] as unknown as "runtime",
      path: f.config.observerPython,
      version: "historical",
    });
    const sha = f.save();
    expect(() => readPinnedRasterSessionConfig(f.configPath, sha)).toThrow(
      "Browser identity cannot be supplied",
    );
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("candidate config uses current endpoints instead of historical endpoints", () => {
  const f = fixture(), fixtures = path.join(f.root, "fixtures");
  fs.mkdirSync(fixtures);
  fs.writeFileSync(path.join(fixtures, "unit.md"), "# Unit\n\n```mermaid\nclassDiagram\n```\n");
  const candidateAttempt = path.join(f.root, "candidate-attempt");
  const candidateOutput = path.join(f.root, "candidate-output");
  const candidateConfig = path.join(f.root, "candidate.json");
  fs.mkdirSync(candidateAttempt);
  fs.mkdirSync(candidateOutput);
  try {
    const runtime = f.endpoints.find((row) => row.kind === "runtime");
    if (runtime === undefined) throw new Error("runtime endpoint missing");
    const currentRuntime = path.join(f.root, "current-runtime");
    fs.writeFileSync(currentRuntime, "current runtime");
    const sha = f.save();
    fs.rmSync(runtime.path);
    const current = {
      observerPython: f.config.observerPython,
      endpoints: f.endpoints.map((row) =>
        row.kind === "runtime" ? { ...row, path: currentRuntime } : row,
      ),
    };
    const result = writeCandidateRasterSessionConfig({
      templateConfigPath: f.configPath,
      templateConfigSha256: sha,
      fixturesDir: fixtures,
      attempt: candidateAttempt,
      outputDir: candidateOutput,
      configPath: candidateConfig,
      current,
    });
    expect(result.role).toBe("candidate");
    expect(JSON.parse(fs.readFileSync(candidateConfig, "utf8")).endpoints).toEqual(current.endpoints);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("managed candidate CLI binds current runtime files and rejects stale pins", () => {
  const f = fixture();
  try {
    const repositoryRoot = path.resolve(import.meta.dir, "../..");
    const paths = {
      candidateFixtures: path.join(f.root, "fixtures"),
      rasterAttempt: path.join(f.root, "candidate-attempt"),
      rasterPairs: path.join(f.root, "candidate-output"),
      sessionConfig: path.join(f.root, "candidate.json"),
    } as ManagedLanguagePaths;
    for (const dir of [paths.candidateFixtures, paths.rasterAttempt, paths.rasterPairs]) {
      fs.mkdirSync(dir);
    }
    fs.writeFileSync(path.join(paths.candidateFixtures, "unit.md"), "```mermaid\ngraph TD\nA-->B\n```\n");
    const asset = (file: string) => ({ path: fs.realpathSync(path.join(repositoryRoot, "vendor", file)) });
    const request = {
      repositoryRoot,
      tools: {
        bun: { path: process.execPath },
        python: { path: f.config.observerPython },
        mermaidJs: asset("mermaid/12.3.0-krr.pr6823.1/mermaid.min.js"),
        mermaidZenUmlJs: asset("mermaid-zenuml/1.0.1/mermaid-zenuml.min.js"),
      },
    } as ManagedFullCompareRequest;
    const template = { path: f.configPath, sha256: f.save() };
    const runtime = f.endpoints.find((row) => row.kind === "runtime");
    if (!runtime) throw new Error("runtime missing");
    fs.unlinkSync(runtime.path);
    const run = (layered: boolean, sha256: string) => {
      const lane = {
        officialTemplate: { ...template, sha256 },
        ...(layered ? { officialLayerPlan: { path: "plan" } } : {}),
      } as ManagedFullCompareRequest["languages"]["en"];
      const argv = candidateSessionArgv(request, lane, paths);
      return spawnSync(process.execPath, argv.slice(1), { cwd: repositoryRoot, encoding: "utf8" });
    };
    expect(run(false, template.sha256).status).toBe(1);
    expect(run(true, "0".repeat(64)).stderr).toContain("config SHA differs");
    expect(fs.existsSync(paths.sessionConfig)).toBe(false);
    const success = run(true, template.sha256);
    expect(success.stderr).toBe("");
    expect(success.status).toBe(0);
    const { options } = RasterProductionSession.fromPinnedConfig(
      paths.sessionConfig, rasterSha256(fs.readFileSync(paths.sessionConfig)),
    );
    expect(options.role).toBe("candidate");
    expect(options.endpoints.filter((e) => e.kind === "runtime").map((e) => e.path)).toEqual([
      request.tools.mermaidJs.path, request.tools.mermaidZenUmlJs.path,
    ]);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});
