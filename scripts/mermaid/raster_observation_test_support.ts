import { afterAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CaptureSnapshot, LoadedSvgObservation } from "./raster-capture-observation";
import { rasterSha256 } from "./raster-production-binding";

// 実browser/CDP/OS adapterを呼ばない。ここで使うPIDとDOMは合成単位入力である。
const configuredRoot = process.env.MERMAID_RASTER_PRODUCER_TEST_ROOT;
const allowedParents = [fs.realpathSync(os.tmpdir())];
const repositoryTmp = path.resolve("tmp");
if (fs.existsSync(repositoryTmp) && fs.statSync(repositoryTmp).isDirectory()) {
  allowedParents.push(fs.realpathSync(repositoryTmp));
}
let fixtureParent = fs.realpathSync(os.tmpdir());
if (configuredRoot !== undefined) {
  if (!path.isAbsolute(configuredRoot)) {
    throw new Error("MERMAID_RASTER_PRODUCER_TEST_ROOT must be an absolute existing TMP directory");
  }
  fixtureParent = fs.realpathSync(configuredRoot);
  const isScoped = allowedParents.some((allowed) => {
    const relative = path.relative(allowed, fixtureParent);
    return (
      relative === "" ||
      (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
    );
  });
  if (!isScoped) {
    throw new Error(
      "MERMAID_RASTER_PRODUCER_TEST_ROOT must remain under an approved TMP directory",
    );
  }
}
export const root = fs.mkdtempSync(path.join(fixtureParent, "katana-mermaid-raster-producer-test-"));
afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

export function processSample() {
  return {
    schema: "katana-macos-owned-browser-process-v1",
    platform: "darwin",
    beforeEndEqual: true,
    browser: {
      pid: 103,
      parentPid: 102,
      startIdentity: "unit-browser",
      executablePath: "/unit/browser",
      argv: ["/unit/browser", "--unit"],
    },
    producer: { pid: 101, parentPid: 100, startIdentity: "unit-producer" },
    collector: { pid: 104, parentPid: 101, startIdentity: "unit-collector" },
    parentChain: [
      { pid: 102, parentPid: 101, startIdentity: "unit-driver" },
      { pid: 101, parentPid: 100, startIdentity: "unit-producer" },
    ],
  };
}

export function sessionFixture() {
  const directory = fs.mkdtempSync(path.join(root, "unit-")),
    outputDir = path.join(directory, "output");
  fs.mkdirSync(outputDir);
  const endpoints = (["producer", "playwright", "lock", "runtime", "font", "config"] as const).map(
    (kind) => {
      const filePath = path.join(directory, kind);
      fs.writeFileSync(filePath, `unit ${kind}`);
      return { name: kind, kind, version: "unit-only", path: filePath };
    },
  );
  const runtimeEndpoint = endpoints[3];
  if (runtimeEndpoint === undefined) throw new Error("Missing synthetic runtime endpoint");
  const options = {
    role: "official" as const,
    attempt: outputDir,
    outputDir,
    nonce: "unit-fresh-nonce",
    inventory: ["unit"],
    observerPython: runtimeEndpoint.path,
    endpoints,
  };
  const config = {
    schema: "katana-mermaid-raster-producer-input-v1",
    diagnosticOnly: true,
    accepted: false,
    ...options,
  };
  const configPath = path.join(directory, "external-input.json");
  const save = () => {
    const bytes = Buffer.from(JSON.stringify(config));
    fs.writeFileSync(configPath, bytes);
    return rasterSha256(bytes);
  };
  return { options, config, configPath, save, outputDir, directory };
}

export type ProcessMutation = "pid" | "closure" | "parent" | "start" | "collector";
export function mutateProcessSample(input: ReturnType<typeof processSample>, field: ProcessMutation): void {
  switch (field) {
    case "pid":
      input.browser.pid = 105;
      return;
    case "closure":
      input.beforeEndEqual = false;
      return;
    case "parent": {
      const parent = input.parentChain[0];
      if (parent === undefined) throw new Error("Missing synthetic browser parent");
      parent.parentPid = 999;
      return;
    }
    case "start": {
      const producer = input.parentChain[1];
      if (producer === undefined) throw new Error("Missing synthetic producer parent");
      producer.startIdentity = "reused-producer";
      return;
    }
    case "collector":
      input.collector.parentPid = 999;
  }
}

export function captureSample(): CaptureSnapshot {
  return {
    domHtml: "unit capture",
    svgHtml: "unit svg",
    bounds: { x: 0, y: 0, width: 10, height: 20 },
    viewport: { width: 1520, height: 845 },
    deviceScaleFactor: 1,
    theme: "dark",
    fontsReady: true,
    imagesDecoded: true,
  };
}
export const rawSvg = Buffer.from("synthetic expected raw SVG bytes");
export function loadedSample(): LoadedSvgObservation {
  return {
    policy: "browser-domparser-html-svg-outerhtml-v1",
    inputSha256: rasterSha256(rawSvg),
    expectedSvgSerialization: captureSample().svgHtml,
    assignedSvgSerialization: captureSample().svgHtml,
  };
}
