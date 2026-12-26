use super::{MAX_SVG_FONT_METRIC_CALLS_PER_FIXTURE, verify_svg_font_metric_observations};
use serde_json::{Value, json};

fn valid_envelope() -> Value {
    json!({
        "svgFontMetricCalls": 1,
        "svgFontMetricObservations": [{
            "ordinal": 0,
            "args": ["A", "Arial", 16.0, 400, false],
            "metrics": {
                "advance": 8.0,
                "ascent": 12.0,
                "descent": 4.0,
                "layoutAscent": 12.0,
                "inkLeft": 0.0,
                "inkTop": -12.0,
                "inkRight": 8.0,
                "inkBottom": 4.0
            }
        }]
    })
}

#[test]
fn rejects_missing_and_mismatched_svg_metric_trace_fields() -> Result<(), String> {
    let mut missing_trace = valid_envelope();
    missing_trace
        .as_object_mut()
        .ok_or("fixture object missing")?
        .remove("svgFontMetricObservations")
        .ok_or("trace field missing")?;
    let mut missing_advance = valid_envelope();
    missing_advance["svgFontMetricObservations"][0]["metrics"]
        .as_object_mut()
        .ok_or("metrics object missing")?
        .remove("advance")
        .ok_or("advance field missing")?;
    let mut count_mismatch = valid_envelope();
    count_mismatch["svgFontMetricCalls"] = json!(2);

    assert!(verify_svg_font_metric_observations("missing", 1, &missing_trace).is_err());
    assert!(verify_svg_font_metric_observations("advance", 1, &missing_advance).is_err());
    assert!(verify_svg_font_metric_observations("count", 2, &count_mismatch).is_err());
    Ok(())
}

#[test]
fn rejects_invalid_values_and_trace_budget_overflow() -> Result<(), String> {
    let mut invalid_optional = valid_envelope();
    invalid_optional["svgFontMetricObservations"][0]["metrics"]["layoutAscent"] = Value::Null;
    let mut invalid_required = valid_envelope();
    invalid_required["svgFontMetricObservations"][0]["metrics"]["advance"] = Value::Null;
    let mut invalid_bounds = valid_envelope();
    invalid_bounds["svgFontMetricObservations"][0]["metrics"]["inkLeft"] = json!(9.0);
    let over_budget = json!({
        "svgFontMetricCalls": MAX_SVG_FONT_METRIC_CALLS_PER_FIXTURE + 1,
        "svgFontMetricObservations": []
    });

    assert!(verify_svg_font_metric_observations("null", 1, &invalid_optional).is_err());
    assert!(verify_svg_font_metric_observations("required", 1, &invalid_required).is_err());
    assert!(verify_svg_font_metric_observations("bounds", 1, &invalid_bounds).is_err());
    assert!(
        verify_svg_font_metric_observations(
            "budget",
            MAX_SVG_FONT_METRIC_CALLS_PER_FIXTURE + 1,
            &over_budget
        )
        .is_err()
    );
    Ok(())
}
