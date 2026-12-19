use super::RuntimePathResolver;
use crate::renderer::{DiagramKind, MermaidRenderer, RenderError};
use crate::renderer::{RenderConfig, RenderContext, RenderInput, RenderPolicy, Renderer};
use std::path::PathBuf;

#[test]
fn explicit_runtime_path_wins_at_surface_boundary() -> Result<(), Box<dyn std::error::Error>> {
    let path = PathBuf::from("/tmp/runtime.js");
    assert_eq!(
        RuntimePathResolver::resolve(DiagramKind::Mermaid, Some(path.clone()))?,
        path
    );
    Ok(())
}

#[test]
fn explicit_runtime_file_is_selected_for_renderer() -> Result<(), Box<dyn std::error::Error>> {
    let directory = tempfile::tempdir()?;
    let path = directory.path().join("runtime.js");
    std::fs::write(&path, b"fixture runtime")?;
    let (resolved, _renderer) =
        RuntimePathResolver::resolve_renderer(DiagramKind::Mermaid, Some(path.clone()), None)?;
    assert_eq!(resolved, path);
    Ok(())
}

#[test]
fn bundled_runtime_is_selected_without_override() -> Result<(), Box<dyn std::error::Error>> {
    const CHILD: &str = "MERMAID_RUNTIME_PATH_BUNDLED_CHILD";
    const NAME: &str =
        "renderer::runtime_path::tests::bundled_runtime_is_selected_without_override";
    if std::env::var_os(CHILD).is_some() {
        let (resolved, _renderer) =
            RuntimePathResolver::resolve_renderer(DiagramKind::Mermaid, None, None)?;
        assert!(resolved.is_file());
        assert_eq!(
            RuntimePathResolver::resolve(DiagramKind::Mermaid, None)?,
            resolved
        );
        println!("bundled-runtime-marker");
        return Ok(());
    }
    let output = std::process::Command::new(std::env::current_exe()?)
        .args(["--exact", NAME, "--nocapture"])
        .env(CHILD, "1")
        .env_remove("MERMAID_JS")
        .output()?;
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(String::from_utf8_lossy(&output.stdout).contains("bundled-runtime-marker"));
    Ok(())
}

#[test]
fn unsupported_kind_is_rejected_before_runtime_resolution() {
    let result = RuntimePathResolver::resolve_renderer(
        DiagramKind::PlantUml,
        Some(PathBuf::from("missing.jar")),
        None,
    );
    assert!(matches!(result, Err(RenderError::UnsupportedKind)));
    assert!(matches!(
        RuntimePathResolver::resolve(DiagramKind::PlantUml, None),
        Err(RenderError::UnsupportedKind)
    ));
}

#[test]
fn bundled_missing_path_uses_the_packaged_resource() -> Result<(), Box<dyn std::error::Error>> {
    let directory = tempfile::tempdir()?;
    let missing = directory.path().join("missing-runtime.js");
    let renderer = MermaidRenderer::with_bundled_runtime_path(missing.clone());
    let output = renderer.render(&renderer_input("graph TD\nA-->B"))?;
    assert!(output.svg.contains("<svg"));
    assert!(output.diagnostics.errors.is_empty());
    assert!(!missing.exists());
    Ok(())
}

#[test]
fn external_missing_path_reports_not_installed() -> Result<(), Box<dyn std::error::Error>> {
    let directory = tempfile::tempdir()?;
    let missing = directory.path().join("missing-runtime.js");
    let (_, renderer) =
        RuntimePathResolver::resolve_renderer(DiagramKind::Mermaid, Some(missing.clone()), None)?;
    assert!(matches!(
        renderer.render(&renderer_input("graph TD\nA-->B")),
        Err(RenderError::NotInstalled { kind, install_path, .. })
            if kind == "Mermaid" && install_path == missing
    ));
    Ok(())
}

#[test]
fn malformed_external_bundle_reports_a_read_error() -> Result<(), Box<dyn std::error::Error>> {
    let directory = tempfile::tempdir()?;
    let path = directory.path().join("mermaid.js");
    std::fs::write(&path, [0xff])?;
    let (_, renderer) =
        RuntimePathResolver::resolve_renderer(DiagramKind::Mermaid, Some(path), None)?;
    assert!(matches!(
        renderer.render(&renderer_input("graph TD\nA-->B")),
        Err(RenderError::Runtime(message))
            if message.starts_with("Failed to read Mermaid.js bundle:")
    ));
    Ok(())
}

#[test]
fn empty_mermaid_js_override_is_rejected_in_an_isolated_process()
-> Result<(), Box<dyn std::error::Error>> {
    const CHILD: &str = "MERMAID_RUNTIME_PATH_EMPTY_CHILD";
    const NAME: &str = "renderer::runtime_path::tests::empty_mermaid_js_override_is_rejected_in_an_isolated_process";
    if std::env::var_os(CHILD).is_some() {
        assert!(matches!(
            RuntimePathResolver::resolve(DiagramKind::Mermaid, None),
            Err(RenderError::RuntimeResolution(message)) if message == "MERMAID_JS is empty"
        ));
        println!("empty-mermaid-js-marker");
        return Ok(());
    }
    let output = std::process::Command::new(std::env::current_exe()?)
        .args(["--exact", NAME, "--nocapture"])
        .env(CHILD, "1")
        .env("MERMAID_JS", "")
        .output()?;
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(String::from_utf8_lossy(&output.stdout).contains("empty-mermaid-js-marker"));
    Ok(())
}

fn renderer_input(source: &str) -> RenderInput {
    RenderInput {
        kind: DiagramKind::Mermaid,
        source: source.to_owned(),
        config: RenderConfig::default(),
        policy: RenderPolicy::default(),
        context: RenderContext::default(),
    }
}
