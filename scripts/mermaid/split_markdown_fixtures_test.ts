import { expect, test } from "bun:test";
import { MarkdownMermaidFixtures } from "./split_markdown_fixtures_core";

test("見出し3ごとにMermaid fixtureを分割する", () => {
  const fixtures = MarkdownMermaidFixtures.from(`## 8. c4

### C4Context simple

\`\`\`mermaid
C4Context
Person(user, "User")
\`\`\`

### C4Deployment

~~~mermaid
C4Deployment
Deployment_Node(node, "Node")
~~~
`);

  expect(fixtures.map((it) => it.fileName)).toEqual([
    "08-01-c4-context-simple.md",
    "08-02-c4-deployment.md",
  ]);
});

test("日本語タイトルだけでも図形種別から安定したslugを作る", () => {
  const fixtures = MarkdownMermaidFixtures.from(`## 14. カンバン

~~~mermaid
---
config:
  kanban:
    ticketBaseUrl: 'https://example.test/#TICKET#'
---
kanban
  Todo
    id1[ドキュメント作成]
~~~
`);

  expect(firstFixture(fixtures).fileName).toBe("14-kanban.md");
});

test("見出し3の小数点つき番号はslugに残さない", () => {
  const fixtures = MarkdownMermaidFixtures.from(`## 4. Sequence Diagram

### 4.1. Sequence Diagram Simple

~~~mermaid
sequenceDiagram
  A->>B: Hello
~~~
`);

  expect(firstFixture(fixtures).fileName).toBe("04-01-sequence-diagram-simple.md");
});

test("空のMermaidブロックはemptyとして残す", () => {
  const fixtures = MarkdownMermaidFixtures.from(`## 29. 空

~~~mermaid
~~~
`);

  expect(firstFixture(fixtures).fileName).toBe("29-empty.md");
  expect(firstFixture(fixtures).source).toBe("");
});

test("同じファイル名になる図をすべて残し、他の見出しのファイル名を維持する", () => {
  const fixtures = MarkdownMermaidFixtures.from(`## 1. Examples

~~~mermaid
flowchart LR
A-->B
~~~

~~~mermaid
flowchart LR
C-->D
~~~

## 1. Examples 2

~~~mermaid
flowchart LR
E-->F
~~~

## 1. Examples

~~~mermaid
flowchart LR
G-->H
~~~
`);

  expect(fixtures.map(({ fileName, source }) => [fileName, source])).toEqual([
    ["01-examples.md", "flowchart LR\nA-->B"],
    ["01-examples--2.md", "flowchart LR\nC-->D"],
    ["01-examples-2.md", "flowchart LR\nE-->F"],
    ["01-examples--3.md", "flowchart LR\nG-->H"],
  ]);
});

test("コード例の図と見出しを無視し、実際の図の見出しを保持する", () => {
  const markdown = [
    "## Diagrams",
    "````markdown",
    "## Fake heading",
    "```mermaid",
    "flowchart LR",
    "X-->Y",
    "```",
    "### Another fake heading",
    "`````",
    "~~~mermaid",
    "flowchart LR",
    "A-->B",
    "~~~",
  ].join("\n");

  expect(MarkdownMermaidFixtures.from(markdown)).toEqual([
    {
      fileName: "01-diagrams.md",
      title: "Diagrams",
      source: "flowchart LR\nA-->B",
    },
  ]);
});

test("閉じていない別言語のコードブロックは末尾まで走査対象に含めない", () => {
  const markdown = [
    "~~~~text",
    "```",
    "## Fake heading",
    "~~~mermaid",
    "flowchart LR",
    "X-->Y",
    "~~~",
  ].join("\n");

  expect(MarkdownMermaidFixtures.from(markdown)).toEqual([]);
});

function firstFixture(fixtures: ReturnType<typeof MarkdownMermaidFixtures.from>) {
  const fixture = fixtures.at(0);
  if (fixture === undefined) {
    throw new Error("expected at least one Mermaid fixture");
  }
  return fixture;
}
