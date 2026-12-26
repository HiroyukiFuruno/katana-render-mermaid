#[path = "js_runtime_scripts_svg_raw_metrics_tests_helpers.rs"]
mod helpers;
use helpers::*;

use super::render_svg_fixture;

#[test]
fn drawio_text_width_uses_native_bridge_without_changing_mermaid_gate() -> Result<(), String> {
    let rendered = render_svg_fixture(DRAWIO_METRIC_BRIDGE_FIXTURE)?;
    assert!(
        rendered.contains(r#"data-drawio-width="true""#),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn real_svg_bridge_accepts_finite_zero_without_changing_css_boundary() -> Result<(), String> {
    let rendered = render_svg_fixture(
        r##"
globalThis.mermaid = {
  initialize() {},
  render: async () => {
    globalThis.__katanaMermaidDiagramType = 'classdiagram';
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.style.setProperty('font-size', '0px');
    text.textContent = 'DB';
    const metrics = globalThis.__katanaMeasureSvgTextMetrics('DB', 'Noto Sans', 0, 400, false);
    const box = text.getBBox();
    const zero = [metrics.advance, metrics.ascent, metrics.descent].every(value => value === 0);
    const css = globalThis.__katanaMeasureText('DB', 'Noto Sans', 0, 400, false) === undefined;
    const geometry = box.width === 1 && box.height === 12 && text.getComputedTextLength() === 1;
    return { svg: '<svg data-zero-contract="' + [zero, css, geometry].join(',') + '"></svg>' };
  }
};
"##,
    )?;
    assert!(
        rendered.contains(r##"data-zero-contract="true,true,true"##),
        "{rendered}"
    );
    Ok(())
}

#[test]
fn svg_combined_raw_metrics_require_default_advance_properties_on_every_run() -> Result<(), String>
{
    let rendered = render_svg_fixture(SVG_COMBINED_DEFAULTS_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-all-run-defaults="true"##),
        "{rendered}"
    );
    Ok(())
}

#[cfg(target_os = "macos")]
#[test]
fn macos_svg_primary_strut_keeps_browser_linebox_for_fallback_cjk() -> Result<(), String> {
    let rendered = render_svg_fixture(SVG_PRIMARY_FONT_STRUT_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-font-primary-strut="true" data-font-primary-widths="true""##),
        "native SVG primary-strut measurement: {rendered}"
    );
    Ok(())
}

#[cfg(target_os = "macos")]
#[test]
fn macos_svg_glyph_overhang_matches_chromium_after_advance_cache_hit() -> Result<(), String> {
    let rendered = render_svg_fixture(CHROMIUM_INK_CACHE_FIXTURE)?;
    assert!(
        rendered.contains(r##"data-chromium-ink="true""##),
        "native SVG ink bounds differ from measured Chromium geometry: {rendered}"
    );
    Ok(())
}

pub(super) fn svg_fixture_with_independent_raw_advances(
    fixture: &str,
    runs: &[(&str, u16)],
) -> Result<String, String> {
    use crate::markdown::svg_rasterize::SvgRasterizeOps;

    let advances = runs
        .iter()
        .map(|(text, weight)| {
            SvgRasterizeOps::measure_svg_text_metrics(
                text,
                "trebuchet ms, verdana, arial, sans-serif",
                SVG_RUN_DEFAULT_FONT_SIZE_PX,
                *weight,
                false,
            )
            .map(|metrics| metrics.advance)
            .map_err(|error| format!("independent Rust SVG run failed: {error:?}"))
        })
        .collect::<Result<Vec<_>, _>>()?;
    let json = serde_json::to_string(&advances).map_err(|error| error.to_string())?;
    Ok(fixture.replace("__KATANA_RUST_RAW_SVG_ADVANCES__", &json))
}
