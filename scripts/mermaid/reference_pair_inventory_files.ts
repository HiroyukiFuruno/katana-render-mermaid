import fs from "node:fs";

export function assertExactPairInventory(directory: string, expected: string[], role: string) {
  const actual = fs
    .readdirSync(directory)
    .filter((fileName) => fileName.endsWith(".pair.json"))
    .map((fileName) => fileName.slice(0, -".pair.json".length))
    .sort();
  const sortedExpected = [...expected].sort();
  if (JSON.stringify(actual) !== JSON.stringify(sortedExpected)) {
    throw new Error(
      `Strict ${role} pair inventory mismatch; expected=${sortedExpected.join(",")}; actual=${actual.join(",")}`,
    );
  }
}
