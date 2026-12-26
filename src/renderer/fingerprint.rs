use super::api::RenderInput;
use crate::markdown::color_preset::DiagramColorPreset;
use serde_json::Value;
use std::hash::{Hash, Hasher};

pub(super) struct CacheFingerprintOps;

impl CacheFingerprintOps {
    pub(super) fn with_resource(base: String, digest: Option<&str>) -> String {
        let Some(digest) = digest else {
            return base;
        };
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        base.hash(&mut hasher);
        digest.hash(&mut hasher);
        format!("{:016x}", hasher.finish())
    }

    pub(super) fn render(
        input: &RenderInput,
        runtime_version: &str,
        runtime_checksum: &str,
    ) -> String {
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        env!("CARGO_PKG_VERSION").hash(&mut hasher);
        include_str!("../markdown/diagram_runtime/generated/runtime-bundles.sha256")
            .hash(&mut hasher);
        input.kind.hash(&mut hasher);
        input.source.hash(&mut hasher);
        Self::rendering_vendor_config(&input.config.vendor_config).hash(&mut hasher);
        input.context.theme_fingerprint.hash(&mut hasher);
        Self::hash_effective_theme(&mut hasher, input);
        runtime_version.hash(&mut hasher);
        runtime_checksum.hash(&mut hasher);
        format!("{:016x}", hasher.finish())
    }

    fn hash_effective_theme(hasher: &mut impl Hasher, input: &RenderInput) {
        let preset = DiagramColorPreset::for_render_input(input);
        preset.dark_mode.hash(hasher);
        preset.background.hash(hasher);
        preset.text.hash(hasher);
        preset.fill.hash(hasher);
        preset.stroke.hash(hasher);
        preset.arrow.hash(hasher);
        preset.drawio_label_color.hash(hasher);
        preset.mermaid_theme.hash(hasher);
        preset.plantuml_class_bg.hash(hasher);
        preset.plantuml_note_bg.hash(hasher);
        preset.plantuml_note_text.hash(hasher);
        preset.syntax_theme_dark.hash(hasher);
        preset.syntax_theme_light.hash(hasher);
        preset.preview_text.hash(hasher);
        preset.proportional_font_candidates.hash(hasher);
        preset.monospace_font_candidates.hash(hasher);
        preset.emoji_font_candidates.hash(hasher);
        preset.editor_font_size.to_bits().hash(hasher);
    }

    fn rendering_vendor_config(value: &Value) -> String {
        let Value::Object(map) = value else {
            return value.to_string();
        };
        let mut rendering_map = map.clone();
        rendering_map.remove("plantuml_cache_dir");
        rendering_map.remove("plantumlCacheDir");
        if rendering_map.is_empty() {
            return Value::Null.to_string();
        }
        Value::Object(rendering_map).to_string()
    }
}

#[cfg(test)]
#[path = "fingerprint_tests.rs"]
mod tests;
