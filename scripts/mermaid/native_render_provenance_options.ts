import path from "node:path";

export interface NativeRenderProvenanceOptions {
  fixturesDir: string;
  fixtureGlob: string;
  outputDir: string;
  binary: string;
  runtime: string;
  buildReceipt: string;
  renderConcurrency: 1 | 2;
}

export function parseNativeRenderOptions(argv: string[]): NativeRenderProvenanceOptions {
  const fixturesDir = value(argv, "--fixtures-dir");
  const fixtureGlob = value(argv, "--fixture-glob");
  const outputDir = value(argv, "--output-dir");
  const binary = value(argv, "--binary");
  const runtime = value(argv, "--runtime");
  const buildReceipt = value(argv, "--build-receipt");
  const concurrencyFlags = argv.filter((argument) => argument === "--render-concurrency");
  if (concurrencyFlags.length > 1) {
    throw new Error("--render-concurrency must be specified at most once");
  }
  const concurrencyIndex = argv.indexOf("--render-concurrency");
  const renderConcurrency = concurrencyIndex < 0 ? "2" : argv.at(concurrencyIndex + 1);
  if (
    fixturesDir === undefined ||
    fixtureGlob === undefined ||
    outputDir === undefined ||
    binary === undefined ||
    runtime === undefined ||
    buildReceipt === undefined ||
    buildReceipt.length === 0
  ) {
    throw new Error(
      "Usage: native-render-provenance.ts --fixtures-dir DIR --fixture-glob GLOB --output-dir DIR --binary FILE --runtime FILE --build-receipt FILE [--render-concurrency 1|2]",
    );
  }
  if (renderConcurrency !== "1" && renderConcurrency !== "2") {
    throw new Error("--render-concurrency must be 1 or 2");
  }
  return {
    fixturesDir: path.resolve(fixturesDir),
    fixtureGlob,
    outputDir: path.resolve(outputDir),
    binary: path.resolve(binary),
    runtime: path.resolve(runtime),
    buildReceipt: path.resolve(buildReceipt),
    renderConcurrency: renderConcurrency === "1" ? 1 : 2,
  };
}

function value(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index < 0 ? undefined : argv.at(index + 1);
}
