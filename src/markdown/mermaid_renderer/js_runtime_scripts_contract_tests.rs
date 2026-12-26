use super::{MermaidDiagramType, MermaidRuntimeScripts};
use crate::markdown::{
    diagram_js_runtime::{DiagramRuntimeScript, DiagramV8Runtime},
    runtime_assets::RuntimeAsset,
    svg_rasterize::SvgRasterizeOps,
};

#[path = "js_runtime_scripts_native_width_support.rs"]
mod native_width;
use native_width::*;
#[path = "js_runtime_scripts_state_checks_support.rs"]
mod state_checks;
use state_checks::*;
#[path = "js_runtime_scripts_dom_measurement_support.rs"]
mod dom_measurement;
use dom_measurement::*;
#[path = "js_runtime_scripts_geometry_checks_support.rs"]
mod geometry_checks;
use geometry_checks::*;
#[path = "js_runtime_scripts_root_attributes_support.rs"]
mod root_attributes;
use root_attributes::*;
#[path = "js_runtime_scripts_geometry_variants_support.rs"]
mod geometry_variants;
use geometry_variants::*;
#[path = "js_runtime_scripts_mindmap_fixtures_support.rs"]
mod mindmap_fixtures;
use mindmap_fixtures::*;
#[path = "js_runtime_scripts_diagram_fixtures_support.rs"]
mod diagram_fixtures;
use diagram_fixtures::*;
#[path = "js_runtime_scripts_invalid_geometry_support.rs"]
mod invalid_geometry;
use invalid_geometry::*;

include!("js_runtime_scripts_tests.rs");
include!("js_runtime_scripts_geometry_tests.rs");
include!("js_runtime_scripts_native_width_assertions_tests.rs");

fn assert_rendered_contains(rendered: &Result<String, String>, expected: &str) {
    assert!(
        rendered.as_ref().is_ok_and(|svg| svg.contains(expected)),
        "{rendered:?}"
    );
}

fn render_mermaid_request(
    bundle: &str,
    zenuml_bundle: &str,
    request_json: &str,
) -> Result<String, String> {
    let scripts = MermaidRuntimeScripts::build_with_zenuml(bundle, zenuml_bundle, request_json);
    DiagramV8Runtime::render(&scripts)
}

fn mermaid_test_bundle() -> &'static str {
    must_utf8(std::str::from_utf8(must_asset_bytes(
        RuntimeAsset::mermaid().bytes(),
    )))
}

fn must_asset_bytes(result: Result<&'static [u8], String>) -> &'static [u8] {
    match result {
        Ok(value) => value,
        Err(error) => fail(format!("unexpected test error: {error}")),
    }
}

fn must_utf8(result: Result<&'static str, std::str::Utf8Error>) -> &'static str {
    match result {
        Ok(value) => value,
        Err(error) => fail(format!("unexpected test error: {error}")),
    }
}

fn fail(message: String) -> ! {
    std::panic::resume_unwind(Box::new(message))
}

#[test]
fn c4_native_width_response_rejects_malformed_v8_json() -> Result<(), String> {
    for (script, expected) in [
        ("'{}'", "invalid type: map, expected a sequence"),
        ("'['", "EOF while parsing"),
    ] {
        let scripts = [DiagramRuntimeScript::borrowed(
            "malformed-c4-response.js",
            script,
        )];
        let response = DiagramV8Runtime::render(&scripts)?;
        let error = decode_c4_native_width_response::<Vec<serde_json::Value>>(&response).err();
        assert!(
            error
                .as_deref()
                .is_some_and(|error| error.starts_with(expected)),
            "{error:?}"
        );
    }
    assert!(decode_c4_native_width_response::<serde_json::Value>("[").is_err());
    Ok(())
}
