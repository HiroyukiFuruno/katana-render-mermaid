use super::diagnostic_output::DiagnosticOutput;
use super::{
    envelope_svg, fixture_mermaid_source, raw_geometry_request, raw_geometry_vendor_config,
    render_vendor_raw_and_processed_mode, render_vendor_raw_and_processed_with_metric_labels,
};
use crate::markdown::runtime_assets::{MERMAID_JS_CHECKSUM, RuntimeAsset};
use serde_json::json;

#[path = "js_runtime_scripts_raw_geometry_auxiliary_metric_tests.rs"]
mod auxiliary_metric;
use auxiliary_metric::auxiliary_native_span_metrics;

const CLASS_PATH: &str = "tests/fixtures/mermaid/en/03-02-class-diagram-inheritance.md";
const CLASS_SOURCE: &str =
    include_str!("../../../tests/fixtures/mermaid/en/03-02-class-diagram-inheritance.md");
const GIT_PATH: &str = "tests/fixtures/mermaid/en/12-01-git-graph-simple.md";
const GIT_SOURCE: &str =
    include_str!("../../../tests/fixtures/mermaid/en/12-01-git-graph-simple.md");
const OUTPUT_ENV: &str = "KRR_CLASS_GIT_NORMALIZER_DIAGNOSTIC_OUTPUT";
const CLASS_METRIC_LABELS: [&str; 3] = ["Fish", "-int sizeInFeet", "-canEat()"];
const GIT_METRIC_LABELS: [&str; 3] = ["main", "base", "rust-js"];
#[path = "js_runtime_scripts_raw_geometry_layout_diagnostic_tests.rs"]
mod layout_diagnostic;
#[test]
fn captures_class_fixture_before_and_after_normalization() -> Result<(), String> {
    let output = DiagnosticOutput::new(OUTPUT_ENV)?;
    capture_fixture(CLASS_PATH, CLASS_SOURCE, &CLASS_METRIC_LABELS, &output)
}

#[test]
fn captures_git_fixture_before_and_after_normalization() -> Result<(), String> {
    let output = DiagnosticOutput::new(OUTPUT_ENV)?;
    capture_fixture(GIT_PATH, GIT_SOURCE, &GIT_METRIC_LABELS, &output)
}

fn capture_fixture(
    path: &str,
    markdown: &str,
    metric_labels: &[&str],
    output: &DiagnosticOutput,
) -> Result<(), String> {
    let source = fixture_mermaid_source(markdown)?;
    let request = raw_geometry_request(&source);
    let config = raw_geometry_vendor_config();
    let envelope =
        render_vendor_raw_and_processed_with_metric_labels(&request, &config, metric_labels)?;
    assert_render_binding(path, &source, &request, &config, &envelope)?;
    assert_selected_metrics(path, metric_labels, &envelope)?;
    let record = diagnostic_record(path, &source, request, config, envelope)?;
    write_diagnostic_record(output, record)
}

fn assert_render_binding(
    path: &str,
    source: &str,
    request: &serde_json::Value,
    config: &serde_json::Value,
    envelope: &serde_json::Value,
) -> Result<(), String> {
    if envelope["renderCalls"].as_u64() != Some(1)
        || envelope["renderInput"].as_str() != Some(source)
        || envelope.get("initializeInput") != Some(config)
        || envelope["svgId"].as_str() != request["svgId"].as_str()
    {
        return Err(format!("render binding changed for {path}"));
    }
    Ok(())
}

fn diagnostic_record(
    path: &str,
    source: &str,
    request: serde_json::Value,
    config: serde_json::Value,
    envelope: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let mut record = diagnostic_base_record(path, source, &request, &config, &envelope)?;
    let vendor = RuntimeAsset::mermaid()
        .bytes()
        .map_err(|error| error.to_string())?;
    record
        .as_object_mut()
        .ok_or("diagnostic record is not an object")?
        .extend(
            diagnostic_metric_fields(&envelope, vendor)
                .as_object()
                .ok_or("diagnostic metric fields are not an object")?
                .clone(),
        );
    add_auxiliary_native_span_metrics(path, &envelope, &mut record)?;
    Ok(record)
}

fn add_auxiliary_native_span_metrics(
    path: &str,
    envelope: &serde_json::Value,
    record: &mut serde_json::Value,
) -> Result<(), String> {
    if path == CLASS_PATH {
        record
            .as_object_mut()
            .ok_or("diagnostic record is not an object")?
            .insert(
                "auxiliaryNativeSpanMetrics".to_string(),
                auxiliary_native_span_metrics(envelope)?,
            );
    }
    Ok(())
}

fn diagnostic_base_record(
    path: &str,
    source: &str,
    request: &serde_json::Value,
    config: &serde_json::Value,
    envelope: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    let raw = envelope_svg(envelope, "raw")?;
    let processed = envelope_svg(envelope, "processed")?;
    Ok(json!({
        "schema": "krr-class-git-vendor-normalizer-diagnostic-v1",
        "fixturePath": path,
        "sourceSha256": super::sequence_diagnostic::sha256(source.as_bytes()),
        "vendorSha256": MERMAID_JS_CHECKSUM,
        "request": request,
        "config": config,
        "renderCalls": envelope["renderCalls"],
        "renderInput": envelope["renderInput"],
        "svgId": envelope["svgId"],
        "candidateNativeVendorBeforePostprocess": raw,
        "processedSvg": processed,
        "formalAcceptance": false,
    }))
}

fn diagnostic_metric_fields(envelope: &serde_json::Value, vendor: &[u8]) -> serde_json::Value {
    json!({
        "fontMeasureCalls": envelope["fontMeasureCalls"],
        "svgFontMetricCalls": envelope["svgFontMetricCalls"],
        "svgMetricLabels": envelope["svgMetricLabels"],
        "svgMetricObservationMode": envelope["svgMetricObservationMode"],
        "selectedMetricCalls": envelope["selectedMetricCalls"],
        "selectedMetricDuplicateCalls": envelope["selectedMetricDuplicateCalls"],
        "svgFontMetricObservations": envelope["svgFontMetricObservations"],
        "svgTextBoxObservations": envelope["svgTextBoxObservations"],
        "vendorBytesSha256": super::sequence_diagnostic::sha256(vendor),
    })
}

fn write_diagnostic_record(
    output: &DiagnosticOutput,
    record: serde_json::Value,
) -> Result<(), String> {
    output.write(&serde_json::to_vec_pretty(&record).map_err(|error| error.to_string())?)
}

#[path = "js_runtime_scripts_raw_geometry_selected_metrics.rs"]
mod selected_metrics;
use selected_metrics::assert_selected_metrics;
