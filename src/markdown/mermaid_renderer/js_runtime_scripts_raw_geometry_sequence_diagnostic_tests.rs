use super::diagnostic_output::DiagnosticOutput;
use super::{
    envelope_svg, fixture_mermaid_source, render_vendor_raw_and_processed_through_runtime,
};
use crate::markdown::{
    color_preset::DiagramColorPreset,
    runtime_assets::{MERMAID_JS_CHECKSUM, MERMAID_JS_VERSION},
};
use crate::resvg::usvg::roxmltree::Document;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::hash_map::DefaultHasher,
    hash::{Hash, Hasher},
};

#[path = "js_runtime_scripts_raw_geometry_sequence_metric_trace_tests.rs"]
mod metric_trace;
use metric_trace::verify_sequence_text_geometry;

const OUTPUT_ENV: &str = "KRR_SEQUENCE_NORMALIZER_DIAGNOSTIC_OUTPUT";
const SIMPLE_FIXTURE_PATH: &str =
    "tests/fixtures/mermaid/representative/04-01-sequence-diagram-simple.md";
const SIMPLE_FIXTURE_MARKDOWN: &str =
    include_str!("../../../tests/fixtures/mermaid/representative/04-01-sequence-diagram-simple.md");
const ACTIVATION_FIXTURE_PATH: &str =
    "tests/fixtures/mermaid/en/04-02-sequence-diagram-activate-deactivate.md";
const ACTIVATION_FIXTURE_MARKDOWN: &str = include_str!(
    "../../../tests/fixtures/mermaid/en/04-02-sequence-diagram-activate-deactivate.md"
);
const SIMPLE_MESSAGE_COUNT: usize = 2;
const ACTIVATION_MESSAGE_COUNT: usize = 4;
const SIMPLE_SVG_FONT_METRIC_CALLS: usize = 10;
const ACTIVATION_SVG_FONT_METRIC_CALLS: usize = 16;
const SIMPLE_ACTOR_LABELS: [&str; 2] = ["User", "KatanA"];
const ACTIVATION_ACTOR_LABELS: [&str; 2] = ["Alice", "John"];
#[path = "js_runtime_scripts_issue_132_geometry_tests.rs"]
mod issue_132;

struct SequenceFixtureExpectation {
    path: &'static str,
    markdown: &'static str,
    message_count: usize,
    metric_calls: usize,
    actor_labels: &'static [&'static str],
}

#[test]
fn captures_real_sequence_vendor_svg_before_and_after_normalization() -> Result<(), String> {
    let output = DiagnosticOutput::new(OUTPUT_ENV)?;
    let record = diagnostic_record(capture_fixture_rows()?)?;
    output.write(&serde_json::to_vec_pretty(&record).map_err(|e| e.to_string())?)
}

#[path = "js_runtime_scripts_raw_geometry_sequence_helpers.rs"]
mod helpers;
use helpers::{
    capture_fixture_rows, diagnostic_record, sequence_request, sequence_vendor_config,
    verify_render_context, verify_svg_root,
};

pub(super) fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
