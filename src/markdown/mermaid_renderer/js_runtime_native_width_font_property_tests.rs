use super::*;

#[test]
fn nondefault_spacing_features_and_axes_do_not_enter_nonclass_bridge() -> Result<(), String> {
    let result = render_fixture(FLOWCHART_SOURCE)?;
    assert_eq!(
        result.probes.get("skipped").and_then(Value::as_bool),
        Some(true)
    );
    Ok(())
}

#[test]
fn nondefault_font_properties_inherit_and_initial_restores_eligibility() -> Result<(), String> {
    let result = render_fixture(FLOWCHART_SOURCE)?;
    assert_eq!(
        result.probes.get("eligibility"),
        Some(&serde_json::json!([false, true]))
    );
    Ok(())
}

#[test]
fn class_nondefault_properties_preserve_css_width_and_distinct_runs() -> Result<(), String> {
    let result = render_fixture(FLOWCHART_SOURCE)?;
    assert_eq!(
        result
            .probes
            .get("classCompatible")
            .and_then(Value::as_bool),
        Some(true)
    );
    Ok(())
}
