#[path = "js_runtime_scripts_svg_nested_runs.rs"]
mod nested_runs;
use nested_runs::{
    NESTED_TSPAN_MEASURE_FIXTURE, direct_text_nested_tspan_measure_fixture_mermaid,
    mixed_nested_tspan_measure_fixture_mermaid,
};

#[path = "js_runtime_scripts_svg_shaped_text.rs"]
mod shaped_text;
use shaped_text::{SAME_FONT_SHAPED_RUN_FIXTURE, SAME_FONT_WORD_BOUNDARY_FIXTURE};

use super::raw_metrics::svg_fixture_with_independent_raw_advances;
use super::render_svg_fixture;

#[test]
fn svg_nested_tspan_bbox_sums_browser_font_runs() -> Result<(), String> {
    let fixture = svg_fixture_with_independent_raw_advances(
        NESTED_TSPAN_MEASURE_FIXTURE,
        &[("-int", 400), (" sizeInFeet", 700)],
    )?;
    let rendered = render_svg_fixture(&fixture)?;
    assert!(
        rendered.contains(r##"data-nested-runs="true"##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn svg_mixed_nested_tspan_bbox_keeps_text_node_runs() -> Result<(), String> {
    let base_fixture = mixed_nested_tspan_measure_fixture_mermaid();
    let fixture = svg_fixture_with_independent_raw_advances(
        &base_fixture,
        &[("A", 400), ("B", 700), ("C", 400)],
    )?;
    let rendered = render_svg_fixture(&fixture)?;
    assert!(
        rendered.contains(r##"data-mixed-runs="true"##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn svg_direct_text_with_nested_tspan_keeps_text_node_runs() -> Result<(), String> {
    let base_fixture = direct_text_nested_tspan_measure_fixture_mermaid();
    let fixture = svg_fixture_with_independent_raw_advances(
        &base_fixture,
        &[("A", 400), ("B", 700), ("C", 400)],
    )?;
    let rendered = render_svg_fixture(&fixture)?;
    assert!(
        rendered.contains(r##"data-direct-runs="true"##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn svg_same_font_nested_text_preserves_shaped_run_kerning() -> Result<(), String> {
    let rendered = render_svg_fixture(SAME_FONT_SHAPED_RUN_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-shaped-runs="true"##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn svg_same_font_word_boundary_splits_only_actual_owner_boundaries() -> Result<(), String> {
    let fixture = svg_fixture_with_independent_raw_advances(
        SAME_FONT_WORD_BOUNDARY_FIXTURE,
        &[
            ("-int", 400),
            (" sizeInFeet", 400),
            (" AVA", 400),
            ("AVA tail ", 400),
            ("AVA tail ", 400),
            (" B", 400),
        ],
    )?;
    let rendered = render_svg_fixture(&fixture)?;
    assert!(
        rendered.contains(r##"data-word-boundary="true"##),
        "{rendered}"
    );
    Ok(())
}
