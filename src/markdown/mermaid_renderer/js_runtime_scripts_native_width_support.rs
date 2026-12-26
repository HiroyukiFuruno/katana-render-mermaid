use super::*;

const C4_NATIVE_WIDTH_PROBE: &str = r#"
globalThis.__katanaMermaidDiagramType = 'c4';
const calls = [];
const svgMeasure = globalThis.__katanaMeasureSvgTextMetrics;
const cssMeasure = globalThis.__katanaMeasureText;
globalThis.__katanaMeasureSvgTextMetrics = (...args) => {
  const metrics = svgMeasure(...args);
  calls.push({kind: 'svg', args, metrics});
  return metrics;
};
globalThis.__katanaMeasureText = (...args) => {
  const width = cssMeasure(...args);
  calls.push({kind: 'css', args, width});
  return width;
};
const rows = CASES.map(([text, family, size]) => {
  const firstCall = calls.length;
  const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
  tspan.style.setProperty('font-family', family);
  tspan.style.setProperty('font-size', `${size}px`);
  tspan.style.setProperty('font-weight', '400');
  tspan.style.setProperty('font-style', 'normal');
  tspan.textContent = text;
  const width = tspan.getComputedTextLength();
  const cssWidth = globalThis.__katanaMeasureText(text, family, size, 400, false);
  return {width, cssWidth, calls: calls.slice(firstCall)};
});
JSON.stringify(rows);
"#;

const C4_NATIVE_WIDTH_FRACTIONAL_WITNESS: &str = r#"
globalThis.__katanaMermaidDiagramType = 'c4';
const witnessAdvance = 17.0001;
const originalMeasure = globalThis.__katanaMeasureSvgTextMetrics;
let calls = 0;
globalThis.__katanaMeasureSvgTextMetrics = (...args) => {
  const metrics = originalMeasure(...args);
  calls++;
  return {
    ...metrics,
    advance: witnessAdvance,
    inkRight: Math.min(metrics.inkRight ?? witnessAdvance, witnessAdvance),
  };
};
const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
tspan.style.setProperty('font-family', 'sans-serif');
tspan.style.setProperty('font-size', '12px');
tspan.style.setProperty('font-weight', '400');
tspan.style.setProperty('font-style', 'normal');
tspan.textContent = 'C4 raw advance witness';
const width = tspan.getComputedTextLength();
JSON.stringify({rawAdvance: witnessAdvance, width, calls});
"#;

pub(super) fn assert_c4_native_width_contract(cases: &[(&str, &str, f32)]) -> Result<bool, String> {
    let probe = c4_native_width_probe(cases);
    let scripts = [
        DiagramRuntimeScript::borrowed("mermaid-runtime.min.js", super::super::MERMAID_RUNTIME),
        DiagramRuntimeScript::owned("c4-native-width-contract.js", probe),
    ];
    SvgRasterizeOps::with_html_font_render_scope(|| {
        let rendered = DiagramV8Runtime::render(&scripts)?;
        let rows: Vec<serde_json::Value> = decode_c4_native_width_response(&rendered)?;
        assert_c4_native_width_rows(cases, &rows)
    })
}

pub(super) fn assert_c4_native_width_fractional_witness() -> Result<(), String> {
    let scripts = [
        DiagramRuntimeScript::borrowed("mermaid-runtime.min.js", super::super::MERMAID_RUNTIME),
        DiagramRuntimeScript::borrowed(
            "c4-native-width-fractional-witness.js",
            C4_NATIVE_WIDTH_FRACTIONAL_WITNESS,
        ),
    ];
    SvgRasterizeOps::with_html_font_render_scope(|| {
        let rendered = DiagramV8Runtime::render(&scripts)?;
        let witness: serde_json::Value = decode_c4_native_width_response(&rendered)?;
        const FRACTIONAL_ADVANCE: f64 = 17.0001;
        let raw_advance = FRACTIONAL_ADVANCE;
        let expected = (raw_advance * CSS_SUBPIXELS).ceil() / CSS_SUBPIXELS;
        assert_ne!(raw_advance, expected);
        assert_eq!(witness["rawAdvance"].as_f64(), Some(raw_advance));
        assert_eq!(witness["width"].as_f64(), Some(expected));
        assert_eq!(witness["calls"].as_u64(), Some(1));
        Ok(())
    })
}

pub(super) fn decode_c4_native_width_response<T: serde::de::DeserializeOwned>(
    response: &str,
) -> Result<T, String> {
    serde_json::from_str(response).map_err(|error| error.to_string())
}

pub(super) fn c4_native_width_probe(cases: &[(&str, &str, f32)]) -> String {
    let cases = serde_json::json!(cases).to_string();
    C4_NATIVE_WIDTH_PROBE.replace("CASES", &cases)
}

pub(super) fn c4_native_f32(value: &serde_json::Value) -> Result<f32, String> {
    /* WHY: SVG APIのf32契約で厳密比較し、JSON復元差を許容誤差へ置き換えない。 */
    let decoded = value
        .as_f64()
        .filter(|value| value.is_finite())
        .ok_or("finite SVG number missing")?;
    let native = decoded as f32;
    native
        .is_finite()
        .then_some(native)
        .ok_or_else(|| "SVG number exceeds f32 range".into())
}
