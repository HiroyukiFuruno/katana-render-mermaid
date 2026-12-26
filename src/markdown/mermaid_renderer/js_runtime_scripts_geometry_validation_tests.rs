use super::*;

#[test]
fn runtime_measures_svg_without_viewbox_with_dom_metrics_helper() {
    let rendered = render_mermaid_request(
        fake_mermaid_measuring_svg_without_viewbox(),
        "",
        r##"{"source":"graph TD; A-->B","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff"}"##,
    );

    assert_rendered_contains(&rendered, "800:600");
}

#[test]
fn synthetic_geometry_helpers_reject_malformed_inputs() -> Result<(), String> {
    assert_malformed_state_helpers();
    assert_malformed_svg_attributes()?;
    assert_malformed_svg_geometry()
}

#[test]
fn synthetic_svg_geometry_parsers_reject_malformed_components() {
    let svg = r#"<svg viewBox="0 0 10 10"><text x="invalid">label</text></svg>"#;
    assert!(vary_synthetic_geometry(svg).is_err());
    assert!(parse_synthetic_translate("translate(nope, 2)").is_err());
    assert_eq!(
        parse_synthetic_translate("translate(1)").err().as_deref(),
        Some("expected two translate components")
    );
    assert!(parse_view_box("0 0 nope 1").is_err());
    assert_eq!(
        parse_view_box("0 0 1").err().as_deref(),
        Some("expected four viewBox components")
    );
}

#[test]
fn c4_metrics_reject_non_numeric_and_f32_overflow_values() {
    assert_eq!(
        c4_native_f32(&serde_json::Value::Null).err().as_deref(),
        Some("finite SVG number missing")
    );
    assert_eq!(
        c4_native_f32(&serde_json::json!(f64::MAX)).err().as_deref(),
        Some("SVG number exceeds f32 range")
    );
}

#[test]
fn synthetic_svg_root_namespace_contract_rejects_changes() {
    let valid = "<svg/>";
    let truncated = "<svg";
    for (raw, rendered) in [(truncated, valid), (valid, truncated)] {
        assert!(assert_synthetic_root_namespace_is_preserved(raw, rendered).is_err());
    }
    assert!(synthetic_root_attributes(truncated).is_err());
    assert_eq!(
        synthetic_root_attributes(r#"<svg xmlns="urn:unsupported"/>"#)
            .err()
            .as_deref(),
        Some("root must be SVG")
    );
    assert_eq!(
        assert_synthetic_root_namespace_is_preserved(
            r#"<svg xmlns="urn:source"/>"#,
            r#"<svg xmlns="urn:source"/>"#,
        ),
        Ok(())
    );
    let mismatch = assert_synthetic_root_namespace_is_preserved(
        r#"<svg xmlns="urn:source"/>"#,
        r#"<svg xmlns="urn:rendered"/>"#,
    );
    assert!(
        mismatch.err().is_some_and(|message| {
            message.starts_with("root namespace must remain identical:")
        })
    );
}

#[test]
fn removed_fixture_geometry_corrections_preserve_synthetic_svg_geometry() -> Result<(), String> {
    for (raw, sources) in FIXTURE_SENSITIVE_GEOMETRY_CASES {
        let varied = vary_synthetic_geometry(raw)?.replacen(r#"y="157""#, r#"y="163""#, 1);
        assert_fake_svg_geometry_is_source_independent([raw.to_owned(), varied], sources)?;
    }
    Ok(())
}
