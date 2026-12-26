use serde_json::Value;

const MAX_SVG_FONT_METRIC_CALLS_PER_FIXTURE: usize = 32;
const SVG_METRIC_VALUE_COUNT: usize = 8;

type SvgFontMetricArguments = (String, String, f64, u16, bool);

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct SvgFontMetricObservation {
    ordinal: usize,
    args: SvgFontMetricArguments,
    metrics: SvgFontMetricResult,
}

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct SvgFontMetricResult {
    advance: f64,
    ascent: f64,
    descent: f64,
    #[serde(default, deserialize_with = "deserialize_finite_optional")]
    layout_ascent: Option<f64>,
    #[serde(default, deserialize_with = "deserialize_finite_optional")]
    ink_left: Option<f64>,
    #[serde(default, deserialize_with = "deserialize_finite_optional")]
    ink_top: Option<f64>,
    #[serde(default, deserialize_with = "deserialize_finite_optional")]
    ink_right: Option<f64>,
    #[serde(default, deserialize_with = "deserialize_finite_optional")]
    ink_bottom: Option<f64>,
}

pub(super) fn verify_svg_font_metric_observations(
    path: &str,
    expected_count: usize,
    envelope: &Value,
) -> Result<(), String> {
    let call_count = envelope["svgFontMetricCalls"]
        .as_u64()
        .ok_or("SVG font metric callback count missing")?;
    if call_count > MAX_SVG_FONT_METRIC_CALLS_PER_FIXTURE as u64 {
        return Err(format!("SVG metric trace exceeds diagnostic bound: {path}"));
    }
    if call_count != expected_count as u64 {
        return Err(format!("SVG metric callback count changed: {path}"));
    }
    let encoded = envelope
        .get("svgFontMetricObservations")
        .cloned()
        .ok_or("SVG metric observations missing")?;
    let observations: Vec<SvgFontMetricObservation> =
        serde_json::from_value(encoded).map_err(|error| error.to_string())?;
    if observations.len() != call_count as usize {
        return Err(format!("SVG metric callback count/trace mismatch: {path}"));
    }
    for (ordinal, observation) in observations.iter().enumerate() {
        verify_svg_font_metric_observation(path, ordinal, observation)?;
    }
    Ok(())
}

pub(super) fn verify_sequence_text_geometry(
    path: &str,
    expected_metric_count: usize,
    actor_labels: &[&str],
    envelope: &Value,
) -> Result<(), String> {
    verify_font_callbacks(path, envelope)?;
    verify_svg_font_metric_observations(path, expected_metric_count, envelope)?;
    verify_actor_text_box_observations(path, actor_labels, envelope)
}

#[path = "js_runtime_scripts_raw_geometry_sequence_metric_trace_helpers.rs"]
mod helpers;
use helpers::{
    deserialize_finite_optional, verify_actor_text_box_observations, verify_font_callbacks,
    verify_svg_font_metric_observation,
};
#[path = "js_runtime_scripts_raw_geometry_sequence_metric_trace_contract_tests.rs"]
mod metric_trace_contract_tests;
