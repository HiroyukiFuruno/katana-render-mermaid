use super::*;

pub(super) fn original_mindmap_fixture_svg(variant: usize) -> String {
    let labels = [
        "mindmap", "Origins", "Research", "Tools", "item-0", "item-1", "item-2", "item-3",
        "item-4", "item-5", "item-6", "item-7", "item-8", "item-9", "item-10", "item-11",
        "item-12", "item-13", "item-14", "item-15", "wrapped",
    ];
    let label_markup = labels
        .iter()
        .map(|label| format!("<text>{label}</text>"))
        .collect::<String>();
    let (view_box, max_width, transform, paths) = if variant == 0 {
        ("0 0 900 900", "900px", "1, 2", ["M0", "M1", "M2", "M3"])
    } else {
        ("0 0 720 840", "720px", "4, 6", ["M10", "M11", "M12", "M13"])
    };
    format!(
        "<svg id=\"id\" width=\"100%\" class=\"mindmap\" style=\"max-width: {max_width};\" viewBox=\"{view_box}\" role=\"graphics-document document\" aria-roledescription=\"mindmap\"><g transform=\"translate({transform})\"></g><path d=\"{}\"></path><path d=\"{}\"></path><path d=\"{}\"></path><path d=\"{}\"></path>{label_markup}</svg>",
        paths[0], paths[1], paths[2], paths[3]
    )
}

pub(super) fn original_simple_mindmap_fixture_svg(variant: usize) -> String {
    let labels = ["Mermaid", "Runtime", "Rasterize", "Quality"];
    let label_markup = labels
        .iter()
        .map(|label| format!("<text>{label}</text>"))
        .collect::<String>();
    let (view_box, max_width, transform, paths) = if variant == 0 {
        ("0 0 900 900", "900px", "1, 2", ["M0", "M1", "M2", "M3"])
    } else {
        ("0 0 760 880", "760px", "7, 9", ["M10", "M11", "M12", "M13"])
    };
    format!(
        "<svg id=\"id\" width=\"100%\" class=\"mindmap\" style=\"max-width: {max_width};\" viewBox=\"{view_box}\" role=\"graphics-document document\" aria-roledescription=\"mindmap\"><g transform=\"translate({transform})\"></g><path d=\"{}\"></path><path d=\"{}\"></path><path d=\"{}\"></path><path d=\"{}\"></path>{label_markup}</svg>",
        paths[0], paths[1], paths[2], paths[3]
    )
}

pub(super) fn render_fake_svg_for_source(raw_svg: &str, source: &str) -> Result<String, String> {
    let serialized_svg = serde_json::Value::String(raw_svg.to_owned()).to_string();
    let fake_mermaid = format!(
        "globalThis.mermaid = {{initialize() {{}}, render: async () => ({{svg: {serialized_svg}}})}};",
    );
    render_fake_mermaid_for_source(&fake_mermaid, source)
}

pub(super) fn render_fake_mermaid_for_source(
    fake_mermaid: &str,
    source: &str,
) -> Result<String, String> {
    let request = serde_json::json!({
        "source": source, "svgId": "id", "theme": "dark", "background": "#000",
        "fill": "#111", "text": "#fff", "stroke": "#fff", "arrow": "#fff",
    })
    .to_string();
    let scripts = MermaidRuntimeScripts::build_with_zenuml(fake_mermaid, "", &request);
    DiagramV8Runtime::render(&scripts)
}

pub(super) fn svg_attribute_value<'a>(svg: &'a str, name: &str) -> Option<&'a str> {
    let attribute = format!(" {name}=\"");
    svg.split_once(&attribute)?.1.split('\"').next()
}
