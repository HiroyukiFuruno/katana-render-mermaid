import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MagickOps } from "katana-render-validation/reference-score/reference_image_ops";
import { fileSha256 } from "./mermaid-pair-manifest";
import { scoreNativeProductRows } from "./native-product-score";
import type { ReferencePair } from "./reference_pair_repository";

export const GEOMETRY_SLUG = "08-01-c4-context-simple";
export const WIDTH = 128;
export const HEIGHT = 100;

export interface Fixture {
  root: string;
  officialPath: string;
  projectedPath: string;
  pair: ReferencePair;
}

export interface DiagramOptions {
  inverted?: boolean;
  text?: boolean;
  connector?: boolean;
  shiftX?: number;
  splitPalette?: "red-green" | "green-red" | "red-red";
  width?: number;
}

export function drawDiagram(output: string, options: DiagramOptions = {}): void {
  const shiftX = options.shiftX ?? 0,
    background = options.inverted ? "#e1e1e1" : "#1e1e1e",
    panel = options.inverted ? "#1e1e1e" : "#e1e1e1",
    glyph = background,
    args = [
      "-size",
      `${options.width ?? WIDTH}x${HEIGHT}`,
      `xc:${background}`,
      "-fill",
      panel,
      "-draw",
      `rectangle ${16 + shiftX},20 ${112 + shiftX},68`,
    ];
  if (options.splitPalette !== undefined) {
    const left = options.splitPalette === "green-red" ? "#004b00" : "#ff0000",
      right = options.splitPalette === "red-green" ? "#004b00" : "#ff0000";
    args.push(
      "-fill",
      left,
      "-draw",
      `rectangle ${80 + shiftX},24 ${94 + shiftX},64`,
      "-fill",
      right,
      "-draw",
      `rectangle ${94 + shiftX},24 ${108 + shiftX},64`,
    );
  }
  if (options.text !== false) {
    args.push(
      "-stroke",
      glyph,
      "-strokewidth",
      "3",
      "-draw",
      [
        `line ${31 + shiftX},32 ${31 + shiftX},58`,
        `line ${31 + shiftX},45 ${45 + shiftX},32`,
        `line ${31 + shiftX},45 ${45 + shiftX},58`,
        `line ${55 + shiftX},32 ${69 + shiftX},32`,
        `line ${55 + shiftX},32 ${55 + shiftX},58`,
        `line ${69 + shiftX},32 ${69 + shiftX},44`,
        `line ${55 + shiftX},45 ${69 + shiftX},45`,
        `line ${55 + shiftX},45 ${69 + shiftX},58`,
      ].join(" "),
    );
  }
  if (options.connector !== false) {
    args.push(
      "-stroke",
      options.inverted ? "#101010" : "#f0f0f0",
      "-strokewidth",
      "3",
      "-draw",
      `line ${20 + shiftX},84 ${108 + shiftX},84`,
    );
  }
  args.push(output);
  execFileSync("magick", args);
}

export function createFixture(slug = GEOMETRY_SLUG): Fixture {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "krr-native-product-edge-score-")),
    officialPath = path.join(root, "official.png"),
    projectedPath = path.join(root, "projected-reference.png");
  drawDiagram(officialPath);
  drawDiagram(projectedPath);
  return {
    root,
    officialPath,
    projectedPath,
    pair: {
      slug,
      officialPath,
      katanaPath: officialPath,
      officialSvgPath: path.join(root, "official.svg"),
      katanaSvgPath: path.join(root, "candidate.svg"),
    },
  };
}

export function withFixture<T>(action: (fixture: Fixture) => T, slug = GEOMETRY_SLUG): T {
  const fixture = createFixture(slug);
  try {
    return action(fixture);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
}

export function scoreFixture(fixture: Fixture, actualPng: string, runName: string) {
  const directory = path.join(fixture.root, runName),
    frame = { slug: fixture.pair.slug, png: { path: actualPng, sha256: fileSha256(actualPng) } },
    projected = {
      policy: "raw-svg-geometry-candidate-computed-paint-v1" as const,
      score: 100,
      structuralIntegrityAccepted: true,
      reasons: [],
      maxTransformDelta: 0,
      fullCanvasRmseScore: 100,
      fullCanvasMaeScore: 100,
      contentRmseScore: 100,
      contentMaeScore: 100,
      width: WIDTH,
      height: HEIGHT,
      evidenceSha256: "a".repeat(64),
    };
  const projectedReference = {
    projectedPng: { path: fixture.projectedPath, sha256: fileSha256(fixture.projectedPath) },
    officialPngSha256: fileSha256(fixture.officialPath),
    actualPngSha256: fileSha256(actualPng),
    evidenceSha256: projected.evidenceSha256,
  };
  return scoreNativeProductRows(
    [fixture.pair],
    [frame],
    new Map([[fixture.pair.slug, projected]]),
    new Map([[fixture.pair.slug, projectedReference]]),
    new MagickOps(directory, null, "dark"),
    directory,
  ).scores[0];
}
