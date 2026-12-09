import { expect, test } from "bun:test";
import { parseNativeRenderOptions } from "./native_render_provenance_options";

const nativeRenderOptionArgs = [
  "--fixtures-dir",
  "/fixture",
  "--fixture-glob",
  "*.md",
  "--output-dir",
  "/output",
  "--binary",
  "/binary",
  "--runtime",
  "/runtime",
  "--build-receipt",
  "/receipt",
];

test.each([
  ["0", "--render-concurrency must be 1 or 2"],
  ["3", "--render-concurrency must be 1 or 2"],
  ["abc", "--render-concurrency must be 1 or 2"],
] as const)("native render options reject concurrency %s", (value, expected) => {
  expect(() =>
    parseNativeRenderOptions(nativeRenderOptionArgs.concat("--render-concurrency", value)),
  ).toThrow(expected);
});

test("native render options reject a missing concurrency value", () => {
  expect(() =>
    parseNativeRenderOptions(nativeRenderOptionArgs.concat("--render-concurrency")),
  ).toThrow("--render-concurrency must be 1 or 2");
});

test("native render options reject duplicate concurrency parameters", () => {
  expect(() =>
    parseNativeRenderOptions(
      nativeRenderOptionArgs.concat("--render-concurrency", "1", "--render-concurrency", "2"),
    ),
  ).toThrow("--render-concurrency must be specified at most once");
});
