use super::*;

#[cfg(test)]
mod tests {
    use super::{
        DiagramColorPreset, DiagramRuntimeScript, DiagramV8Runtime, decode_observations,
        render_with_native_font_observations,
    };

    #[test]
    fn native_font_observer_propagates_invalid_mermaid_source() {
        let rendered = render_with_native_font_observations(
            "flowchart LR\n  A --> B",
            DiagramColorPreset::dark(),
        );
        let error = rendered.as_ref().err();
        assert!(
            matches!(&rendered, Ok((svg, observations)) if svg.contains("<svg")
                && serde_json::from_str::<serde_json::Value>(observations).is_ok()),
            "{error:?}"
        );
        let rejected = render_with_native_font_observations(
            "flowchart LR\n  A -->",
            DiagramColorPreset::dark(),
        );
        assert!(rejected.is_err_and(|error| !error.trim().is_empty()));
    }

    #[test]
    fn native_font_observer_rejects_incomplete_v8_envelopes() -> Result<(), String> {
        let envelope = DiagramV8Runtime::render(&[DiagramRuntimeScript::borrowed(
            "font-observer-incomplete-envelope.js",
            r#"JSON.stringify({svg: '<svg/>'});"#,
        )])?;
        let error = decode_observations(&envelope).err();
        assert!(
            error
                .as_deref()
                .is_some_and(|error| error.contains("missing field `xHeightObservations`")),
            "{error:?}"
        );
        Ok(())
    }
}
