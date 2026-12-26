use super::super::oracle_boundary_tests::actual_v8_calls;
use super::{assert_bridge_widths_match_rust, assert_inherited_cjk};
use serde_json::{Value, json};

#[test]
fn raw_v8_html_width_calls_reject_unmeasurable_text() -> Result<(), String> {
    let calls = actual_v8_calls("native-width-oracle-invalid-html-text.js")?;
    for (index, kind, expected) in [
        (0, "css", "CSS boundary reference failed:"),
        (2, "canvas", "Canvas boundary reference failed:"),
    ] {
        let mut corrupted = calls.clone();
        let row = &mut corrupted[index];
        assert_eq!(row["kind"], kind);
        row["args"][0] = json!("\0");
        row["args"][1] = json!("");
        let error = assert_bridge_widths_match_rust(&corrupted).err();
        assert!(
            error
                .as_deref()
                .is_some_and(|error| error.starts_with(expected)),
            "{kind}: {error:?}"
        );
    }
    Ok(())
}

#[test]
fn inherited_cjk_probe_rejects_missing_metadata_and_invalid_width() {
    let valid = json!({
        "family": "Noto Sans", "text": "日本語", "weight": 700,
        "kind": "svg", "width": 1.0
    });
    for (key, expected) in [
        ("family", "family missing"),
        ("text", "text missing"),
        ("weight", "weight missing"),
        ("width", "finite SVG number missing"),
    ] {
        let mut probe = valid.clone();
        probe[key] = Value::Null;
        assert_eq!(
            assert_inherited_cjk(&probe).err().as_deref(),
            Some(expected)
        );
    }
    let mut probe = valid;
    probe["width"] = json!(1e100);
    assert_eq!(
        assert_inherited_cjk(&probe).err().as_deref(),
        Some("SVG number exceeds f32 range")
    );
}
