use super::super::cache::MermaidSvgCache;
use super::MermaidRenderOps;
use crate::markdown::color_preset::DiagramColorPreset;
use crate::markdown::diagram_runtime::DiagramRuntimeMode;
use crate::markdown::runtime_assets::RuntimeAsset;
use crate::markdown::{DiagramBlock, DiagramKind, DiagramResult};
use katana_svg_engine::markdown::svg_rasterize::SvgRasterizeOps;

type TestResult<T> = Result<T, Box<dyn std::error::Error + Send + Sync>>;

#[path = "render_cache_contract_tests.rs"]
mod cache_contract_tests;
#[path = "render_runtime_change_tests.rs"]
mod runtime_change_tests;
#[path = "render_runtime_path_tests.rs"]
mod runtime_path_tests;

fn block(source: &str) -> DiagramBlock {
    DiagramBlock {
        kind: DiagramKind::Mermaid,
        source: source.to_string(),
    }
}

fn render_with_current_preset(source: &str, runtime: &std::path::Path) -> DiagramResult {
    MermaidRenderOps::render_mermaid_with_runtime_path(
        &block(source),
        runtime,
        DiagramColorPreset::current(),
    )
}

fn fake_mermaid_runtime(name: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!("kdr-mermaid-{name}-{}.js", std::process::id()))
}

fn fake_mermaid_bundle() -> &'static str {
    fake_mermaid_bundle_with_text("${source}")
}

fn fake_mermaid_bundle_with_text(text: &'static str) -> &'static str {
    match text {
        "${source}" => FAKE_MERMAID_BUNDLE_WITH_SOURCE,
        "first-runtime" => FAKE_MERMAID_BUNDLE_WITH_FIRST_RUNTIME,
        "second-runtime" => FAKE_MERMAID_BUNDLE_WITH_SECOND_RUNTIME,
        _ => unreachable!("unsupported fake Mermaid bundle text"),
    }
}

const FAKE_MERMAID_BUNDLE_WITH_SOURCE: &str = r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id, source) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" id="${id}" width="20" height="10" viewBox="0 0 20 10"><text>${source}</text></svg>`
  })
};
"#;

const FAKE_MERMAID_BUNDLE_WITH_FIRST_RUNTIME: &str = r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" id="${id}" width="20" height="10" viewBox="0 0 20 10"><text>first-runtime</text></svg>`
  })
};
"#;

const FAKE_MERMAID_BUNDLE_WITH_SECOND_RUNTIME: &str = r#"
globalThis.mermaid = {
  initialize() {},
  render: async (id) => ({
    svg: `<svg xmlns="http://www.w3.org/2000/svg" id="${id}" width="20" height="10" viewBox="0 0 20 10"><text>second-runtime</text></svg>`
  })
};
"#;
