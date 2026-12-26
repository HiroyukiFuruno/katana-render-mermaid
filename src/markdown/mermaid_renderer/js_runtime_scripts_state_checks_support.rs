use super::*;

pub(super) fn assert_state_case(
    view_box: &str,
    max_width: &str,
    transform: &str,
    text_anchor: Option<&str>,
) -> Result<(), String> {
    let anchor = match text_anchor {
        Some(value) => format!(r#" text-anchor="{value}""#),
        None => String::new(),
    };
    let raw_svg = format!(
        r#"<svg id="id" width="100%" style="max-width: {max_width};" viewBox="{view_box}" role="graphics-document document" aria-roledescription="stateDiagram"><g class="node statediagram-state "><g class="label" style="" transform="{transform}"><text y="-10.1" style=""{anchor}><tspan x="0">Pending</tspan></text></g></g></svg>"#
    );
    let rendered = render_fake_svg_for_source(&raw_svg, "stateDiagram-v2\n[*] --> Pending")?;
    assert_state_attributes_preserved(&rendered, view_box, max_width, transform)?;
    assert_state_anchor_preserved(&rendered, text_anchor)
}

pub(super) fn assert_state_attributes_preserved(
    rendered: &str,
    view_box: &str,
    max_width: &str,
    transform: &str,
) -> Result<(), String> {
    for expected in [
        format!(r#"style="max-width: {max_width};""#),
        format!(r#"viewBox="{view_box}""#),
        format!(r#"transform="{transform}""#),
    ] {
        if !rendered.contains(&expected) {
            return Err(format!("state geometry was not preserved: {expected}"));
        }
    }
    Ok(())
}

pub(super) fn assert_state_anchor_preserved(
    rendered: &str,
    text_anchor: Option<&str>,
) -> Result<(), String> {
    match text_anchor {
        Some(value) if rendered.contains(&format!(r#"text-anchor="{value}""#)) => Ok(()),
        Some(value) => Err(format!("state text anchor was not preserved: {value}")),
        None if !rendered.contains("text-anchor=") => Ok(()),
        None => Err("state text anchor was added".to_owned()),
    }
}
