use super::*;
pub(super) fn verify_font_callbacks(path: &str, envelope: &Value) -> Result<(), String> {
    let callback_count = envelope["fontMeasureCalls"]
        .as_u64()
        .ok_or("font callback count missing")?
        .checked_add(
            envelope["svgFontMetricCalls"]
                .as_u64()
                .ok_or("SVG font callback count missing")?,
        )
        .ok_or("font callback count overflow")?;
    if callback_count == 0 {
        return Err(format!("real font bridge was not called: {path}"));
    }
    Ok(())
}
pub(super) fn verify_actor_text_box_observations(
    path: &str,
    actor_labels: &[&str],
    envelope: &Value,
) -> Result<(), String> {
    let observations = envelope["svgTextBoxObservations"]
        .as_array()
        .ok_or("actor SVG text-box observations missing")?;
    if observations.len() != actor_labels.len() * 2 {
        return Err(format!(
            "actor SVG text-box observation count changed: {path}"
        ));
    }
    for (ordinal, row) in observations.iter().enumerate() {
        verify_actor_text_box_observation(path, ordinal, row, actor_labels)?;
    }
    for label in actor_labels {
        let count = observations
            .iter()
            .filter(|row| row["node"]["text"].as_str() == Some(label))
            .count();
        if count != 2 {
            return Err(format!(
                "actor label measurement count changed for {label}: {path}"
            ));
        }
    }
    Ok(())
}

fn verify_actor_text_box_observation(
    path: &str,
    ordinal: usize,
    row: &Value,
    actor_labels: &[&str],
) -> Result<(), String> {
    let text = row["node"]["text"]
        .as_str()
        .ok_or("actor SVG text-box text missing")?;
    if row["ordinal"].as_u64() != Some(ordinal as u64)
        || !actor_labels.contains(&text)
        || row["node"]["localName"] != "text"
        || row["node"]["parent"]["localName"] != "svg"
        || row["node"]["parent"]["parentTagName"].as_str().is_none()
    {
        return Err(format!("actor SVG text-box input binding changed: {path}"));
    }
    let bounds = ["x", "y", "width", "height"].map(|name| row["bbox"][name].as_f64());
    if bounds
        .into_iter()
        .any(|value| value.is_none_or(|number| !number.is_finite()))
    {
        return Err(format!("actor SVG text-box result is invalid: {path}"));
    }
    Ok(())
}

pub(super) fn verify_svg_font_metric_observation(
    path: &str,
    ordinal: usize,
    observation: &SvgFontMetricObservation,
) -> Result<(), String> {
    if observation.ordinal != ordinal {
        return Err(format!("SVG metric callback ordinal mismatch: {path}"));
    }
    verify_svg_font_metric_arguments(path, &observation.args)?;
    verify_svg_font_metric_values(path, &observation.metrics)
}

fn verify_svg_font_metric_arguments(
    path: &str,
    arguments: &SvgFontMetricArguments,
) -> Result<(), String> {
    let (_, _, size, _, _) = arguments;
    if !size.is_finite() {
        return Err(format!(
            "SVG metric callback contains a non-finite size: {path}"
        ));
    }
    Ok(())
}

fn verify_svg_font_metric_values(path: &str, metrics: &SvgFontMetricResult) -> Result<(), String> {
    if !svg_metric_values(metrics).into_iter().all(f64::is_finite) {
        return Err(format!(
            "SVG metric callback contains non-finite values: {path}"
        ));
    }
    if metrics.advance < 0.0
        || metrics.ascent + metrics.descent < 0.0
        || metrics.layout_ascent.is_some_and(|value| value < 0.0)
    {
        return Err(format!(
            "SVG metric callback contains invalid dimensions: {path}"
        ));
    }
    verify_svg_metric_ink_bounds(path, metrics)
}

fn svg_metric_values(metrics: &SvgFontMetricResult) -> [f64; SVG_METRIC_VALUE_COUNT] {
    [
        metrics.advance,
        metrics.ascent,
        metrics.descent,
        metrics.layout_ascent.unwrap_or(0.0),
        metrics.ink_left.unwrap_or(0.0),
        metrics.ink_top.unwrap_or(0.0),
        metrics.ink_right.unwrap_or(0.0),
        metrics.ink_bottom.unwrap_or(0.0),
    ]
}

fn verify_svg_metric_ink_bounds(path: &str, metrics: &SvgFontMetricResult) -> Result<(), String> {
    let bounds = [
        metrics.ink_left,
        metrics.ink_top,
        metrics.ink_right,
        metrics.ink_bottom,
    ];
    let present = bounds.iter().filter(|value| value.is_some()).count();
    if present != 0 && present != bounds.len() {
        return Err(format!("SVG metric ink bounds are incomplete: {path}"));
    }
    if let [Some(left), Some(top), Some(right), Some(bottom)] = bounds
        && (left > right || top > bottom)
    {
        return Err(format!("SVG metric ink bounds are reversed: {path}"));
    }
    Ok(())
}

pub(super) fn deserialize_finite_optional<'de, D>(deserializer: D) -> Result<Option<f64>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = <f64 as serde::Deserialize>::deserialize(deserializer)?;
    if value.is_finite() {
        Ok(Some(value))
    } else {
        Err(serde::de::Error::custom("metric value is not finite"))
    }
}
