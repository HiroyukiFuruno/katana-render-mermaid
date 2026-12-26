use super::*;

#[test]
fn native_width_capture_propagates_invalid_mermaid_render_error() -> Result<(), String> {
    let invalid = "flowchart LR\n  A -->";
    let error = render_fixture(invalid)
        .err()
        .ok_or("invalid flowchart unexpectedly rendered")?;
    assert!(!error.trim().is_empty());
    assert_eq!(render_fixture_with_font_audit(invalid).err(), Some(error));
    let (control, _) = render_fixture_with_font_audit(FLOWCHART_SOURCE)?;
    assert!(control.svg.contains("<svg"));
    Ok(())
}

#[test]
fn nonclass_flowchart_uses_native_advance_for_noto_and_weighted_cjk_runs() -> Result<(), String> {
    let plain = render_fixture(FLOWCHART_SOURCE)?;
    assert_label_run_weights(&plain.calls, 400);
    assert_bridge_widths_match_rust(&plain.calls)?;
    /* WHY: Mermaidは単語ごとにtspanを生成し、通常ラベルには子のnormal指定を付ける。 */
    /* WHY: 明示的なMarkdown太字で、分割後の各runが実Rust境界へ700で渡ることを確認する。 */
    let result = render_fixture(STRONG_FLOWCHART_SOURCE)?;
    assert_label_run_weights(&result.calls, 700);
    assert!(
        result
            .calls
            .iter()
            .any(|call| call_text(call) == "日本語" && call_weight(call) == Some(400))
    );
    assert_bridge_widths_match_rust(&result.calls)
}

#[test]
fn native_noto_and_inherited_cjk_probes_match_rust_boundary() -> Result<(), String> {
    let result = render_fixture(FLOWCHART_SOURCE)?;
    let width = result
        .probes
        .get("noto")
        .and_then(Value::as_f64)
        .ok_or("Noto sample missing")?;
    let expected =
        SvgRasterizeOps::measure_html_text("AV", "Noto Sans", 16.0, 400, false, 0.0, None)
            .map_err(|error| format!("Noto boundary failed: {error:?}"))?;
    assert_eq!(width, rounded_width(expected));
    let inherited = result.probes.get("inherited").ok_or("CJK probe missing")?;
    assert_inherited_cjk(inherited)?;
    assert_inherited_cjk_corruptions(inherited);
    Ok(())
}
