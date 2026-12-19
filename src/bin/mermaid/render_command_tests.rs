use super::{DiagramInputFormat, RenderArgs, render};
use katana_render_mermaid::markdown::mermaid_renderer::MermaidBinaryOps;
use std::fs;
use std::path::Path;

fn render_args(root: &Path, attested: bool) -> anyhow::Result<RenderArgs> {
    let runtime = MermaidBinaryOps::resolve_mermaid_js().map_err(anyhow::Error::msg)?;
    Ok(RenderArgs {
        input: root.join("source.mmd"),
        input_format: DiagramInputFormat::DiagramSource,
        output: Some(root.join("output.svg")),
        runtime: Some(fs::canonicalize(runtime)?),
        render_attestation: attested.then(|| root.join("receipt.json")),
        attempt_token: attested.then(|| "render-contract".to_owned()),
    })
}

#[test]
fn direct_render_keeps_raw_input_and_binds_the_receipt_only_when_requested() -> anyhow::Result<()> {
    for attested in [false, true] {
        let dir = tempfile::tempdir()?;
        let root = fs::canonicalize(dir.path())?;
        let args = render_args(&root, attested)?;
        let source = format!(
            "graph TD\nA[RawInput]-->B\n%% {}-{attested}",
            std::process::id()
        );
        fs::write(&args.input, &source)?;
        render(args)?;
        assert!(fs::read_to_string(root.join("output.svg"))?.contains("RawInput"));
        let receipt = root.join("receipt.json");
        assert_eq!(receipt.exists(), attested);
        if attested {
            let value: serde_json::Value = serde_json::from_slice(&fs::read(receipt)?)?;
            assert_eq!(value["inputFormat"], "diagram-source");
            assert_eq!(value["actualRenderInput"]["source"], source);
        }
    }
    Ok(())
}

#[test]
fn unreadable_input_and_invalid_attestation_stop_before_rendering() -> anyhow::Result<()> {
    let dir = tempfile::tempdir()?;
    let root = fs::canonicalize(dir.path())?;
    let mut args = render_args(&root, true)?;
    let missing = render(render_args(&root, true)?).unwrap_err();
    assert!(missing.to_string().contains("failed to read"));
    fs::write(&args.input, "graph TD\nA-->B")?;
    args.attempt_token = Some(String::new());
    let invalid = render(args).unwrap_err();
    assert!(
        invalid
            .to_string()
            .contains("invalid attestation attempt token")
    );
    assert!(!root.join("output.svg").exists());
    assert!(!root.join("receipt.json").exists());
    Ok(())
}

#[test]
fn failed_render_never_emits_a_success_receipt() -> anyhow::Result<()> {
    let dir = tempfile::tempdir()?;
    let root = fs::canonicalize(dir.path())?;
    let args = render_args(&root, true)?;
    fs::write(&args.input, "graph TD\nA[unterminated")?;
    assert!(render(args).is_err());
    assert!(root.join("receipt.artifacts/render-input.json").is_file());
    assert!(!root.join("output.svg").exists());
    assert!(!root.join("receipt.json").exists());
    Ok(())
}
