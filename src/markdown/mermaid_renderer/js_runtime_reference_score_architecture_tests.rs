use super::*;

const ARCHITECTURE_SIMPLE_EN_SOURCE: &str = "architecture-beta
    group app(cloud)[KatanA]
    service markdown(server)[Markdown] in app
    service renderer(server)[Renderer] in app
    service svg(database)[SVG cache] in app
    markdown:R -- L:renderer
    renderer:R -- L:svg";

const ARCHITECTURE_SIMPLE_JA_SOURCE: &str = "architecture-beta
    group app(cloud)[KatanA]
    service markdown(server)[Markdown] in app
    service renderer(server)[レンダラー] in app
    service svg(database)[SVGキャッシュ] in app
    markdown:R -- L:renderer
    renderer:R -- L:svg";

#[test]
fn runtime_restores_architecture_service_icons_from_source_types() -> Result<(), String> {
    let rendered = render_mermaid_svg(ARCHITECTURE_SERVICE_ICONS_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::architecture(
        svg,
        &[
            ("db", "Database"),
            ("disk1", "Storage"),
            ("disk2", "Storage"),
            ("server", "Server"),
        ],
        &[
            ("db", "server", 'L', 'R'),
            ("disk1", "server", 'T', 'B'),
            ("disk2", "db", 'T', 'B'),
        ],
        ("api", "API"),
    )?;
    geometry_contract::GeometryContract::icons(svg)?;
    assert_svg_contains(&rendered, r#"rx="20" ry="7.14""#);
    assert_svg_contains(&rendered, "l-4.83,13.22");
    Ok(())
}

#[test]
fn runtime_normalizes_architecture_simple_renderer_coordinates_en() -> Result<(), String> {
    let rendered = render_mermaid_svg(ARCHITECTURE_SIMPLE_EN_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::architecture(
        svg,
        &[
            ("markdown", "Markdown"),
            ("renderer", "Renderer"),
            ("svg", "SVG cache"),
        ],
        &[
            ("markdown", "renderer", 'R', 'L'),
            ("renderer", "svg", 'R', 'L'),
        ],
        ("app", "KatanA"),
    )?;
    Ok(())
}

#[test]
fn runtime_normalizes_architecture_simple_renderer_coordinates_ja() -> Result<(), String> {
    let rendered = render_mermaid_svg(ARCHITECTURE_SIMPLE_JA_SOURCE);
    let svg = rendered.as_ref().map_err(|error| error.to_owned())?;
    geometry_contract::GeometryContract::architecture(
        svg,
        &[
            ("markdown", "Markdown"),
            ("renderer", "レンダラー"),
            ("svg", "SVGキャッシュ"),
        ],
        &[
            ("markdown", "renderer", 'R', 'L'),
            ("renderer", "svg", 'R', 'L'),
        ],
        ("app", "KatanA"),
    )?;
    Ok(())
}

fn assert_svg_contains(rendered: &Result<String, String>, expected: &str) {
    assert!(
        rendered.as_ref().is_ok_and(|svg| svg.contains(expected)),
        "missing {expected:?} in {rendered:?}"
    );
}
