use super::*;
pub(super) fn render_svg_fixture(mermaid: &str) -> Result<String, String> {
    let request = serde_json::json!({
        "source": "classDiagram",
        "svgId": "id",
        "theme": "dark",
        "background": "#000",
        "fill": "#111",
        "text": "#fff",
        "stroke": "#fff",
        "arrow": "#fff",
    })
    .to_string();
    let scripts = MermaidRuntimeScripts::build_with_zenuml(mermaid, "", &request);
    DiagramV8Runtime::render(&scripts)
}

pub(super) fn font_measure_fixture_mermaid() -> &'static str {
    r##"
globalThis.mermaid = {
  initialize() {},
  render: async () => {
    const width = globalThis.__katanaMeasureText(
      'RenderedSection',
      'trebuchet ms, verdana, arial, sans-serif',
      16,
      700,
      false,
    );
    const invalid = globalThis.__katanaMeasureText(
      'RenderedSection',
      'trebuchet ms, verdana, arial, sans-serif',
      NaN,
      700,
      false,
    );
    return { svg: '<svg data-font-measure-type="' + typeof width + '" data-font-measure-finite="' + Number.isFinite(width) + '" data-font-measure-invalid="' + typeof invalid + '"></svg>' };
  }
};
"##
}

pub(super) fn translate_fixture_mermaid() -> &'static str {
    r##"
globalThis.mermaid = {
  initialize() {},
  render: async () => {
    const parent = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    for (const transform of ['translate(-53.5395)', 'translate(1e1,2e1)', 'translate(3 4)']) {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      group.setAttribute('transform', transform);
      text.textContent = 'A';
      group.appendChild(text);
      parent.appendChild(group);
    }
    const box = parent.getBBox();
    const invalidParent = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const invalid = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const invalidText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    invalid.setAttribute('transform', 'translate(1e--2,3)');
    invalidText.textContent = 'A';
    invalid.appendChild(invalidText);
    invalidParent.appendChild(invalid);
    const invalidBox = invalidParent.getBBox();
    return { svg: '<svg data-translate-box="' + box.x + '" data-invalid-box="' + invalidBox.x + '"></svg>' };
  }
};
"##
}
