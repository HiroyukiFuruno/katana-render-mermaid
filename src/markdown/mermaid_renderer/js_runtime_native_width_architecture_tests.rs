use super::*;

#[test]
fn mermaid_fixture_source_rejects_missing_source_fence() {
    for markdown in ["", "# No diagram\n\n~~~text\nexample\n~~~"] {
        assert!(mermaid_fixture_source(markdown).is_err());
    }
}

#[test]
fn nonclass_architecture_uses_native_advance() -> Result<(), String> {
    let result = render_fixture(ARCHITECTURE_SOURCE)?;
    assert!(
        result
            .calls
            .iter()
            .any(|call| call_text(call).contains("Markdown")),
        "actual architecture did not invoke native bridge"
    );
    assert_bridge_widths_match_rust(&result.calls)
}

#[test]
fn localized_architecture_service_bbox_includes_wide_label() -> Result<(), String> {
    let original = render_fixture(ARCHITECTURE_SOURCE)?;
    let source = ARCHITECTURE_SOURCE
        .replace("[Renderer]", "[レンダラー]")
        .replace("[SVG cache]", "[SVGキャッシュ]");
    let result = render_fixture(&source)?;
    println!(
        "architecture_bbox_observation={}",
        serde_json::json!({"boxes": &result.boxes, "calls": &result.calls})
    );
    for expected in ["レンダラー", "SVGキャッシュ"] {
        assert!(
            result.calls.iter().any(|call| call_text(call) == expected),
            "native bridge did not measure original architecture label {expected:?}: {:?}",
            result.calls
        );
    }
    let (original_id, original_width) = service_bbox(&original, "SVG cache")?;
    let (localized_id, localized_width) = service_bbox(&result, "SVGキャッシュ")?;
    assert_eq!(original_id, localized_id, "service identity changed");
    assert!(
        localized_width > original_width,
        "localized service bbox did not grow for the wider label: english={original_width}, localized={localized_width}"
    );
    Ok(())
}

#[test]
fn architecture_beta_fixture_records_native_service_bbox_inputs() -> Result<(), String> {
    let source = architecture_beta_source()?;
    let (result, font_audit) = render_fixture_with_font_audit(source)?;
    assert_architecture_beta_labels(&result)?;
    println!(
        "architecture_beta_bbox_observation={}",
        serde_json::json!({"boxes": &result.boxes, "calls": &result.calls, "fontAudit": &font_audit})
    );
    #[cfg(target_os = "macos")]
    assert!(
        font_audit["faces"]
            .as_array()
            .is_some_and(|faces| !faces.is_empty()),
        "actual CSS shaping did not record a selected physical face: {font_audit}"
    );
    Ok(())
}
