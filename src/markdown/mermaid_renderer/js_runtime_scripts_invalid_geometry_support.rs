use super::*;

pub(super) const FIXTURE_SENSITIVE_GEOMETRY_CASES: [(&str, [&str; 2]); 7] = [
    (
        r#"<svg id="id" width="300" height="120" style="max-width: 300px;" viewBox="-20 -10 340 120" role="graphics-document document" aria-roledescription="architecture"><g class="architecture-groups"><g transform="translate(40,17)" text-anchor="start"><rect class="node-bkg" x="10" y="0" width="80" height="40"></rect><path d="M 1,57 L 2,57 L3,57 "></path></g></g></svg>"#,
        [
            "architecture-beta\nservice renderer(server)[Renderer]",
            "architecture-beta\nservice api(server)[API]",
        ],
    ),
    (
        r#"<svg id="id" width="300" height="180" style="max-width: 300px;" viewBox="13 17 250 180" role="graphics-document document" aria-roledescription="c4"><g><line marker-end="url(#arrow)" x1="12" y1="23" x2="45" y2="56"></line><text x="21" y="31">edge-a</text><text x="34" y="41">edge-b</text></g></svg>"#,
        ["C4Dynamic\nPerson(a, \"A\")", "C4Dynamic\nPerson(b, \"B\")"],
    ),
    (
        r#"<svg id="id" width="300" height="80" style="max-width: 300px;" viewBox="10 20 300 80" role="graphics-document document" aria-roledescription="gitGraph"><g class="commit base commit0"><path d="M10,20 L310,20 L310,100 L10,100 Z"></path></g><g class="commit rust-js commit1"><text x="42" y="53">rust-js</text></g></svg>"#,
        [
            "gitGraph\n commit id: \"base\"\n commit id: \"rust-js\"",
            "gitGraph\n commit id: \"base\"\n commit id: \"rust-js\"\n commit id: \"next\"",
        ],
    ),
    (
        r#"<svg id="id" width="250" height="180" style="max-width: 250px;" viewBox="3 7 250 180" role="graphics-document document" aria-roledescription="treemap"><rect class="treemapSection section1" x="3" y="7" width="250" height="180"></rect><path d="M3,7 L253,187"></path></svg>"#,
        [
            "treemap\n title Runtime cost\n \"Mermaid\" : 45",
            "treemap\n title Updated cost\n \"DOM shim\" : 25",
        ],
    ),
    (
        r#"<svg id="id" width="250" height="180" style="max-width: 250px;" viewBox="3 7 250 180" role="graphics-document document" aria-roledescription="block"><g class="node" id="n1" transform="translate(19,23)"><rect class="basic label-container" x="5" y="6" width="30" height="20"></rect></g><path d="M5,6 L9,10" data-edge="true"></path><text>DB</text><text> wide</text><text>D</text></svg>"#,
        [
            "block-beta\ncolumns 1\nDB\nwide\nD",
            "block-beta\ncolumns 1\nDB\nwide\nD\nA",
        ],
    ),
    (
        r#"<svg id="katana-mermaid-svg-id" width="300" height="220" style="max-width: 300px;" viewBox="13 17 250 220" role="graphics-document document" aria-roledescription="c4"><g><rect x="10" y="157" width="80" height="40"></rect><rect x="110" y="287" width="90" height="45"></rect><rect x="210" y="219" width="70" height="25"></rect><text x="34" y="157">Mobile App</text><text x="144" y="287">Xamarin</text><g transform="translate(42,219)"><text style="font-size: 14px" x="30" y="157">deployment type</text></g></g></svg>"#,
        [
            "C4Deployment\nDeployment_Node(a, \"Device A\")",
            "C4Deployment\nDeployment_Node(b, \"Device B\")",
        ],
    ),
    (
        r##"<svg id="katana-mermaid-svg-id" width="360" height="240" style="max-width: 360px;" viewBox="9 11 360 240" role="graphics-document document" aria-roledescription="c4"><g><rect fill="none" stroke="#AAAAAA" x="20" y="157" width="120" height="80"></rect><rect fill="none" stroke="#AAAAAA" x="180" y="247" width="130" height="95"></rect><text style="font-size: 16px" x="40" y="287">Component A</text><text style="font-size: 12px" x="200" y="319">Component B</text><text style="font-size: 14px" x="40" y="247">Component type</text></g></svg>"##,
        [
            "C4Component\nContainer(a, \"Component A\")",
            "C4Component\nContainer(b, \"Component B\")",
        ],
    ),
];

pub(super) fn assert_malformed_state_helpers() {
    let malformed_state_cases = [
        (
            "missing state geometry",
            assert_state_attributes_preserved("", "0 0 1 1", "1", "translate(0, 0)"),
        ),
        (
            "missing state anchor",
            assert_state_anchor_preserved("<text/>", Some("start")),
        ),
        (
            "added state anchor",
            assert_state_anchor_preserved(r#"<text text-anchor="start"/>"#, None),
        ),
    ];
    for (name, result) in malformed_state_cases {
        assert!(result.is_err(), "{name} should be rejected");
    }
}

pub(super) fn assert_malformed_svg_attributes() -> Result<(), String> {
    let namespaced = synthetic_root_attributes(r#"<svg xmlns:x="urn:test" x:data="value"/>"#)?;
    assert_eq!(namespaced.get("{urn:test}data"), Some(&"value".to_owned()));

    const STYLE_VIEW_BOX: SyntheticViewBox = [0.0, 0.0, 12.0, 13.0];
    let malformed_style = {
        let mut attributes = SyntheticRootAttributes::new();
        attributes.insert("style".into(), "width: 1px;".into());
        resize_synthetic_root_attributes(&mut attributes, STYLE_VIEW_BOX)
    };
    assert!(malformed_style.is_err());

    let mut valid_style = SyntheticRootAttributes::new();
    valid_style.insert("style".into(), "max-width: 12px;".into());
    resize_synthetic_root_attributes(&mut valid_style, STYLE_VIEW_BOX)?;
    assert_eq!(
        valid_style.get("style"),
        Some(&"max-width: 12px;".to_owned())
    );

    assert!(expected_synthetic_root_attributes("<svg/>").is_err());
    assert!(synthetic_root_attributes("<g/>").is_err());
    Ok(())
}

pub(super) fn assert_malformed_svg_geometry() -> Result<(), String> {
    assert!(original_synthetic_svg("return { svg: `<svg>${value}</svg>` };").is_err());
    assert!(vary_synthetic_child_geometry("<svg/>".into()).is_err());
    assert!(parse_view_box("0 0 NaN 1").is_err());
    Ok(())
}
