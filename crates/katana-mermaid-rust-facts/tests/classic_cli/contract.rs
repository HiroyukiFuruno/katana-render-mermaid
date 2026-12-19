use serde_json::Value;
use std::collections::BTreeSet;
use std::path::Path;

use super::{TestResult, input_path, string_field};

pub const EXPECTED_FACTS: &[(&str, &str)] = &[
    (
        "mermaid-build-forwarding",
        "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
    ),
    (
        "mermaid-classic-script-order",
        "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
    ),
    (
        "mermaid-classic-shared-realm-loop",
        "crates/katana-render-runtime/src/markdown/diagram_js_runtime.rs",
    ),
    (
        "mermaid-classic-source-identities",
        "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
    ),
    (
        "mermaid-render-format",
        "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime_scripts.rs",
    ),
    (
        "mermaid-request-build-render-route",
        "crates/katana-render-runtime/src/markdown/mermaid_renderer/js_runtime.rs",
    ),
    (
        "v8-compile-order",
        "katana-js-runtime/src/script_execution.rs",
    ),
    (
        "v8-script-origin-helper",
        "crates/katana-render-runtime/src/v8_script.rs",
    ),
    (
        "v8-script-private-module",
        "crates/katana-render-runtime/src/lib.rs",
    ),
];

pub fn verify_fact_ranges(root: &Path, facts: &[Value]) -> TestResult {
    let mut seen = BTreeSet::new();
    for fact in facts {
        let id = string_field(fact, "id")?;
        let expected_path = EXPECTED_FACTS
            .iter()
            .find_map(|(expected_id, path)| (*expected_id == id).then_some(*path))
            .ok_or_else(|| format!("unexpected fact id: {id}"))?;
        if !seen.insert(id) {
            return Err(format!("duplicate fact id: {id}").into());
        }
        if string_field(fact, "path")? != expected_path {
            return Err(format!("fact path mismatch: {id}").into());
        }
        let range = fact.get("range").ok_or("fact range is missing")?;
        let line_start = range
            .get("lineStart")
            .and_then(Value::as_u64)
            .ok_or("lineStart")? as usize;
        let line_end = range
            .get("lineEnd")
            .and_then(Value::as_u64)
            .ok_or("lineEnd")? as usize;
        let source = std::fs::read_to_string(input_path(root, expected_path)?)?;
        let lines: Vec<_> = source.lines().collect();
        if line_start == 0 || line_end < line_start || line_end > lines.len() {
            return Err(format!("fact range out of bounds: {id}").into());
        }
    }
    if seen.len() != EXPECTED_FACTS.len() {
        return Err("fact ID inventory is incomplete".into());
    }
    Ok(())
}
