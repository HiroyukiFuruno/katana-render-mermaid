import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const SVG_ENGINE_PUBLIC_SEED =
  "ab6002d8b2a7b3a93eb7a8ea2f1693bd9863cf15" as const;
export const SVG_MARKER_INVENTORY_SHA256 =
  "61f332ebac0d71084cc00f205a56e124d1ae2e8b6c41d184cadf24bb6ac17034" as const;
export const SVG_MARKER_FONT_SHA256 =
  "c6a5f15dcbce870497c580de7fa578a75eb8846d2b5603a65eb8fb69ab949892" as const;
export const SVG_MARKER_CAPTURE_FONT_SHA256 =
  "6b04c8dd65af6b73eb4279472ed1580b29102d6496a377340e80a40cdb3b22c9" as const;
const BUNDLED_NOTO_SANS = "assets/fonts/NotoSans-Regular.ttf";
const BUNDLED_NOTO_SANS_SHA256 =
  "2ec33f84606cbaa0a1a944488e14f97faf2f6a25ecdd8354f5358f06da13c7d9";

const hash = (file: string) =>
  createHash("sha256").update(fs.readFileSync(file)).digest("hex");
let materializedRoot: string | undefined;

export function materializeSvgEngineFixtures(sourceRepo: string): string {
  if (!path.isAbsolute(sourceRepo)) throw new Error("SVG source repository must be absolute");
  const repo = fs.realpathSync(sourceRepo);
  if (!fs.statSync(repo).isDirectory()) throw new Error("SVG source repository is not a directory");
  execFileSync("git", ["-C", repo, "cat-file", "-e", `${SVG_ENGINE_PUBLIC_SEED}^{commit}`], {
    stdio: "ignore",
  });
  const output = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "krr-svg-fixtures-")));
  try {
    const archive = execFileSync(
      "git",
      [
        "-C", repo, "archive", "--format=tar", SVG_ENGINE_PUBLIC_SEED, "--",
        "tests/svg-engine-fixtures", BUNDLED_NOTO_SANS,
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    execFileSync("tar", ["-x", "-f", "-", "-C", output], { input: archive });
    const root = path.join(output, "tests/svg-engine-fixtures");
    const inventory = path.join(root, "browser-corrections/marker/capture-cases.json");
    const font = path.join(root, "upstream/resvg/tests/fonts/MPLUS1p-Regular.ttf");
    const captureFont = path.join(root, "upstream/resvg/tests/fonts/NotoSans-Regular.ttf");
    if (hash(inventory) !== SVG_MARKER_INVENTORY_SHA256) throw new Error("SVG marker inventory SHA differs");
    if (hash(font) !== SVG_MARKER_FONT_SHA256) throw new Error("SVG marker font SHA differs");
    if (hash(captureFont) !== SVG_MARKER_CAPTURE_FONT_SHA256) throw new Error("SVG capture font SHA differs");
    if (hash(path.join(output, BUNDLED_NOTO_SANS)) !== BUNDLED_NOTO_SANS_SHA256) {
      throw new Error("Bundled Noto Sans SHA differs from the fixed drawing reference");
    }
    const parsed = JSON.parse(fs.readFileSync(inventory, "utf8")) as { cases?: unknown[] };
    if (!Array.isArray(parsed.cases) || parsed.cases.length !== 48) throw new Error("SVG marker inventory must contain 48 cases");
    return root;
  } catch (error) {
    fs.rmSync(output, { recursive: true, force: true });
    throw error;
  }
}

export function requireSvgEngineFixtureRoot(): string {
  if (materializedRoot) return materializedRoot;
  const sourceRepo = process.env.KATANA_SVG_ENGINE_SOURCE_REPO;
  if (!sourceRepo) throw new Error("KATANA_SVG_ENGINE_SOURCE_REPO is required for pinned SVG fixtures");
  materializedRoot = materializeSvgEngineFixtures(sourceRepo);
  process.once("exit", () => {
    if (materializedRoot) fs.rmSync(path.dirname(path.dirname(materializedRoot)), { recursive: true, force: true });
  });
  return materializedRoot;
}

export function svgEngineBundledNotoSansPath(): string {
  return path.resolve(requireSvgEngineFixtureRoot(), "../..", BUNDLED_NOTO_SANS);
}
