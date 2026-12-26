import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FontEnvironment } from "katana-render-validation/native-build/font-environment";
import { makeOnePixelPng } from "./mermaid_pair_test_support";
import { fileSha256 } from "./mermaid-pair-manifest";
import { readNativeFrameCaptureConfig } from "./native-frame-capture-context";
import {
  NATIVE_FRAME_TARGETS,
  nativeFrameCaptureWrapper,
} from "./native-frame-evidence";
import { PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA } from "./reference_svg_geometry";

export function nativeFrameConfigDefaults() {
  const filePath = path.join(import.meta.dir, "native-frame-capture-defaults.json");
  return readNativeFrameCaptureConfig({ path: filePath, sha256: fileSha256(filePath) });
}

export function validFontContext(): FontEnvironment {
  return {
    schema: "krr-font-environment-v1",
    cacheable: true,
    platform: "fixture",
    inventorySha256: "a".repeat(64),
    recordCount: 1,
    missReasons: [],
    pythonVersion: "fixture",
    pythonExecutableSha256: "b".repeat(64),
  };
}

export function fixture(language: "en" | "ja" = "en", requestedSlugs?: string[]) {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "krr-native-frame-evidence-")),
  );
  const write = (name: string, body: string) => {
    const file = path.join(root, name);
    fs.writeFileSync(file, body, { flag: "wx", mode: 0o600 });
    return { path: file, sha256: fileSha256(file) };
  };
  const probeBinary = write("probe", "probe");
  const runtime = write("runtime", "runtime");
  const sourceManifest = write("source-manifest.json", "manifest");
  const config = write("config.json", JSON.stringify(nativeFrameConfigDefaults()));
  const fontContext = write("font-context.json", JSON.stringify(validFontContext()));
  const validPng = makeOnePixelPng();
  const targets =
    requestedSlugs ??
    (language === "ja" ? PAINT_PROJECTED_REFERENCE_TARGET_SLUGS_JA : NATIVE_FRAME_TARGETS);
  const rows = targets.map((slug) => ({
    slug,
    inputSvg: write(`${slug}.svg`, `<svg id="${slug}"/>`),
    sourcePng: write(`${slug}-source.png`, "placeholder"),
    wrapperHtml: write(`${slug}.html`, "placeholder"),
    png: write(`${slug}.png`, `png:${slug}`),
    stdout: write(`${slug}.stdout`, "png=fixture width=1 height=1 scale=1 scroll_y=0\n"),
    stderr: write(`${slug}.stderr`, ""),
    exitEvidence: write(`${slug}.exit.json`, '{"exitCode":0,"signal":null,"error":null}\n'),
    outputDirectory: root,
    frame: { width: 1, height: 1, scale: 1, scrollY: 0 },
    argv: [
      probeBinary.path,
      "--input",
      path.join(root, `${slug}.html`),
      "--output",
      root,
      "--width",
      "1",
      "--height",
      "1",
      "--scale",
      "1",
      "--scroll-y",
      "0",
    ],
    exitCode: 0 as const,
  }));
  for (const row of rows) {
    const outputDirectory = path.join(root, row.slug);
    fs.mkdirSync(outputDirectory, { mode: 0o700 });
    const framesDirectory = path.join(outputDirectory, "frames");
    fs.mkdirSync(framesDirectory, { mode: 0o700 });
    row.outputDirectory = framesDirectory;
    row.argv[4] = framesDirectory;
    const svg = fs.readFileSync(row.inputSvg.path, "utf8"),
      wrapper = nativeFrameCaptureWrapper(svg, { width: 1, height: 1 });
    fs.writeFileSync(row.wrapperHtml.path, wrapper, { flag: "w" });
    row.wrapperHtml.sha256 = fileSha256(row.wrapperHtml.path);
    fs.writeFileSync(
      row.stdout.path,
      `source_sha256=${row.wrapperHtml.sha256}\npng=fixture width=1 height=1 scale=1 scroll_y=0\n`,
      { flag: "w" },
    );
    row.stdout.sha256 = fileSha256(row.stdout.path);
    const pngPath = path.join(framesDirectory, "1x1-scale-1-scroll-0.png");
    const png = validPng;
    fs.writeFileSync(pngPath, png);
    row.png = { path: pngPath, sha256: fileSha256(pngPath) };
    const sourcePngPath = path.join(root, `${row.slug}-source.png`);
    fs.writeFileSync(sourcePngPath, png);
    row.sourcePng = { path: sourcePngPath, sha256: fileSha256(sourcePngPath) };
  }
  return {
    root,
    value: {
      schema: "krr-mermaid-native-frame-evidence-v1" as const,
      language,
      probeBinary,
      runtime,
      sourceManifest,
      config,
      fontContext,
      rows,
    },
  };
}

export function rewritePin(pin: { path: string; sha256: string }, value: unknown): void {
  fs.writeFileSync(pin.path, JSON.stringify(value), { flag: "w" });
  pin.sha256 = fileSha256(pin.path);
}
