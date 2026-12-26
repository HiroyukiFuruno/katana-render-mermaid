use anyhow::{Context, ensure};
use clap::{Args, Parser, Subcommand, ValueEnum};
use katana_render_contract::{RenderConfig, RenderContext, RenderInput, RenderKind, RenderPolicy};
use katana_render_mermaid::{Renderer, RuntimePathResolver};
use std::path::{Path, PathBuf};

#[path = "mermaid/canonical_path.rs"]
mod canonical_path;
#[path = "mermaid/diagram_source.rs"]
mod diagram_source;
#[path = "mermaid/render_attestation.rs"]
mod render_attestation;

#[cfg(test)]
#[path = "mermaid/render_command_tests.rs"]
mod render_command_tests;

use render_attestation::{AttestationPaths, RenderAttestation};

#[derive(Parser)]
#[command(name = "mermaid", bin_name = "mermaid", version)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    Mermaid {
        #[command(subcommand)]
        command: MermaidCommand,
    },
}

#[derive(Subcommand)]
enum MermaidCommand {
    Render(RenderArgs),
}

#[derive(Args)]
struct RenderArgs {
    #[arg(long)]
    input: PathBuf,
    #[arg(long)]
    output: Option<PathBuf>,
    #[arg(long)]
    runtime: Option<PathBuf>,
    #[arg(long, value_enum, default_value = "auto")]
    input_format: DiagramInputFormat,
    #[arg(long, requires_all = ["output", "attempt_token"])]
    render_attestation: Option<PathBuf>,
    #[arg(long, requires = "render_attestation")]
    attempt_token: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
enum DiagramInputFormat {
    Auto,
    DiagramSource,
}

impl DiagramInputFormat {
    fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::DiagramSource => "diagram-source",
        }
    }
}

fn main() -> anyhow::Result<()> {
    match Cli::parse().command {
        Command::Mermaid {
            command: MermaidCommand::Render(args),
        } => render(args),
    }
}

fn prepare_source(source: String, format: DiagramInputFormat) -> String {
    match format {
        DiagramInputFormat::Auto => diagram_source::MermaidMarkdownOps::extract(source),
        DiagramInputFormat::DiagramSource => source,
    }
}

fn render_input(source: String) -> RenderInput {
    RenderInput {
        kind: RenderKind::Mermaid,
        source,
        config: RenderConfig::default(),
        policy: RenderPolicy::default(),
        context: RenderContext::default(),
    }
}

fn prepare_runtime(args: &RenderArgs) -> anyhow::Result<(PathBuf, Box<dyn Renderer>)> {
    let (path, renderer) =
        RuntimePathResolver::resolve_renderer(RenderKind::Mermaid, args.runtime.clone(), None)?;
    if args.render_attestation.is_none() {
        return Ok((path, renderer));
    }
    let path = if args.runtime.is_none() && std::env::var_os("MERMAID_JS").is_none() {
        std::fs::canonicalize(path)?
    } else {
        path
    };
    RuntimePathResolver::resolve_renderer(RenderKind::Mermaid, Some(path), None).map_err(Into::into)
}

fn render(args: RenderArgs) -> anyhow::Result<()> {
    ensure!(
        args.render_attestation.is_some() || args.attempt_token.is_none(),
        "--attempt-token requires --render-attestation"
    );
    let (runtime, renderer) = prepare_runtime(&args)?;
    let raw_source = std::fs::read_to_string(&args.input)
        .with_context(|| format!("failed to read {}", args.input.display()))?;
    let attestation = begin_attestation(&args, &runtime, raw_source.as_bytes())?;
    let input = render_input(prepare_source(raw_source, args.input_format));
    if let Some(receipt) = attestation {
        return render_with_attestation(receipt, &input, renderer.as_ref());
    }
    let output = renderer.render(&input)?;
    write_warnings(&output.diagnostics.warnings, &mut std::io::stderr())?;
    write_output(args.output.as_deref(), &output.svg)
}

fn begin_attestation(
    args: &RenderArgs,
    runtime: &Path,
    raw_source: &[u8],
) -> anyhow::Result<Option<RenderAttestation>> {
    args.render_attestation
        .as_ref()
        .map(|receipt| {
            RenderAttestation::begin(
                AttestationPaths {
                    input: &args.input,
                    output: args.output.as_deref(),
                    runtime,
                    receipt,
                },
                args.attempt_token.as_deref(),
                args.input_format,
                raw_source,
            )
        })
        .transpose()
}

fn render_with_attestation(
    mut receipt: RenderAttestation,
    input: &RenderInput,
    renderer: &dyn Renderer,
) -> anyhow::Result<()> {
    receipt.capture_input(input)?;
    let output = receipt.capture_render(&input.source, &mut || {
        renderer.render(input).map_err(anyhow::Error::from)
    })?;
    receipt.complete(input, &output)
}

fn write_warnings(warnings: &[String], stderr: &mut dyn std::io::Write) -> std::io::Result<()> {
    for warning in warnings {
        writeln!(stderr, "{warning}")?;
    }
    Ok(())
}

#[test]
fn cli_warnings_preserve_order_and_line_breaks() -> std::io::Result<()> {
    let mut stderr = Vec::new();
    write_warnings(&[], &mut stderr)?;
    assert!(stderr.is_empty());
    write_warnings(&["first".into(), "次の警告".into()], &mut stderr)?;
    assert_eq!(stderr, "first\n次の警告\n".as_bytes());
    Ok(())
}

fn write_output(path: Option<&Path>, svg: &str) -> anyhow::Result<()> {
    match path {
        Some(path) => std::fs::write(path, svg.as_bytes())
            .with_context(|| format!("failed to write {}", path.display())),
        None => {
            print!("{svg}");
            Ok(())
        }
    }
}
