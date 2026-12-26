use super::*;

const GIT_FONT_OBSERVER: &str = r#"(() => {
      const native = globalThis.__katanaMeasureSvgTextMetrics;
      if (typeof native !== 'function') throw new Error('real SVG metric bridge required');
      const mainFamilies = [];
      globalThis.__katanaMeasureSvgTextMetrics = (text, family, size, weight, italic) => {
        const result = native(text, family, size, weight, italic);
        if (text === 'main') mainFamilies.push(family);
        return result;
      };
      const run = globalThis.katanaRunMermaidRuntime;
      globalThis.katanaRunMermaidRuntime = async (request) => {
        const svg = await run(request);
        if (mainFamilies.length === 0 || mainFamilies.some((family) =>
          family !== 'Noto Sans' && family !== '"Noto Sans"')) {
          throw new Error('Git configured family did not reach real native measurement: ' + JSON.stringify(mainFamilies));
        }
        return svg;
      };
    })();"#;

#[test]
fn real_git_graph_resolves_configured_css_font_before_native_measurement() -> Result<(), String> {
    use crate::markdown::diagram_js_runtime::{DiagramRuntimeScript, DiagramV8Runtime};

    let source = format!(
        "%%{{init: {{\"themeVariables\": {{\"fontFamily\": \"Noto Sans\"}}}}}}%%\n{GIT_GRAPH_SOURCE}"
    );
    let asset = RuntimeAsset::mermaid();
    let path = asset.materialize_at(asset.materialized_path())?;
    let bundle = super::super::read_mermaid_bundle(&path)?;
    let request = super::super::MermaidRenderRequest::new(&source, DiagramColorPreset::dark());
    let request_json = request.to_json_value().to_string();
    let mut scripts =
        super::super::MermaidRuntimeScripts::build(&bundle, &request_json, request.diagram_type);
    let observer = GIT_FONT_OBSERVER;
    scripts.insert(
        1,
        DiagramRuntimeScript::borrowed("git-configured-font-boundary", observer),
    );
    let svg = DiagramV8Runtime::render(&scripts)?;
    geometry_contract::GeometryContract::git_graph(&svg)
}

#[test]
fn real_svg_text_css_font_variable_scope_reaches_native_metrics() -> Result<(), String> {
    use crate::markdown::diagram_js_runtime::{DiagramRuntimeScript, DiagramV8Runtime};

    let asset = RuntimeAsset::mermaid();
    let path = asset.materialize_at(asset.materialized_path())?;
    let bundle = super::super::read_mermaid_bundle(&path)?;
    let request =
        super::super::MermaidRenderRequest::new(GIT_GRAPH_SOURCE, DiagramColorPreset::dark());
    let request_json = request.to_json_value().to_string();
    let mut scripts =
        super::super::MermaidRuntimeScripts::build(&bundle, &request_json, request.diagram_type);
    let fixture = oracle::svg_css_variable_fixture();
    scripts.insert(
        1,
        DiagramRuntimeScript::borrowed("svg-css-font-variable-native-boundary", &fixture),
    );
    let svg = DiagramV8Runtime::render(&scripts)?;
    geometry_contract::GeometryContract::git_graph(&svg)
}
