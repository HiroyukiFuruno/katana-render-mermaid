use super::*;

pub(super) fn layout_fixture_specs<'a>(
    block_labels: &'a [&'a str],
) -> Vec<(&'a str, &'a str, &'a [&'a str])> {
    let mut fixtures = vec![
        (KANBAN_PATH, KANBAN_SOURCE, &["Todo"][..]),
        (BLOCK_PATH, BLOCK_SOURCE, block_labels),
        (ISHIKAWA_PATH, ISHIKAWA_SOURCE, &["ぼやけた写真"][..]),
        (GIT_PATH, GIT_SOURCE, &GIT_METRIC_LABELS[..]),
    ];
    fixtures.extend_from_slice(LAYOUT_EXTRA_FIXTURES);
    fixtures
}

const LAYOUT_EXTRA_FIXTURES: &[(&str, &str, &[&str])] = &[
    (
        "tests/fixtures/mermaid/en/05-01-er-diagram-simple.md",
        include_str!("../../../tests/fixtures/mermaid/en/05-01-er-diagram-simple.md"),
        &["ER", "DOCUMENT"],
    ),
    (
        "tests/fixtures/mermaid/en/21-01-timeline-phases.md",
        include_str!("../../../tests/fixtures/mermaid/en/21-01-timeline-phases.md"),
        &["Spike"],
    ),
    (
        "tests/fixtures/mermaid/en/23-01-treemap-flat.md",
        include_str!("../../../tests/fixtures/mermaid/en/23-01-treemap-flat.md"),
        &["Mermaid"],
    ),
    (
        "tests/fixtures/mermaid/en/24-01-user-journey-diagram-preview.md",
        include_str!("../../../tests/fixtures/mermaid/en/24-01-user-journey-diagram-preview.md"),
        &["Edit"],
    ),
];

pub(super) fn capture_layout_fixture(
    (path, markdown, metric_labels): (&str, &str, &[&str]),
) -> Result<serde_json::Value, String> {
    if metric_labels.is_empty() {
        return Err(format!("layout metric labels must be non-empty for {path}"));
    }
    let source = fixture_mermaid_source(markdown)?;
    let request = raw_geometry_request(&source);
    let config = raw_geometry_vendor_config();
    let production = capture_production(path, &source, &request, &config, metric_labels)?;
    let direct = capture_direct(path, &source, &request, &config, metric_labels)?;
    Ok(json!({"production": production, "direct": direct}))
}

fn capture_production(
    path: &str,
    source: &str,
    request: &serde_json::Value,
    config: &serde_json::Value,
    metric_labels: &[&str],
) -> Result<serde_json::Value, String> {
    let envelope =
        render_vendor_raw_and_processed_with_metric_labels(request, config, metric_labels)?;
    assert_layout_render_identity(path, request, config, &envelope)?;
    let render_input = envelope["renderInput"].clone();
    let mut record = diagnostic_record(path, source, request.clone(), config.clone(), envelope)?;
    add_layout_binding_fields(
        &mut record,
        "production-postprocess",
        request,
        &render_input,
    );
    Ok(record)
}

fn capture_direct(
    path: &str,
    source: &str,
    request: &serde_json::Value,
    config: &serde_json::Value,
    metric_labels: &[&str],
) -> Result<serde_json::Value, String> {
    let envelope =
        render_vendor_raw_and_processed_mode(request, config, false, &[], metric_labels)?;
    assert_render_binding(path, source, request, config, &envelope)?;
    let render_input = envelope["renderInput"].clone();
    let mut record = diagnostic_record(path, source, request.clone(), config.clone(), envelope)?;
    add_layout_binding_fields(&mut record, "vendor-direct", request, &render_input);
    Ok(record)
}
