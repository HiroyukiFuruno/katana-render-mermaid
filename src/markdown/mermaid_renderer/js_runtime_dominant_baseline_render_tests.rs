use super::*;

#[cfg(target_os = "macos")]
#[test]
fn real_ishikawa_middle_baseline_matches_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        ISHIKAWA_MARKDOWN,
        ISHIKAWA_RAW_VIEW_BOX,
        ISHIKAWA_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
#[test]
fn real_simple_architecture_matches_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        ARCHITECTURE_SIMPLE_MARKDOWN,
        ARCHITECTURE_SIMPLE_RAW_VIEW_BOX,
        ARCHITECTURE_SIMPLE_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
#[test]
fn real_ishikawa_four_categories_matches_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        ISHIKAWA_FOUR_CATEGORIES_MARKDOWN,
        ISHIKAWA_FOUR_CATEGORIES_RAW_VIEW_BOX,
        ISHIKAWA_FOUR_CATEGORIES_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
#[test]
fn real_simple_mindmap_empty_edge_labels_match_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        MINDMAP_SIMPLE_MARKDOWN,
        MINDMAP_SIMPLE_RAW_VIEW_BOX,
        MINDMAP_SIMPLE_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
#[test]
fn real_nested_treemap_hidden_labels_match_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        TREEMAP_NESTED_MARKDOWN,
        TREEMAP_NESTED_RAW_VIEW_BOX,
        TREEMAP_NESTED_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
#[test]
fn real_simple_er_hidden_group_matches_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        ER_SIMPLE_MARKDOWN,
        ER_SIMPLE_RAW_VIEW_BOX,
        ER_SIMPLE_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
#[test]
fn real_multi_entity_er_hidden_group_matches_independent_raw_view_box() -> Result<(), String> {
    assert_fixture_matches_raw_view_box(
        ER_MULTI_ENTITY_MARKDOWN,
        ER_MULTI_ENTITY_RAW_VIEW_BOX,
        ER_MULTI_ENTITY_RAW_SOURCE_SHA256,
    )
}

#[cfg(target_os = "macos")]
fn rendered_label_text<'a, 'input>(
    document: &'a Document<'input>,
    label: &str,
) -> Result<SvgNode<'a, 'input>, String> {
    document
        .descendants()
        .find(|node| {
            node.tag_name().name() == "text"
                && node
                    .descendants()
                    .filter(|descendant| descendant.is_text())
                    .filter_map(|descendant| descendant.text())
                    .collect::<String>()
                    == label
        })
        .ok_or_else(|| format!("label {label:?} missing from rendered SVG"))
}

#[cfg(target_os = "macos")]
fn rendered_label_parent_translate_x(text: SvgNode<'_, '_>, label: &str) -> Result<f64, String> {
    let mut ancestor = text.parent();
    while let Some(node) = ancestor {
        let is_label_group = node
            .attribute("class")
            .is_some_and(|class| class.split_ascii_whitespace().any(|token| token == "label"));
        if is_label_group {
            let transform = node
                .attribute("transform")
                .ok_or("C4 label group transform missing")?;
            let value = transform
                .strip_prefix("translate(")
                .and_then(|value| value.split([',', ' ', ')']).next())
                .ok_or_else(|| format!("invalid parent transform {transform:?}"))?;
            return value.parse::<f64>().map_err(|error| error.to_string());
        }
        ancestor = node.parent();
    }
    Err(format!("translated parent for {label:?} missing"))
}

#[cfg(target_os = "macos")]
fn rendered_parent_translate_x(svg: &str, label: &str) -> Result<f64, String> {
    let document = Document::parse(svg).map_err(|error| error.to_string())?;
    rendered_label_parent_translate_x(rendered_label_text(&document, label)?, label)
}

#[cfg(target_os = "macos")]
#[test]
fn real_c4_parent_translate_x_matches_r1063_raw_reference() -> Result<(), String> {
    /* WHY: R1063公式rawを固定し、更新済み候補や別取得rawへの追随を防ぐ。
    SHA-256: 08-04 dbec3c2ea1976d954f7e4b0eeac74c9dfc52455d46c6ce02d8d8d4bffc7b3d0f,
    08-05 634f06f1e77e880142a7db2a3fd9b3819b08873727cc24fdd740839a50070a1c,
    08-06 59ddcda705b2aa58f65ed34062533e4566abb0392c4727531f3281e7103bd26b. */
    let cases = [
        (
            C4_COMPONENT_MARKDOWN,
            "Single Page Application",
            -79.4921875,
        ),
        (C4_DYNAMIC_MARKDOWN, "Single Page Application", -79.4921875),
        (C4_DEPLOYMENT_MARKDOWN, "Mobile App", -48.15625),
    ];
    for (fixture, label, expected) in cases {
        let source = reference_score_tests::mermaid_fixture_source(fixture)?;
        let (rendered, observations) = reference_score_tests::render_with_native_font_observations(
            &source,
            DiagramColorPreset::dark(),
        )?;
        let actual = rendered_parent_translate_x(&rendered, label)?;
        assert!(
            (actual - expected).abs()
                <= 1.0 / reference_score_tests::SVG_DOM_PLACEMENT_SCALE as f64,
            "{label:?}: {actual} != {expected}; observations: {observations}"
        );
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn assert_fixture_matches_raw_view_box(
    markdown: &str,
    expected: [f64; RAW_VIEW_BOX_COMPONENT_COUNT],
    source_sha256: &str,
) -> Result<(), String> {
    let source = reference_score_tests::mermaid_fixture_source(markdown)?;
    let (actual, observations) = reference_score_tests::render_with_native_font_observations(
        &source,
        DiagramColorPreset::dark(),
    )?;
    let result = reference_score_tests::assert_view_box_matches(&actual, expected, source_sha256);
    result.map_err(|error| format!("{error}; native font observations: {observations}"))
}
