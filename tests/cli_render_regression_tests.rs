use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicUsize, Ordering};

static NEXT_FIXTURE_ID: AtomicUsize = AtomicUsize::new(0);

struct TempFixture {
    root: PathBuf,
}

impl TempFixture {
    fn new() -> std::io::Result<Self> {
        let id = NEXT_FIXTURE_ID.fetch_add(1, Ordering::Relaxed);
        let root = std::env::temp_dir().join(format!("krr-cli-render-{}-{id}", std::process::id()));
        std::fs::create_dir_all(&root)?;
        Ok(Self { root })
    }

    fn path(&self, name: &str) -> PathBuf {
        self.root.join(name)
    }
}

impl Drop for TempFixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.root);
    }
}

fn write_mermaid_input(root: &TempFixture) -> std::io::Result<PathBuf> {
    let input = root.path("diagram.mmd");
    std::fs::write(&input, mermaid_fixture_source(root))?;
    Ok(input)
}

fn mermaid_fixture_source(root: &TempFixture) -> String {
    format!(
        "graph TD; A-->B\n%% fixture-{}",
        root.root.file_name().unwrap_or_default().to_string_lossy()
    )
}

fn run_mermaid_render(
    input: &Path,
    output: Option<&Path>,
) -> std::io::Result<std::process::Output> {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mermaid"));
    command
        .env_remove("MERMAID_JS")
        .args(["mermaid", "render", "--input"])
        .arg(input);
    if let Some(output) = output {
        command.arg("--output").arg(output);
    }
    command.output()
}

#[path = "cli_render_regression_tests/attestation.rs"]
mod attestation;
#[path = "cli_render_regression_tests/public_cli.rs"]
mod public_cli;
