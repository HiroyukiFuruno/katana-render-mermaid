use super::*;

#[test]
fn runtime_measures_horizontal_svg_arcs_like_a_browser() -> Result<(), String> {
    /* WHY: Chrome 156 の独立観測値を使用し、円弧の三角関数の丸め差を境界ごとに扱う。 */
    const BROWSER_TOP: f64 = -1.1252009388248649e-13;
    const BROWSER_HEIGHT: f32 = 121.67351;
    let rendered = render_mermaid_request(
        fake_mermaid_measuring_horizontal_svg_arcs(),
        "",
        r##"{"source":"C4Container\nContainerDb(db, \"DB\", \"SQL\")","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff","diagramType":"c4"}"##,
    )?;
    let values = rendered
        .strip_prefix("<svg id=\"id\"><text>")
        .and_then(|svg| svg.strip_suffix("</text></svg>"))
        .ok_or("unexpected horizontal arc result")?
        .split(':')
        .map(|value| value.parse::<f64>().map_err(|error| error.to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    let [left, top, width, height] = values.as_slice() else {
        return Err(format!("unexpected horizontal arc bounds: {values:?}"));
    };
    assert_eq!((*left, *width), (0.0, 216.0));
    assert!((*top - BROWSER_TOP).abs() <= BROWSER_TOP.abs());
    assert!(
        (*height as f32)
            .to_bits()
            .abs_diff(BROWSER_HEIGHT.to_bits())
            <= 1
    );
    Ok(())
}

#[test]
fn runtime_measures_vertical_svg_arcs_like_a_browser() {
    let rendered = render_mermaid_request(
        fake_mermaid_measuring_vertical_svg_arcs(),
        "",
        r##"{"source":"C4Context\nSystemQueue(queue, \"Queue\")","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff","diagramType":"c4"}"##,
    );

    let expected = format!(
        "{}:{}:{}:{}",
        f64::from(-9.26887261930837_f64 as f32),
        f64::from(-73.650734_f64 as f32),
        f64::from(243.80661785792515_f64 as f32),
        f64::from(73.650734_f64 as f32),
    );
    assert_rendered_contains(&rendered, &expected);
}

#[test]
fn runtime_measures_repeated_relative_curves_from_each_segment_origin() {
    let rendered = render_mermaid_request(
        fake_mermaid_measuring_repeated_relative_curves(),
        "",
        r##"{"source":"graph TD; A-->B","svgId":"id","theme":"dark","background":"#000","fill":"#111","text":"#fff","stroke":"#fff","arrow":"#fff"}"##,
    );

    assert_rendered_contains(&rendered, "10:10:60:0");
}
