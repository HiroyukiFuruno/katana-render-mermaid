use super::{Fixture, unit_output};
use crate::{
    Cli, Command, DiagramInputFormat, MermaidCommand, RenderArgs, prepare_source, render,
    render_input,
};
use clap::Parser;
use std::fs;
use std::path::PathBuf;

#[test]
fn completed_classic_capture_binds_receipt_scope_to_evaluation() -> anyhow::Result<()> {
    let source = "graph TD";
    let fixture = Fixture::new(source)?;
    let (mut attestation, input) = fixture.begin_with_captured_input(source)?;
    let output =
        attestation.capture_render(source, &mut || super::capture_classic_events(source))?;
    attestation.complete(&input, &output)?;
    let receipt: serde_json::Value = serde_json::from_slice(&fs::read(fixture.receipt)?)?;
    assert!(receipt["artifacts"]["classicCapture"].is_object());
    assert!(
        receipt["scope"]
            .as_str()
            .is_some_and(|s| s.contains("classic program evaluation"))
    );
    assert_eq!(receipt["accepted"], false);
    Ok(())
}

#[test]
fn attestation_cli_flags_require_output_and_attempt_token() {
    let args = [
        "krr",
        "mermaid",
        "render",
        "--input",
        "in.mmd",
        "--render-attestation",
        "out.json",
    ];
    assert!(Cli::try_parse_from(args).is_err());
    assert!(
        Cli::try_parse_from([
            "krr",
            "mermaid",
            "render",
            "--input",
            "in.mmd",
            "--attempt-token",
            "token"
        ])
        .is_err()
    );
}

#[test]
fn fixture_tempdirs_are_unique_and_raii_cleaned() -> anyhow::Result<()> {
    let first = Fixture::new("first")?;
    let first_root = first.root.clone();
    let second = Fixture::new("second")?;
    let second_root = second.root.clone();

    assert_ne!(first_root, second_root);
    assert!(first_root.is_dir());
    assert!(second_root.is_dir());

    drop(first);
    assert!(!first_root.exists());
    assert!(second_root.is_dir());

    drop(second);
    assert!(!second_root.exists());
    Ok(())
}

fn render_options(cli: Cli) -> anyhow::Result<RenderArgs> {
    match cli.command {
        Command::Mermaid {
            command: MermaidCommand::Render(args),
        } => Ok(args),
    }
}

#[test]
fn parses_raw_attestation_flags() -> anyhow::Result<()> {
    let options = render_options(Cli::try_parse_from([
        "krr",
        "mermaid",
        "render",
        "--input",
        "in.mmd",
        "--output",
        "out.svg",
        "--input-format",
        "diagram-source",
        "--render-attestation",
        "out.json",
        "--attempt-token",
        "abc-123",
    ])?)?;
    assert_eq!(options.input_format, DiagramInputFormat::DiagramSource);
    assert_eq!(options.render_attestation, Some(PathBuf::from("out.json")));
    assert_eq!(options.attempt_token.as_deref(), Some("abc-123"));
    Ok(())
}

#[test]
fn keeps_default_auto_without_attestation() -> anyhow::Result<()> {
    let options = render_options(Cli::try_parse_from([
        "krr", "mermaid", "render", "--input", "in.md",
    ])?)?;
    assert_eq!(options.input_format, DiagramInputFormat::Auto);
    assert!(options.render_attestation.is_none() && options.attempt_token.is_none());
    Ok(())
}

#[test]
fn raw_source_preserves_whitespace_crlf_and_embedded_fences() {
    for source in [
        "\n classDiagram\n\n  class 動物  \n",
        "zenuml\r\nA.method()\r\n",
        "```mermaid\ngraph TD; A\n```\n",
    ] {
        assert_eq!(
            prepare_source(source.into(), DiagramInputFormat::DiagramSource).as_bytes(),
            source.as_bytes()
        );
    }
    let markdown = "```mermaid\r\ngraph TD; A\r\n```\r\n";
    assert_eq!(
        prepare_source(markdown.into(), DiagramInputFormat::Auto),
        "graph TD; A"
    );
}

#[test]
fn observed_auto_parser_source_diff_is_kept_in_attestation() -> anyhow::Result<()> {
    let markdown = "```zenuml\r\n  A.method()  \r\n```\r\n";
    let fixture = Fixture::new(markdown)?;
    let attestation =
        fixture.begin_with_format(markdown, DiagramInputFormat::Auto, "auto-contract")?;
    let source = prepare_source(markdown.into(), DiagramInputFormat::Auto);
    let input = render_input(source);
    attestation.capture_input(&input)?;
    attestation.complete(&input, &unit_output())?;
    let receipt: serde_json::Value = serde_json::from_slice(&fs::read(&fixture.receipt)?)?;
    assert_eq!(receipt["inputFormat"], "auto");
    assert_eq!(
        receipt["actualRenderInput"]["source"],
        "zenuml\n  A.method()  "
    );
    assert_ne!(
        receipt["input"]["sha256"],
        receipt["actualRenderSourceSha256"]
    );
    Ok(())
}

#[test]
fn attempt_token_without_attestation_is_rejected_before_input_read() {
    let result = render(RenderArgs {
        attempt_token: Some("coverage-contract".to_string()),
        input: PathBuf::from("missing-input-for-attempt-token.mmd"),
        output: Some(PathBuf::from("unused-output.svg")),
        runtime: None,
        input_format: DiagramInputFormat::Auto,
        render_attestation: None,
    });

    assert!(
        matches!(result, Err(error) if error.to_string() == "--attempt-token requires --render-attestation")
    );
}

#[test]
fn capture_input_rejects_existing_request_source_without_replacing_it() -> anyhow::Result<()> {
    let source = "classDiagram";
    let fixture = Fixture::new(source)?;
    let attestation = fixture.begin(source)?;
    let artifacts = fixture.receipt.with_extension("artifacts");
    let request_source = artifacts.join("request-source.mmd");
    let protected = b"previous request source";
    fs::write(&request_source, protected)?;
    let input = render_input(source.into());

    let result = attestation.capture_input(&input);
    assert!(result.as_ref().err().is_some_and(|error| {
        error
            .downcast_ref::<std::io::Error>()
            .is_some_and(|io_error| io_error.kind() == std::io::ErrorKind::AlreadyExists)
    }));
    assert_eq!(fs::read(&request_source)?, protected);
    assert!(!artifacts.join("render-input.json").exists());
    fs::remove_dir_all(fixture.root)?;
    Ok(())
}
