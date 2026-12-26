import type { Element as XmlElement } from "@xmldom/xmldom";
import { type Point, type Matrix } from "./class-reference-types";

export const NUMBER = "[-+]?(?:\\d*\\.\\d+|\\d+\\.?\\d*)(?:[eE][-+]?\\d+)?";
const identity: Matrix = [1, 1, 0, 0];
export const fail = (message: string): never => {
  throw new Error(message);
};
export const classes = (element: XmlElement) => (element.getAttribute("class") ?? "").split(/\s+/);
export const descendants = (element: XmlElement): XmlElement[] =>
  Array.from(element.getElementsByTagName("*"));
export const named = (element: XmlElement, name: string) =>
  descendants(element).filter((child) => child.localName === name);
export const parent = (element: XmlElement): XmlElement | null =>
  element.parentNode?.nodeType === 1 ? (element.parentNode as XmlElement) : null;
export const normalized = (value: string) => value.replace(/\s+/gu, " ").trim();
export const numeric = (value: string) => {
  if (!new RegExp(`^${NUMBER}$`).test(value.trim())) return fail(`unsupported:number:${value}`);
  const result = Number(value);
  if (!Number.isFinite(result)) return fail(`unsupported:nonfinite:${value}`);
  return result;
};
export const numbers = (value: string) => {
  const tokens = value.trim().split(/[\s,]+/);
  if (!value.trim() || /,\s*,/.test(value)) return fail(`unsupported:numbers:${value}`);
  return tokens.map(numeric);
};
export const point = (matrix: Matrix, [x, y]: Point): Point => [
  matrix[0] * x + matrix[2],
  matrix[1] * y + matrix[3],
];
const compose = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0],
  a[1] * b[1],
  a[0] * b[2] + a[2],
  a[1] * b[3] + a[3],
];

export function transform(value: string): Matrix {
  let matrix: Matrix = identity;
  let rest = value.trim();
  while (rest) {
    const match = rest.match(/^(translate|scale|matrix)\s*\(([^()]*)\)\s*/);
    if (!match) return fail(`unsupported:transform:${value}`);
    const next = transformArguments(match[1] ?? "", numbers(match[2] ?? ""));
    if (next[0] <= 0 || next[1] <= 0) return fail(`unsupported:transform-orientation:${value}`);
    matrix = compose(matrix, next);
    rest = rest.slice(match[0].length);
  }
  return matrix;
}

function transformArguments(command: string, args: number[]): Matrix {
  if (command === "matrix") {
    if (args.length !== 6 || args[1] !== 0 || args[2] !== 0)
      return fail("unsupported:transform-arguments:matrix");
    return [args[0] ?? 0, args[3] ?? 0, args[4] ?? 0, args[5] ?? 0];
  }
  if (args.length !== 1 && args.length !== 2)
    return fail(`unsupported:transform-arguments:${command}`);
  if (command === "translate") return [1, 1, args[0] ?? 0, args[1] ?? 0];
  return [args[0] ?? 0, args[1] ?? args[0] ?? 0, 0, 0];
}

export function world(element: XmlElement): Matrix {
  const chain: XmlElement[] = [];
  for (let current: XmlElement | null = element; current; current = parent(current))
    chain.unshift(current);
  return chain.reduce(
    (matrix, item) => compose(matrix, transform(item.getAttribute("transform") ?? "")),
    identity,
  );
}
