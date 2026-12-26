use super::{DiagramRuntimeScript, MermaidRuntimeScripts};
use crate::markdown::{diagram_js_runtime::DiagramV8Runtime, runtime_assets::RuntimeAsset};
#[path = "js_runtime_scripts_raw_geometry_c4_observer_test_support.rs"]
mod c4_geometry_observer;
#[path = "js_runtime_scripts_raw_geometry_class_git_diagnostic_tests.rs"]
mod class_git_diagnostic;

#[path = "js_runtime_scripts_raw_geometry_diagnostic_output.rs"]
mod diagnostic_output;
#[path = "js_runtime_scripts_raw_geometry_er_attribute_tests.rs"]
mod er_attribute_tests;
#[path = "js_runtime_scripts_raw_geometry_tree_tests.rs"]
mod geometry_tree;
#[path = "js_runtime_scripts_raw_geometry_sequence_diagnostic_tests.rs"]
mod sequence_diagnostic;
use geometry_tree::{first_geometry_difference, normalize_permitted_changes, raw_geometry_tree};

#[path = "js_runtime_scripts_raw_geometry_structure_tests.rs"]
mod geometry_structure;
#[path = "js_runtime_scripts_raw_geometry_layout_tests.rs"]
mod layout_tests;
#[path = "js_runtime_scripts_raw_geometry_vendor_layout_tests.rs"]
mod vendor_layout_tests;

const RAW_TEST_SVG_ID: &str = "vendor-raw-geometry-contract";
fn raw_geometry_request(source: &str) -> serde_json::Value {
    serde_json::json!({
        "source": source, "svgId": RAW_TEST_SVG_ID,
        "theme": "dark", "background": "#000", "fill": "#111",
        "text": "#fff", "stroke": "#fff", "arrow": "#fff",
    })
}

fn raw_geometry_vendor_config() -> serde_json::Value {
    serde_json::json!({
        "startOnLoad": false, "securityLevel": "loose", "htmlLabels": false, "theme": "dark",
        "flowchart": {"htmlLabels": false, "useMaxWidth": false},
        "sequence": {"useMaxWidth": false},
        "themeVariables": {
            "background":"#000", "mainBkg":"#111", "primaryColor":"#111",
            "primaryTextColor":"#fff", "primaryBorderColor":"#fff", "secondaryColor":"#111",
            "secondaryTextColor":"#fff", "secondaryBorderColor":"#fff", "tertiaryColor":"#111",
            "tertiaryTextColor":"#fff", "tertiaryBorderColor":"#fff", "nodeTextColor":"#fff",
            "lineColor":"#fff", "textColor":"#fff", "edgeLabelBackground":"#111",
            "actorBkg":"#111", "actorTextColor":"#fff", "actorBorder":"#fff",
            "signalColor":"#fff", "signalTextColor":"#fff", "labelTextColor":"#fff",
            "noteBkgColor":"#111", "noteTextColor":"#fff", "noteBorderColor":"#fff",
            "clusterBkg":"#000", "clusterBorder":"#fff", "titleColor":"#fff",
        },
    })
}

fn render_vendor_raw_and_processed(
    request: &serde_json::Value,
    config: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    render_vendor_raw_and_processed_mode(request, config, false, &[], &[])
}

pub(super) fn render_vendor_raw_and_processed_through_runtime(
    request: &serde_json::Value,
    config: &serde_json::Value,
    actor_labels: &[&str],
) -> Result<serde_json::Value, String> {
    render_vendor_raw_and_processed_mode(request, config, true, actor_labels, &[])
}

pub(super) fn render_vendor_raw_and_processed_with_metric_labels(
    request: &serde_json::Value,
    config: &serde_json::Value,
    metric_labels: &[&str],
) -> Result<serde_json::Value, String> {
    render_vendor_raw_and_processed_mode(request, config, true, &[], metric_labels)
}

fn render_vendor_raw_and_processed_mode(
    request: &serde_json::Value,
    config: &serde_json::Value,
    production_entrypoint: bool,
    actor_labels: &[&str],
    metric_labels: &[&str],
) -> Result<serde_json::Value, String> {
    let bytes = RuntimeAsset::mermaid()
        .bytes()
        .map_err(|error| error.to_string())?;
    let vendor = std::str::from_utf8(bytes).map_err(|error| error.to_string())?;
    let mut scripts = MermaidRuntimeScripts::build_with_zenuml(vendor, "", &request.to_string());
    let last = scripts
        .last_mut()
        .ok_or_else(|| "runtime scripts missing".to_string())?;
    *last = DiagramRuntimeScript::owned(
        "raw-vendor-geometry-test.js",
        raw_geometry_driver(
            request,
            config,
            production_entrypoint,
            actor_labels,
            metric_labels,
        ),
    );
    let envelope = DiagramV8Runtime::render(&scripts)?;
    serde_json::from_str(&envelope).map_err(|error| error.to_string())
}

pub(super) fn fixture_mermaid_source(markdown: &str) -> Result<String, String> {
    let lines = markdown.lines().collect::<Vec<_>>();
    let start = lines
        .iter()
        .position(|line| line.trim_start().starts_with("~~~mermaid"))
        .ok_or("Mermaid fixture fence is missing or unclosed")?;
    let end = lines
        .iter()
        .enumerate()
        .skip(start + 1)
        .find(|(_, line)| line.trim() == "~~~")
        .map(|(index, _)| index)
        .ok_or("Mermaid fixture fence is missing or unclosed")?;
    Ok(lines[start + 1..end].join("\n"))
}

fn envelope_svg<'a>(value: &'a serde_json::Value, name: &str) -> Result<&'a str, String> {
    value
        .get(name)
        .and_then(serde_json::Value::as_str)
        .filter(|svg| !svg.is_empty())
        .ok_or_else(|| format!("{name} SVG missing"))
}
#[path = "js_runtime_scripts_raw_geometry_driver.rs"]
mod driver;
use driver::raw_geometry_driver;
