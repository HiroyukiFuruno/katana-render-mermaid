import { expect, test } from "bun:test";
import {
  C4_TYPES,
  OTHER_TYPES,
  createNormalizer,
  requireStringResult,
  svgWithFontSize,
} from "./svg_normalizer_general_contract_support";

export function registerNormalizationContractTests(): void {
  test("C4 diagrams normalize general font units and preserve unrelated SVG geometry", () => {
    const normalize = createNormalizer();
    const input = svgWithFontSize("14");
    const expected = `<svg xmlns="http://www.w3.org/2000/svg" width="413" height="287" viewBox="-17 23 413 287" aria-roledescription="c4"><text x="137" y="241" style="font-size: 14px;">Natural independent observer</text><rect x="9" y="17" width="31" height="43"/></svg>`;

    for (const type of C4_TYPES) {
      expect(normalize("katanaNormalizeC4ReviewSvgInternal", input, type)).toBe(expected);
    }
  });

  test("existing pixel units remain idempotent without changing arbitrary geometry", () => {
    const normalize = createNormalizer();
    const input = svgWithFontSize("14px");

    for (const type of C4_TYPES) {
      expect(normalize("katanaNormalizeC4ReviewSvgInternal", input, type)).toBe(input);
    }
  });

  test("Journey fallback removes entity-escaped font declarations as whole attributes", () => {
    const normalize = createNormalizer();
    const input =
      '<svg aria-roledescription="journey"><text class="task" style="text-anchor: middle;font-family: &quot;Open Sans&quot;, sans-serif;font-size:16px" dominant-baseline="central">Label</text></svg>';

    const normalized = normalize("katanaNormalizeJourneySvg", input, "journey\nA");

    expect(normalized).toContain('style="text-anchor: middle"');
    expect(normalized).toContain('dominant-baseline="central"');
    expect(normalized).not.toContain("Open Sans");
    expect(normalized).not.toContain("font-family:");
    expect(normalized).not.toContain("font-size:");
  });

  test("C4 Container review normalization preserves all independent Mermaid geometry", () => {
    const normalize = createNormalizer();
    const body =
      '<g transform="translate(34,329)"><g class="node c4-shape"><rect fill="none" stroke="#AAAAAA" x="19" y="137" width="71" height="43"/></g></g><line x1="19" y1="113" x2="317" y2="513" marker-end="url(#arrow)"/><path stroke="#AAAAAA" d="M19,113 L317,519"/><text x="19" y="329" style="font-size: 16px;">Independent observer</text>';
    for (const id of ["katana-mermaid-svg-container", "independent-mermaid-container"]) {
      const input = `<svg id="${id}" width="100%" viewBox="-17 23 413.03125 617.0625" aria-roledescription="c4">${body}</svg>`;
      for (const type of C4_TYPES) {
        expect(normalize("katanaNormalizeReviewFeedbackSvg", input, `${type}\nA()`)).toBe(input);
      }
    }
  });

  test("non-C4 diagram types stay outside the C4 font-unit gate", () => {
    const normalize = createNormalizer();

    for (const type of OTHER_TYPES) {
      const input = svgWithFontSize("14").replace(
        'aria-roledescription="c4"',
        `aria-roledescription="${type}"`,
      );

      expect(normalize("katanaNormalizeC4ReviewSvgInternal", input, type)).toBeNull();
      expect(normalize("katanaNormalizeC4ReviewSvg", input, type)).toBe(input);
    }
  });

  test("sequence review normalization preserves vendor geometry and independent root dimensions", () => {
    const normalize = createNormalizer();
    const cases = [
      {
        rootAttributes: 'width="450" height="281" viewBox="-50 -10 450 311"',
        body: '<rect class="actor actor-bottom" height="75" y="186"/><text class="actor actor-box" y="223"/><line class="messageLine0" y1="120" y2="120"/><text class="messageText" y="135"/><line class="messageLine1" y1="166" y2="166"/><rect height="777"/>',
      },
      {
        rootAttributes: 'width="501" height="373" viewBox="-50 -10 501 403"',
        body: '<rect class="actor actor-bottom" height="75" y="278"/><text class="actor actor-box" y="315"/><line class="messageLine1" y1="120" y2="120"/><text class="messageText" y="135"/><line class="messageLine0" y1="166" y2="166"/><text class="messageText" y="181"/><line class="messageLine1" y1="212" y2="212"/><text class="messageText" y="227"/><line class="messageLine0" y1="258" y2="258"/><rect height="777"/>',
      },
      {
        rootAttributes: 'height="120" viewBox="0 0 200 100"',
        body: '<line class="messageLine0" y1="10" y2="10"/><text class="messageText" y="20"/>',
      },
      {
        rootAttributes: 'height="50%" viewBox="0 0 200 100"',
        body: '<line class="messageLine0" y1="10" y2="10"/>',
      },
      {
        rootAttributes: 'height="auto" viewBox="0 0 200 100"',
        body: '<line class="messageLine0" y1="10" y2="10"/>',
      },
      {
        rootAttributes: 'viewBox="0 0 200 100"',
        body: '<line class="messageLine0" y1="10" y2="10"/>',
      },
      {
        rootAttributes: 'height="120" viewBox="0 0 200 100"',
        body: '<rect class="actor actor-bottom" y="280"/><text class="actor actor-box" y="280"/>',
      },
    ];

    for (const { rootAttributes, body } of cases) {
      const input = `<svg id="katana-mermaid-svg-sequence-geometry" ${rootAttributes} aria-roledescription="sequence">${body}</svg>`;
      const normalized = requireStringResult(
        normalize("katanaNormalizeReviewFeedbackSvg", input, "sequenceDiagram\nA->>B: message"),
      );
      expect(normalized).toBe(input);
    }
  });

  test("sequence-shaped classes in non-sequence SVGs remain unchanged", () => {
    const normalize = createNormalizer();
    const withMessageLine =
      '<svg id="katana-mermaid-svg-non-sequence" height="300" viewBox="0 0 200 320" aria-roledescription="flowchart"><line class="messageLine0" y1="123" y2="123"/></svg>';
    const noMessages =
      '<svg id="katana-mermaid-svg-empty-sequence" height="300" viewBox="0 0 200 320" aria-roledescription="sequence"><rect class="actor actor-bottom" y="280"/><text class="messageText" y="90"/></svg>';

    expect(
      normalize("katanaNormalizeReviewFeedbackSvg", withMessageLine, "flowchart LR\nA-->B"),
    ).toBe(withMessageLine);
    expect(
      normalize("katanaNormalizeReviewFeedbackSvg", noMessages, "sequenceDiagram\nA->>B: message"),
    ).toBe(noMessages);
  });

  test("mindmap normalization preserves raw geometry and edge metadata", () => {
    const normalize = createNormalizer();
    const input =
      '<svg viewBox="5 5 528.9063720703125 403.0663146972656" aria-roledescription="mindmap">' +
      '<g class="node mindmap-node" transform="translate(251.2355, 210.8662)"></g>' +
      '<path data-edge="true" d="M266.164,212.331L324.111,218.017" data-points="raw-points"/>' +
      "</svg>";
    expect(normalize("katanaNormalizeDiagramSpecificSvg", input, "mindmap")).toBe(input);
  });
}
