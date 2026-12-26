use super::*;

#[test]
fn runtime_matches_browser_c4_canvas_text_width() {
    let rendered = render_mermaid_request(
        fake_mermaid_measuring_c4_canvas_text(),
        "",
        r##"{"source":"C4Container\nContainerDb(db, \"DB\", \"SQL\")","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff","diagramType":"c4"}"##,
    );

    assert_rendered_contains(&rendered, "54.279");
}

#[test]
fn c4_wide_svg_width_preserves_native_raw_advance() -> Result<(), String> {
    assert_c4_native_width_contract(&[(
        "リレーショナルデータベーススキ",
        "Open Sans, sans-serif",
        10.5,
    )])?;
    Ok(())
}

#[test]
fn c4_svg_width_rounds_a_font_independent_fractional_native_advance() -> Result<(), String> {
    assert_c4_native_width_fractional_witness()
}

#[test]
fn c4_relation_svg_widths_preserve_native_raw_advance() -> Result<(), String> {
    let has_css_rounding_counterexample = assert_c4_native_width_contract(&[
        ("Uses", "Open Sans, sans-serif", 12.0),
        ("[HTTPS]", "Open Sans, sans-serif", 12.0),
        ("Reads from and writes to", "Open Sans, sans-serif", 12.0),
        ("利用する", "Open Sans, sans-serif", 12.0),
        ("AVATAR", "Arial, Noto Sans, sans-serif", 14.0),
        ("日本語の幅", "Noto Sans, sans-serif", 16.0),
    ])?;
    assert!(
        has_css_rounding_counterexample,
        "C4 CSS inputs must distinguish ceil64 from raw advance"
    );
    Ok(())
}

#[test]
fn runtime_respects_nearest_c4_font_weight() {
    let rendered = render_mermaid_request(
        fake_mermaid_measuring_nearest_c4_font_weight(),
        "",
        r##"{"source":"C4Context\nSystemQueue(queue, \"Queue\")","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff","diagramType":"c4"}"##,
    );

    assert_rendered_contains(&rendered, ">normal<");
}

#[test]
fn runtime_applies_descendant_css_text_anchor_to_text_measurement() {
    let rendered = render_mermaid_request(
        fake_mermaid_with_descendant_text_anchor(),
        "",
        r##"{"source":"block-beta\nA[\"Markdown\"]","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff"}"##,
    );

    assert_rendered_contains(&rendered, "<text>-");
}
