use super::*;

#[test]
fn render_mermaid_uses_explicit_runtime_path() -> TestResult<()> {
    let runtime = fake_mermaid_runtime("resolved");
    std::fs::write(&runtime, fake_mermaid_bundle())?;

    assert!(matches!(
        MermaidRenderOps::render_mermaid_with_runtime_path(
            &block("graph TD; R-->S"),
            &runtime,
            DiagramColorPreset::current()
        ),
        DiagramResult::Ok(svg) if svg.contains("<svg")
    ));
    Ok(())
}

#[test]
fn zenuml_output_rasterizes_to_non_blank_image() -> Result<(), String> {
    let svg = render_zenuml_test_svg()?;
    let image = SvgRasterizeOps::rasterize_svg(&svg, 1.0);
    assert!(
        image.as_ref().is_ok_and(|it| !it.rgba.is_empty()),
        "Rasterization failed: {image:?}"
    );
    assert!(
        image.as_ref().is_ok_and(|img| {
            !img.rgba
                .as_chunks::<4>()
                .0
                .iter()
                .all(|p| p[0] == 255 && p[1] == 255 && p[2] == 255)
        }),
        "Rasterized image is all white"
    );
    Ok(())
}

fn render_zenuml_test_svg() -> Result<String, String> {
    let mermaid = RuntimeAsset::mermaid();
    let mermaid_js = mermaid.materialize_at(mermaid.materialized_path())?;
    let block = DiagramBlock {
        kind: DiagramKind::Mermaid,
        source: "zenuml\ntitle Test\nA.method()".to_string(),
    };
    let DiagramResult::Ok(svg) = MermaidRenderOps::render_mermaid_with_runtime_path(
        &block,
        &mermaid_js,
        DiagramColorPreset::dark(),
    ) else {
        return Err("Mermaid ZenUML render failed".to_string());
    };
    Ok(svg)
}

#[test]
fn render_with_runtime_path_handles_cache_and_runtime_errors() -> TestResult<()> {
    let runtime = fake_mermaid_runtime("cache");
    std::fs::write(&runtime, fake_mermaid_bundle())?;
    let source = format!("graph TD; A{}-->B", std::process::id());

    let first = render_with_current_preset(&source, &runtime);
    assert!(matches!(first, DiagramResult::Ok(svg) if svg.contains("<svg")));

    std::fs::write(&runtime, "globalThis.mermaid = {};")?;
    let second = render_with_current_preset(&source, &runtime);
    assert!(matches!(second, DiagramResult::Err { .. }));

    let invalid_runtime = fake_mermaid_runtime("invalid");
    std::fs::write(&invalid_runtime, "globalThis.mermaid = {};")?;
    let error_source = format!("graph TD; E{}-->F", std::process::id());
    let failed = render_with_current_preset(&error_source, &invalid_runtime);
    assert!(matches!(failed, DiagramResult::Err { error, .. } if !error.is_empty()));
    Ok(())
}

#[test]
fn runtime_path_partitions_svg_cache() -> TestResult<()> {
    let first_runtime = fake_mermaid_runtime("cache-runtime-one");
    let second_runtime = fake_mermaid_runtime("cache-runtime-two");
    std::fs::write(
        &first_runtime,
        fake_mermaid_bundle_with_text("first-runtime"),
    )?;
    std::fs::write(
        &second_runtime,
        fake_mermaid_bundle_with_text("second-runtime"),
    )?;
    let source = format!("graph TD; P{}-->Q", std::process::id());

    let first = render_with_current_preset(&source, &first_runtime);
    let second = render_with_current_preset(&source, &second_runtime);

    assert!(matches!(first, DiagramResult::Ok(svg) if svg.contains("first-runtime")));
    assert!(matches!(second, DiagramResult::Ok(svg) if svg.contains("second-runtime")));
    Ok(())
}

#[test]
fn zenuml_plugin_key_partitions_svg_cache() {
    let runtime = std::path::Path::new("target/kdr-tests/mermaid.min.js");
    let preset = DiagramColorPreset::current();
    let mode = DiagramRuntimeMode::current();
    let source = "zenuml\nA.method()";

    let first = MermaidRenderOps::cache_file_path_with_zenuml_key(
        source,
        runtime,
        preset,
        mode,
        ("0.2.3", "checksum-a"),
    );
    let second = MermaidRenderOps::cache_file_path_with_zenuml_key(
        source,
        runtime,
        preset,
        mode,
        ("0.2.3", "checksum-b"),
    );

    assert_ne!(first, second);
}

#[test]
fn render_reports_missing_and_empty_inputs_without_runtime() {
    let missing = std::path::Path::new("target/kdr-tests/missing-mermaid.min.js");
    assert!(matches!(
        MermaidRenderOps::render_mermaid_with_runtime_path(
            &block("graph TD; A-->B"),
            missing,
            DiagramColorPreset::current()
        ),
        DiagramResult::NotInstalled { .. }
    ));
    assert!(matches!(
        MermaidRenderOps::render_mermaid_with_runtime_path(
            &block(" \n\t"),
            missing,
            DiagramColorPreset::current()
        ),
        DiagramResult::Ok(svg) if svg.is_empty()
    ));
}
