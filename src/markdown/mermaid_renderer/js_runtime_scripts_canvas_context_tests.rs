#[path = "js_runtime_scripts_canvas_context_tests_helpers.rs"]
mod helpers;
use helpers::*;

use super::render_svg_fixture;

#[test]
fn native_canvas_measure_text_uses_native_whole_string_advance() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_NATIVE_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-width-equal="true" data-call="true,true,true,true,true""##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn native_canvas_measure_text_splits_cjk_runs_for_canvas_only() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_CJK_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-segments="デー|タ|ベー|ス" data-width="true""##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn native_canvas_measure_text_preserves_special_run_boundaries() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_BOUNDARY_FIXTURE)?;
    assert!(
        rendered.contains(
            r##"data-ascii="true" data-leading="ース" data-punctuation="日|本|,abc" data-latin="résumé.test" data-mark="が" data-emoji="👩‍💻""##
        ),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn c4_canvas_measure_text_keeps_legacy_fallback_width() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_C4_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-fallback="true" data-native-called="false""##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn native_canvas_measure_text_propagates_bridge_exception() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_EXCEPTION_FIXTURE);
    assert!(
        rendered
            .as_ref()
            .is_err_and(|error| error.contains("bridge failure")),
        "{rendered:?}"
    );
    Ok(())
}

#[test]
fn native_canvas_measure_text_rejects_invalid_bridge_result() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_INVALID_FIXTURE);
    assert!(
        rendered
            .as_ref()
            .is_err_and(|error| error.contains("native Canvas font measurement is invalid")),
        "{rendered:?}"
    );
    Ok(())
}

#[test]
fn segmented_canvas_measure_text_propagates_bridge_exception() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_SEGMENTED_EXCEPTION_FIXTURE);
    assert!(
        rendered
            .as_ref()
            .is_err_and(|error| error.contains("segmented bridge failure")),
        "{rendered:?}"
    );
    Ok(())
}

#[test]
fn segmented_canvas_measure_text_rejects_invalid_bridge_result() -> Result<(), String> {
    let rendered = render_svg_fixture(CANVAS_SEGMENTED_INVALID_FIXTURE);
    assert!(
        rendered
            .as_ref()
            .is_err_and(|error| error.contains("native Canvas font measurement is invalid")),
        "{rendered:?}"
    );
    Ok(())
}
