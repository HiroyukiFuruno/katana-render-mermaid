import { expect, test } from "bun:test";
import { routeOfficialLayers } from "./layered-official-routing";

test("selects a fresh override and preserves the remaining base images", () => {
  const result = routeOfficialLayers(
    ["one", "two", "added"],
    { reuse: ["one"], generate: ["two", "added"] },
    ["one", "two", "removed"],
    ["two", "added"],
  );
  expect([...result]).toEqual([
    ["one", "base"],
    ["two", "fresh"],
    ["added", "fresh"],
  ]);
});

test("reuses every image without requiring a fresh layer", () => {
  const result = routeOfficialLayers(["one"], { reuse: ["one"], generate: [] }, ["one"], []);
  expect([...result]).toEqual([["one", "base"]]);
});

test("rejects missing, extra, duplicate and ambiguous layer selections", () => {
  expect(() => routeOfficialLayers([], { reuse: [], generate: [] }, [], [])).toThrow();
  expect(() =>
    routeOfficialLayers(["one"], { reuse: ["one"], generate: [] }, [], []),
  ).toThrow();
  expect(() =>
    routeOfficialLayers(["one"], { reuse: [], generate: ["one"] }, [], ["one", "extra"]),
  ).toThrow();
  expect(() => routeOfficialLayers(["one"], { reuse: [], generate: ["one"] }, [], [])).toThrow();
  expect(() =>
    routeOfficialLayers(["one", "one"], { reuse: ["one"], generate: [] }, ["one"], []),
  ).toThrow();
  expect(() =>
    routeOfficialLayers(["one"], { reuse: ["one"], generate: ["one"] }, ["one"], ["one"]),
  ).toThrow();
});
