use super::*;

pub(super) fn resize_synthetic_root_attributes(
    attributes: &mut SyntheticRootAttributes,
    view_box: SyntheticViewBox,
) -> Result<(), String> {
    let width = view_box[VIEW_BOX_WIDTH].ceil().max(1.0).to_string();
    attributes.insert("width".into(), width.clone());
    attributes.insert(
        "height".into(),
        view_box[VIEW_BOX_HEIGHT].ceil().max(1.0).to_string(),
    );
    if let Some(style) = attributes.get_mut("style") {
        if !style.starts_with("max-width: ") || style.matches(';').count() != 1 {
            return Err("fixture style is not an isolated max-width property".into());
        }
        *style = format!("max-width: {width}px;");
    }
    Ok(())
}

pub(super) fn original_synthetic_svg(fake: &str) -> Result<String, String> {
    let raw = fake
        .split_once("return { svg: `")
        .ok_or("original fixture has no SVG template")?
        .1;
    let raw = raw
        .split_once("` };")
        .ok_or("original SVG template end missing")?
        .0
        .replace("${id}", "id");
    if raw.contains("${") {
        return Err("original fixture has an unsupported interpolation".into());
    }
    Ok(raw)
}

pub(super) fn vary_synthetic_geometry(raw: &str) -> Result<String, String> {
    let view_box = svg_attribute_value(raw, "viewBox").ok_or("missing input viewBox")?;
    let mut values = parse_view_box(view_box)?;
    values[VIEW_BOX_WIDTH] += SYNTHETIC_VARIANT_WIDTH;
    values[VIEW_BOX_HEIGHT] += SYNTHETIC_VARIANT_HEIGHT;
    let changed = raw.replacen(
        &format!("viewBox=\"{view_box}\""),
        &format!(
            "viewBox=\"{}\"",
            values.map(format_synthetic_number).join(" ")
        ),
        1,
    );
    vary_synthetic_child_geometry(changed)
}

pub(super) fn vary_synthetic_child_geometry(raw: String) -> Result<String, String> {
    if let Some(transform) = svg_attribute_value(&raw, "transform") {
        return vary_synthetic_translate(&raw, transform);
    }
    if let Some(x) = svg_attribute_value(&raw, "x") {
        return vary_synthetic_x(&raw, x);
    }
    if !raw.contains("<g>") {
        return Err("fixture has no mutable child geometry".into());
    }
    Ok(raw.replacen(
        "<g>",
        &format!("<g transform=\"translate({SYNTHETIC_VARIANT_X}, {SYNTHETIC_VARIANT_Y})\">"),
        1,
    ))
}

pub(super) fn vary_synthetic_translate(raw: &str, transform: &str) -> Result<String, String> {
    let origin = parse_synthetic_translate(transform)?;
    let changed = format!(
        "translate({}, {})",
        format_synthetic_number(origin[0] + SYNTHETIC_VARIANT_X),
        format_synthetic_number(origin[1] + SYNTHETIC_VARIANT_Y)
    );
    Ok(raw.replacen(
        &format!("transform=\"{transform}\""),
        &format!("transform=\"{changed}\""),
        1,
    ))
}

pub(super) fn vary_synthetic_x(raw: &str, x: &str) -> Result<String, String> {
    let value = x.parse::<f64>().map_err(|error| error.to_string())?;
    Ok(raw.replacen(
        &format!(" x=\"{x}\""),
        &format!(
            " x=\"{}\"",
            format_synthetic_number(value + SYNTHETIC_VARIANT_X)
        ),
        1,
    ))
}

pub(super) fn parse_synthetic_translate(value: &str) -> Result<[f64; 2], String> {
    let numbers = value
        .strip_prefix("translate(")
        .and_then(|value| value.strip_suffix(')'))
        .ok_or("expected translate transform")?
        .split(',')
        .map(|value| {
            value
                .trim()
                .parse::<f64>()
                .map_err(|error| error.to_string())
        })
        .collect::<Result<Vec<_>, _>>()?;
    numbers
        .try_into()
        .map_err(|_| "expected two translate components".into())
}

pub(super) fn parse_view_box(value: &str) -> Result<SyntheticViewBox, String> {
    let values = value
        .split_whitespace()
        .map(|value| value.parse::<f64>().map_err(|error| error.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    if !values.iter().all(|value| value.is_finite()) {
        return Err("non-finite viewBox".into());
    }
    values
        .try_into()
        .map_err(|_| "expected four viewBox components".into())
}

pub(super) fn rounded_synthetic_number(value: f64) -> f64 {
    (value * SVG_NUMBER_PRECISION).round() / SVG_NUMBER_PRECISION
}

pub(super) fn format_synthetic_number(value: f64) -> String {
    rounded_synthetic_number(value).to_string()
}
