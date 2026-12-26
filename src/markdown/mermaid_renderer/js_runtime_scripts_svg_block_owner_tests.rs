#[path = "js_runtime_scripts_svg_c4_source.rs"]
mod c4_source;
use c4_source::C4_SAME_FONT_OWNER_FIXTURE;

#[path = "js_runtime_scripts_svg_block_sources.rs"]
mod block_sources;
use block_sources::{BLOCK_BETA_RAW_REQUEST_FIXTURE, BLOCK_SAME_FONT_OWNER_FIXTURE};

use super::super::render_svg_fixture;
use super::MermaidRuntimeScripts;
use crate::markdown::diagram_js_runtime::DiagramV8Runtime;

#[test]
fn block_same_font_owners_shape_as_one_run_only_for_ltr_normal_bidi() -> Result<(), String> {
    let rendered = render_svg_fixture(BLOCK_SAME_FONT_OWNER_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-block-run-merge-guards="true"##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn block_beta_raw_request_uses_native_owner_merge_guard() -> Result<(), String> {
    let rendered =
        render_svg_fixture_with_source(BLOCK_BETA_RAW_REQUEST_FIXTURE, "block-beta\nA[AVA]")?;
    assert!(
        rendered.contains(r##"data-block-beta-raw-route="true""##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn c4_same_font_owners_keep_owner_boundaries_even_with_same_font() -> Result<(), String> {
    let rendered = render_svg_fixture(C4_SAME_FONT_OWNER_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-c4-run-merge-guards="true"##),
        "{rendered}"
    );
    Ok(())
}

fn render_svg_fixture_with_source(mermaid: &str, source: &str) -> Result<String, String> {
    let request = serde_json::json!({
        "source": source,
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
