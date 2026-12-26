use super::CacheFingerprintOps;
use crate::markdown::color_preset::DiagramColorPreset;
use crate::renderer::api::RenderThemeMode;

#[path = "fingerprint_test_inputs.rs"]
mod inputs;
use inputs::*;

#[test]
fn render_fingerprint_changes_with_theme_context() {
    let default = CacheFingerprintOps::render(&input(None), "runtime", "checksum");
    let themed = CacheFingerprintOps::render(&input(Some("theme-a")), "runtime", "checksum");

    assert_ne!(default, themed);
}

#[test]
fn render_fingerprint_changes_with_current_theme() {
    let _guard = mode_guard();
    let original = DiagramColorPreset::is_dark_mode();
    DiagramColorPreset::set_dark_mode(false);
    let light = CacheFingerprintOps::render(&input(None), "runtime", "checksum");
    DiagramColorPreset::set_dark_mode(true);
    let dark = CacheFingerprintOps::render(&input(None), "runtime", "checksum");
    DiagramColorPreset::set_dark_mode(original);

    assert_ne!(light, dark);
}

#[test]
fn render_fingerprint_changes_with_render_input_theme() {
    let light = CacheFingerprintOps::render(
        &input_with_theme(Some(theme_snapshot(RenderThemeMode::Light))),
        "runtime",
        "checksum",
    );
    let dark = CacheFingerprintOps::render(
        &input_with_theme(Some(theme_snapshot(RenderThemeMode::Dark))),
        "runtime",
        "checksum",
    );

    assert_ne!(light, dark);
}

#[test]
fn render_input_theme_ignores_global_state_for_fingerprint() {
    let _guard = mode_guard();
    DiagramColorPreset::set_dark_mode(false);
    let light_global = CacheFingerprintOps::render(
        &input_with_theme(Some(theme_snapshot(RenderThemeMode::Light))),
        "runtime",
        "checksum",
    );
    DiagramColorPreset::set_dark_mode(true);
    let dark_global = CacheFingerprintOps::render(
        &input_with_theme(Some(theme_snapshot(RenderThemeMode::Light))),
        "runtime",
        "checksum",
    );

    assert_eq!(light_global, dark_global);
}

#[test]
fn mode_guard_accepts_poisoned_lock() {
    let poison = std::panic::catch_unwind(|| {
        let _guard = mode_guard();
        std::panic::resume_unwind(Box::new("poison mode guard"));
    });

    assert!(poison.is_err());
    let _guard = mode_guard();
}

#[test]
fn render_fingerprint_changes_with_runtime_checksum() {
    let checksum_a = CacheFingerprintOps::render(&input(None), "runtime", "checksum-a");
    let checksum_b = CacheFingerprintOps::render(&input(None), "runtime", "checksum-b");

    assert_ne!(checksum_a, checksum_b);
}

#[test]
fn render_fingerprint_changes_with_vendor_config() {
    let default =
        CacheFingerprintOps::render(&input_with_vendor_config(None), "runtime", "checksum");
    let themed = CacheFingerprintOps::render(
        &input_with_vendor_config(Some("cyborg")),
        "runtime",
        "checksum",
    );

    assert_ne!(default, themed);
}

#[test]
fn render_fingerprint_ignores_plantuml_cache_dir() {
    let _guard = mode_guard();
    let default =
        CacheFingerprintOps::render(&input_with_vendor_config(None), "runtime", "checksum");
    let cache_dir = CacheFingerprintOps::render(
        &input_with_plantuml_cache_dir("/tmp/kdr-plantuml-cache"),
        "runtime",
        "checksum",
    );

    assert_eq!(default, cache_dir);
}
