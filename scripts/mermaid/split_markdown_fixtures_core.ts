import { MarkdownMermaidScanner } from "./split_markdown_fixtures_scanner";

export interface MarkdownMermaidFixture {
  fileName: string;
  title: string;
  source: string;
}

export const MarkdownMermaidFixtures = {
  from(markdown: string): MarkdownMermaidFixture[] {
    const occurrences = new Map<string, number>();
    return new MarkdownMermaidScanner(markdown).scan().map((fixture) => {
      const occurrence = (occurrences.get(fixture.fileName) ?? 0) + 1;
      occurrences.set(fixture.fileName, occurrence);
      if (occurrence === 1) {
        return fixture;
      }
      // 通常のファイル名には連続するハイフンがなく、別の見出し名と衝突しない。
      return { ...fixture, fileName: fixture.fileName.replace(/\.md$/, `--${occurrence}.md`) };
    });
  },
};
