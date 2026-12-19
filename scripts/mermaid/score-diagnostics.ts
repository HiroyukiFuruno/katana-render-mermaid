import type { LanguageScoreAcceptance } from "./managed-full-compare-results";

type Language = "en" | "ja";
type Score = Pick<LanguageScoreAcceptance, "accepted" | "minimumScore" | "failures"> & {
  scores: Pick<LanguageScoreAcceptance["scores"][number], "slug" | "score" | "passed">[];
};

// 非公開の例外文や入力名を出さず、追跡可能なソース位置と固定順の番号だけを渡す。
export function traceFailure(scope: Language | "run" | "cli", error: unknown): void {
  if (process.env.GITHUB_ACTIONS !== "true" || !(error instanceof Error)) return;
  const frames = (error.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line));
  for (const frame of frames.slice(0, 12)) {
    const match = frame.match(/\/scripts\/mermaid\/([a-z0-9_-]+\.ts):(\d+):\d+\)?$/);
    if (match) console.error(`score-location ${scope} ${match[1]} ${match[2]}`);
  }
}

export function scoreSummary(
  language: Language,
  stage: "reference" | "product",
  slugs: string[],
  result: Score,
): string[] {
  const index = [...slugs].sort();
  const label = `score-check ${language} ${stage}`;
  const rows = [
    `${label} minimum ${result.minimumScore.toFixed(6)} accepted ${Number(result.accepted)}`,
  ];
  for (const row of result.scores) {
    if (!row.passed || row.score < 99) {
      rows.push(`${label} fixture ${index.indexOf(row.slug)} score ${row.score.toFixed(6)}`);
    }
  }
  for (const row of result.failures) {
    const { official: a, actual: b } = row;
    rows.push(
      `${label} fixture ${index.indexOf(row.slug)} dimensions ${a.width}x${a.height} ${b.width}x${b.height}`,
    );
  }
  return rows;
}

export function traceScore(...args: Parameters<typeof scoreSummary>): void {
  if (process.env.GITHUB_ACTIONS === "true") {
    for (const line of scoreSummary(...args)) console.error(line);
  }
}
