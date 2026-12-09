export function assertExactlyOneReportedInputSha(output: string, expected: string): string {
  const matches = [...output.matchAll(/source_sha256=([0-9a-f]{64})\b/gi)];
  const actual = matches[0]?.[1]?.toLowerCase();
  if (matches.length !== 1 || actual === undefined) {
    throw new Error("KRR probe did not report exactly one source SHA");
  }
  if (actual !== expected) throw new Error(`HTML input SHA changed: expected ${expected}, got ${actual}`);
  return actual;
}
