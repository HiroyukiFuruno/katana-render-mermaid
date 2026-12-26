use super::*;

pub(super) fn synthetic_svg_body(svg: &str) -> Result<&str, String> {
    let open = svg.find("<svg").ok_or("missing svg root")?;
    let start = open + svg[open..].find('>').ok_or("missing root end")? + 1;
    let end = svg.rfind("</svg>").ok_or("missing svg close")?;
    svg.get(start..end).ok_or("invalid SVG body range".into())
}

pub(super) fn synthetic_root_attributes(svg: &str) -> Result<SyntheticRootAttributes, String> {
    let document =
        crate::resvg::usvg::roxmltree::Document::parse(svg).map_err(|error| error.to_string())?;
    let root = document.root_element();
    if root.tag_name().name() != "svg"
        || root
            .tag_name()
            .namespace()
            .is_some_and(|namespace| namespace != "http://www.w3.org/2000/svg")
    {
        return Err("root must be SVG".into());
    }
    Ok(root
        .attributes()
        .map(|attribute| {
            let name = attribute.namespace().map_or_else(
                || attribute.name().to_owned(),
                |namespace| format!("{{{namespace}}}{}", attribute.name()),
            );
            (name, attribute.value().to_owned())
        })
        .collect())
}

pub(super) fn expected_synthetic_root_attributes(
    raw: &str,
) -> Result<SyntheticRootAttributes, String> {
    let mut attributes = synthetic_root_attributes(raw)?;
    let input = parse_view_box(attributes.get("viewBox").ok_or("missing input viewBox")?)?;
    let (expected, resize) = expected_synthetic_view_box(raw, input)?;
    if expected != input {
        attributes.insert(
            "viewBox".into(),
            expected.map(format_synthetic_number).join(" "),
        );
    }
    if resize {
        resize_synthetic_root_attributes(&mut attributes, expected)?;
    }
    Ok(attributes)
}

pub(super) fn expected_synthetic_view_box(
    raw: &str,
    input: SyntheticViewBox,
) -> Result<(SyntheticViewBox, bool), String> {
    let role = svg_attribute_value(raw, "aria-roledescription").ok_or("missing diagram role")?;
    let negative = (input[0] - NORMALIZED_ORIGIN).abs() < ORIGIN_MATCH_EPSILON
        && (input[1] - NORMALIZED_ORIGIN).abs() < ORIGIN_MATCH_EPSILON;
    match (role, negative) {
        ("requirement", true) => Ok((
            [
                0.0,
                0.0,
                rounded_synthetic_number(input[VIEW_BOX_WIDTH] + input[0]),
                rounded_synthetic_number(input[VIEW_BOX_HEIGHT] + input[1]),
            ],
            true,
        )),
        _ => Ok((input, false)),
    }
}
