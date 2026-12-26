pub(super) const SAME_FONT_SHAPED_RUN_FIXTURE: &str = r##"
globalThis.mermaid = {
  initialize() {},
  render: async () => {
    globalThis.__katanaMermaidDiagramType = 'classdiagram';
    const ns = 'http://www.w3.org/2000/svg';
    const family = 'trebuchet ms, verdana, arial, sans-serif';
    const expected = globalThis.__katanaMeasureText('AVA', family, 16, 400, false);
    const widths = ['nested', 'mixed', 'direct'].map((mode) => {
      const text = document.createElementNS(ns, 'text');
      const outer = mode === 'direct' ? text : document.createElementNS(ns, 'tspan');
      if (mode !== 'direct') text.appendChild(outer);
      const middle = document.createElementNS(ns, 'tspan');
      middle.textContent = 'V';
      if (mode === 'nested') {
        const first = document.createElementNS(ns, 'tspan');
        const last = document.createElementNS(ns, 'tspan');
        first.textContent = 'A';
        last.textContent = 'A';
        outer.appendChild(first);
        outer.appendChild(middle);
        outer.appendChild(last);
      } else {
        outer.appendChild(document.createTextNode('A'));
        outer.appendChild(middle);
        outer.appendChild(document.createTextNode('A'));
      }
      return text.getBBox().width;
    });
    return { svg: '<svg data-shaped-runs="' + widths.every((width) => Math.abs(width - expected) < 0.0001) + '"></svg>' };
  }
};
"##;

pub(super) const SAME_FONT_WORD_BOUNDARY_FIXTURE: &str = r##"
globalThis.mermaid = {
  initialize() {},
  render: async () => {
    globalThis.__katanaMermaidDiagramType = 'classdiagram';
    const ns = 'http://www.w3.org/2000/svg';
    const family = 'trebuchet ms, verdana, arial, sans-serif';
    const cases = [
      { owners: ['-int', ' sizeInFeet'], groups: ['-int', ' sizeInFeet'] },
      { owners: [' AV', 'A'], groups: [' AVA'] },
      { owners: ['AV', 'A tail '], groups: ['AVA tail '] },
      { owners: ['A', 'V', 'A tail ', ' B'], groups: ['AVA tail ', ' B'] },
    ];
    const expectedRuns = __KATANA_RUST_RAW_SVG_ADVANCES__;
    let expectedIndex = 0;
    const observed = cases.map(({ owners, groups }) => {
      const text = document.createElementNS(ns, 'text');
      const outer = document.createElementNS(ns, 'tspan');
      owners.forEach(value => {
        const owner = document.createElementNS(ns, 'tspan');
        owner.textContent = value;
        outer.appendChild(owner);
      });
      text.appendChild(outer);
      const expectedWidth = groups.reduce((sum, value) => {
        const advance = expectedRuns[expectedIndex++];
        return sum + Math.ceil(advance * 64) / 64;
      }, 0);
      const rootBox = text.getBBox();
      return {
        expectedWidth,
        actualWidth: rootBox.width,
        actualLength: text.getComputedTextLength(),
        mergedWidth: globalThis.__katanaMeasureSvgTextMetrics(owners.join(''), family, 16, 400, false).advance,
      };
    });
    const correct = observed.every(({ expectedWidth, actualWidth, actualLength }) =>
      Math.abs(actualWidth - expectedWidth) < 0.0001
        && Math.abs(actualLength - expectedWidth) < 0.0001,
    );
    return { svg: '<svg data-word-boundary="' + (correct && expectedIndex === expectedRuns.length)
      + '" data-word-boundary-details="' + JSON.stringify({ family, expectedRuns, observed })
        .replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"></svg>' };
  }
};
"##;
