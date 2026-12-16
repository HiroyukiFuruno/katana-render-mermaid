import assert from "node:assert/strict";
import type { MarkdownMermaidFixture } from "./split_markdown_fixtures_core";
import {
  type HeadingState,
  MarkdownMermaidFixtureFactory,
} from "./split_markdown_fixtures_factory";

type ScannerLineHandler = (
  scanner: MarkdownMermaidScanner,
  lines: string[],
  index: number,
  line: string,
) => void;

type HeadingApplier = (heading: HeadingState, title: string) => HeadingState;

export class MarkdownMermaidScanner {
  private fixtures: MarkdownMermaidFixture[] = [];
  private skipUntilIndex = -1;
  private heading: HeadingState = {
    level2Index: 0,
    level3Index: 0,
    level2Title: "",
    level3Title: "",
  };

  constructor(private markdown: string) {}

  scan(): MarkdownMermaidFixture[] {
    this.markdown.split(/\r?\n/).forEach((line, index, lines) => {
      this.scanLine(lines, index, line);
    });
    return this.fixtures;
  }

  private scanLine(lines: string[], index: number, line: string) {
    MarkdownMermaidScanner.lineHandler(index <= this.skipUntilIndex)(this, lines, index, line);
  }

  private static lineHandlers(): ScannerLineHandler[] {
    return [MarkdownMermaidScanner.scanActiveLine, MarkdownMermaidScanner.skipLine];
  }

  private static lineHandler(isSkipped: boolean): ScannerLineHandler {
    const handler = MarkdownMermaidScanner.lineHandlers().at(Number(isSkipped));
    if (handler === undefined) {
      throw new Error("Mermaid scanner line handler is missing");
    }
    return handler;
  }

  private static scanActiveLine(
    scanner: MarkdownMermaidScanner,
    lines: string[],
    index: number,
    line: string,
  ) {
    scanner.updateHeading(line);
    scanner.scanFenceLine(lines, index, line);
  }

  private static skipLine(
    _scanner: MarkdownMermaidScanner,
    _lines: string[],
    _index: number,
    _line: string,
  ) {}

  private scanFenceLine(lines: string[], index: number, line: string) {
    const fence = FenceLine.opening(line);
    if (fence === undefined) {
      return;
    }
    this.skipUntilIndex = FenceLine.endIndex(lines, index + 1, fence.marker);
    if (!fence.isMermaid) {
      return;
    }
    assert(this.skipUntilIndex < lines.length, `Mermaid fence is not closed at line ${index + 1}`);
    const source = lines
      .slice(index + 1, this.skipUntilIndex)
      .join("\n")
      .trim();
    this.fixtures.push(MarkdownMermaidFixtureFactory.from(this.heading, source));
  }

  private updateHeading(line: string) {
    this.heading = HeadingLine.from(line).apply(this.heading);
  }
}

class HeadingLine {
  private constructor(
    private level: number,
    private title: string,
  ) {}

  static from(line: string): HeadingLine {
    const heading = [HeadingLine.level2(line), HeadingLine.level3(line)]
      .filter((heading) => heading.isMatched())
      .concat([HeadingLine.keep()])
      .at(0);
    if (heading === undefined) {
      throw new Error("Mermaid heading line is missing");
    }
    return heading;
  }

  private static level2(line: string): HeadingLine {
    return new HeadingLine(2, line.match(/^##\s+(.+)$/)?.[1]?.trim() ?? "");
  }

  private static level3(line: string): HeadingLine {
    return new HeadingLine(3, line.match(/^###\s+(.+)$/)?.[1]?.trim() ?? "");
  }

  private static keep(): HeadingLine {
    return new HeadingLine(0, "");
  }

  private isMatched(): boolean {
    return this.title.length > 0;
  }

  apply(heading: HeadingState): HeadingState {
    return HeadingLine.applier(this.level)(heading, this.title);
  }

  private static appliers(): HeadingApplier[] {
    return [
      HeadingLine.keepHeading,
      HeadingLine.keepHeading,
      HeadingLine.applyLevel2,
      HeadingLine.applyLevel3,
    ];
  }

  private static applier(level: number): HeadingApplier {
    const applier = HeadingLine.appliers().at(level);
    if (applier === undefined) {
      throw new Error(`Mermaid heading applier is missing: ${level}`);
    }
    return applier;
  }

  private static keepHeading(heading: HeadingState, _title: string): HeadingState {
    return heading;
  }

  private static applyLevel2(heading: HeadingState, title: string): HeadingState {
    return {
      level2Index: heading.level2Index + 1,
      level3Index: 0,
      level2Title: title,
      level3Title: "",
    };
  }

  private static applyLevel3(heading: HeadingState, title: string): HeadingState {
    return {
      ...heading,
      level3Index: heading.level3Index + 1,
      level3Title: title,
    };
  }
}

const FenceLine = {
  opening(line: string): { marker: string; isMermaid: boolean } | undefined {
    const [, marker, info] = line.trim().match(/^(`{3,}|~{3,})(.*)$/) ?? [];
    if (marker === undefined || info === undefined || (marker.startsWith("`") && info.includes("`"))) {
      return undefined;
    }
    return { marker, isMermaid: /^mermaid\b/.test(info.trimStart()) };
  },

  endIndex(lines: string[], start: number, marker: string): number {
    for (let index = start; index < lines.length; index += 1) {
      const line = lines[index];
      if (line !== undefined && FenceLine.closes(line, marker)) {
        return index;
      }
    }
    return lines.length;
  },

  closes(line: string, marker: string): boolean {
    const closing = line.trim();
    return closing.length >= marker.length && closing.startsWith(marker) && /^(?:`+|~+)$/.test(closing);
  },
};
