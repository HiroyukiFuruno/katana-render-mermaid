#[test]
fn runtime_normalizes_requirement_viewbox_to_browser_bounds() -> Result<(), String> {
    let first = original_synthetic_svg(fake_mermaid_with_requirement_viewbox())?;
    let second = vary_synthetic_geometry(&first)?;
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [
            "requirementDiagram\nrequirement test_req { id: 1 }",
            "requirementDiagram\nrequirement second_req { id: 2 }",
        ],
    )
}

#[test]
fn requirement_viewbox_resize_updates_existing_max_width_style() -> Result<(), String> {
    let raw = r#"<svg aria-roledescription="requirement" viewBox="-8 -8 200 100" width="100%" style="max-width: 200px;"></svg>"#;
    let attributes = expected_synthetic_root_attributes(raw)?;

    assert_eq!(
        attributes.get("viewBox").map(String::as_str),
        Some("0 0 192 92")
    );
    assert_eq!(
        attributes.get("style").map(String::as_str),
        Some("max-width: 192px;")
    );
    Ok(())
}

#[test]
fn requirement_viewbox_oracle_rejects_an_ambiguous_fixture_style() {
    let raw = r#"<svg aria-roledescription="requirement" viewBox="-8 -8 200 100" width="100%" style="max-width: 200px; color: red;"></svg>"#;
    assert_eq!(
        expected_synthetic_root_attributes(raw).err().as_deref(),
        Some("fixture style is not an isolated max-width property")
    );
}

#[test]
fn requirement_viewbox_resize_does_not_add_missing_fixture_style() -> Result<(), String> {
    let raw =
        r#"<svg aria-roledescription="requirement" viewBox="-8 -8 200 100" width="100%"></svg>"#;
    let attributes = expected_synthetic_root_attributes(raw)?;
    assert_eq!(attributes.get("width").map(String::as_str), Some("192"));
    assert_eq!(attributes.get("height").map(String::as_str), Some("92"));
    assert!(!attributes.contains_key("style"));
    Ok(())
}

#[test]
fn runtime_preserves_fake_raw_class_geometry_and_generic_row_class() -> Result<(), String> {
    for (first, second, view_box, max_width) in [
        ("PreviewPane", "RenderedSection", "4 4 311.5 367", "311.5"),
        ("OtherPane", "OtherSection", "-7 -11 413.25 509.5", "413.25"),
    ] {
        let raw = independent_raw_class_geometry(first, second, view_box, max_width);
        let source = format!("classDiagram\nclass {first}\nclass {second}\n{first} --> {second}");
        let request = serde_json::json!({
            "source": source, "svgId": "id", "theme": "dark", "background": "#000",
            "fill": "#111", "text": "#fff", "stroke": "#fff", "arrow": "#fff",
        })
        .to_string();
        let fake = fake_mermaid_with_class_enumeration_layout(&raw);
        let scripts = MermaidRuntimeScripts::build_with_zenuml(&fake, "", &request);
        let rendered = DiagramV8Runtime::render(&scripts)?;
        /* WHY: 一般のrowクラス付与だけを許し、入力定義から独立した形状とpaintの全byteを保持する。 */
        let expected = raw.replace(
            "class=\"text-outer-tspan\"",
            "class=\"text-outer-tspan row\"",
        );
        assert_eq!(rendered, expected);
        assert!(!rendered.contains("235.1796875"));
        assert!(!rendered.contains("M117.59,146L117.59,150.167"));
    }
    Ok(())
}

#[test]
fn runtime_normalizes_mindmap_fixture_layout_to_browser_bounds() -> Result<(), String> {
    let source = "mindmap\n  root((mindmap))";
    let first = original_mindmap_fixture_svg(0);
    assert_eq!(svg_attribute_value(&first, "x"), None);
    let with_x = first.replacen("<path ", "<path x=\"17\" ", 1);
    assert_eq!(svg_attribute_value(&with_x, "x"), Some("17"));
    assert_eq!(
        render_fake_mermaid_for_source(fake_mermaid_with_mindmap_layout(), source)?,
        render_fake_svg_for_source(&first, source)?,
    );
    let normalized = render_fake_svg_for_source(&first, source)?;
    let namespaced = normalized.replacen("<svg ", "<svg xmlns=\"http://www.w3.org/2000/svg\" ", 1);
    assert!(matches!(
        assert_synthetic_svg_contract(&normalized, &namespaced),
        Err(error) if error.contains("root namespace")
    ));
    let second = original_mindmap_fixture_svg(1);
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [source, "mindmap\n  root((mindmap revised))"],
    )
}

#[test]
fn runtime_normalizes_simple_mindmap_fixture_layout_to_browser_bounds() -> Result<(), String> {
    let source = "mindmap\n  root((Mermaid))";
    let first = original_simple_mindmap_fixture_svg(0);
    assert_eq!(
        render_fake_mermaid_for_source(fake_mermaid_with_simple_mindmap_layout(), source)?,
        render_fake_svg_for_source(&first, source)?,
    );
    let second = original_simple_mindmap_fixture_svg(1);
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [source, "mindmap\n  root((Mermaid revised))"],
    )
}

#[test]
fn runtime_normalizes_localized_requirement_layout_to_browser_bounds() -> Result<(), String> {
    let first = original_synthetic_svg(fake_mermaid_with_localized_requirement_layout())?;
    let second = vary_synthetic_geometry(&first)?;
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [
            "requirementDiagram\nrequirement テスト要件 { id: 1 }",
            "requirementDiagram\nrequirement   テスト要件 { id: 2 }",
        ],
    )
}

#[test]
fn runtime_normalizes_japanese_sequence_activation_layout_to_browser_bounds() -> Result<(), String>
{
    let first = original_synthetic_svg(fake_mermaid_with_japanese_sequence_activation_layout())?;
    let second = vary_synthetic_geometry(&first)?;
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [
            "sequenceDiagram\n田中->>+鈴木: こんにちは鈴木さん、お元気ですか？",
            "sequenceDiagram\n佐藤->>+高橋: 今日はよろしくお願いします",
        ],
    )
}

#[test]
fn runtime_normalizes_english_sequence_activation_layout_to_browser_bounds() -> Result<(), String> {
    let first = original_synthetic_svg(fake_mermaid_with_english_sequence_activation_layout())?;
    let second = vary_synthetic_geometry(&first)?;
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [
            "sequenceDiagram\nAlice->>+John: Hello John, how are you?",
            "sequenceDiagram\nMary->>+Paul: Welcome, how are you?",
        ],
    )
}

#[test]
fn runtime_normalizes_c4_review_keeps_svg_when_source_does_not_match() {
    let rendered = render_mermaid_request(
        fake_mermaid_with_c4_review_svg(),
        "",
        r##"{"source":"graph TD\nA-->B","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff"}"##,
    );

    assert!(
        rendered
            .as_ref()
            .is_ok_and(|it| it.contains(r#"style="max-width: 300px;""#)
                && it.contains(r#"viewBox="0 0 300 200""#)
                && !it.contains(r#"viewBox="0 -70 1148 441""#)),
        "{rendered:?}"
    );
}

#[test]
fn runtime_normalizes_c4_review_changes_svg_when_source_matches() -> Result<(), String> {
    let first = original_synthetic_svg(fake_mermaid_with_c4_review_svg())?;
    let second = vary_synthetic_geometry(&first)?;
    assert_fake_svg_geometry_is_source_independent(
        [first, second],
        [
            "C4Context\nPerson(a,\"A\")",
            "C4Context \n Person(b, \"B\")",
        ],
    )
}

#[test]
fn runtime_reads_html_line_breaks_as_visible_text() {
    let rendered = render_mermaid_request(
        fake_mermaid_with_html_line_break(),
        "",
        r##"{"source":"mindmap\n  root((mindmap))","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff"}"##,
    );

    assert_rendered_contains(&rendered, "On effectiveness\nand features");
}

#[path = "js_runtime_scripts_geometry_validation_tests.rs"]
mod geometry_validation_tests;
