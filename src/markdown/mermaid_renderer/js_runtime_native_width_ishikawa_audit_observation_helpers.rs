use super::*;

pub(super) fn print_ishikawa_svg_audit(
    fixture: &str,
    label: &str,
    svg_call: &Value,
    target_audit: &Value,
) {
    println!(
        "ishikawa_svg_metrics_audit={}",
        serde_json::json!({
            "fixture": fixture,
            "label": label,
            "args": svg_call.get("args"),
            "metrics": svg_call.get("metrics"),
            "targetFontAudit": target_audit,
        })
    );
}

pub(super) fn assert_target_font_audit(fixture: &str, target_audit: &Value) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let faces = target_audit["faces"].as_array().ok_or_else(|| {
            format!("{fixture} SVG metrics did not record audited faces: {target_audit}")
        })?;
        if !faces.iter().any(|face| {
            face["post_script_name"] == "HiraginoSans-W5"
                && face["index"].as_u64() == Some(0)
                && face["path"]
                    .as_str()
                    .is_some_and(|path| path.ends_with("W5.ttc"))
        }) {
            return Err(format!(
                "{fixture} SVG metrics did not select physical HiraginoSans-W5: {target_audit}"
            ));
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (fixture, target_audit);
    Ok(())
}

#[cfg(target_os = "macos")]
pub(super) fn assert_chrome_observed_advance(
    advance: f32,
    fixture: &str,
    label: &str,
) -> Result<(), String> {
    /* WHY: 56/84は独立取得したChrome W5 raw観測値であり、KRRの補正値ではない。 */
    let expected = match label {
        "図表品質" => ISHIKAWA_13_01_3_CHROME_ADVANCE,
        "ぼやけた写真" => ISHIKAWA_13_02_4_CHROME_ADVANCE,
        _ => {
            return Err(format!(
                "{fixture} has no Chrome advance observation for {label:?}"
            ));
        }
    };
    assert_eq!(
        advance, expected,
        "{fixture} Chrome-observed advance differs for {label:?}"
    );
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub(super) fn assert_chrome_observed_advance(
    _advance: f32,
    _fixture: &str,
    _label: &str,
) -> Result<(), String> {
    Ok(())
}
