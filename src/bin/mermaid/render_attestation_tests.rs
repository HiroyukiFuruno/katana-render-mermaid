use super::{AttestationPaths, RenderAttestation};
use crate::DiagramInputFormat;
use crate::canonical_path::CanonicalPath;
use crate::render_input;
use katana_render_contract::{RenderDiagnostics, RenderOutput, RendererProfile, RuntimeVersion};
use std::fs;
use std::path::PathBuf;
use tempfile::TempDir;

const TEST_CLASSIC_PROGRAM_COUNT: u64 = 4;

struct Fixture {
    _tempdir: TempDir,
    root: PathBuf,
    input: PathBuf,
    runtime: PathBuf,
    output: PathBuf,
    receipt: PathBuf,
}

impl Fixture {
    fn new(source: &str) -> anyhow::Result<Self> {
        let parent =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tmp/render-attestation-unit-artifacts");
        fs::create_dir_all(&parent)?;
        let parent = fs::canonicalize(parent)?;
        let tempdir = TempDir::new_in(parent)?;
        let root = tempdir.path().to_path_buf();
        let fixture = Self {
            _tempdir: tempdir,
            input: root.join("input.mmd"),
            runtime: root.join("runtime.js"),
            output: root.join("output.svg"),
            receipt: root.join("attestation.json"),
            root,
        };
        fs::write(&fixture.input, source)?;
        fs::write(&fixture.runtime, b"unit contract runtime placeholder")?;
        Ok(fixture)
    }

    fn begin(&self, source: &str) -> anyhow::Result<RenderAttestation> {
        self.begin_with_format(source, DiagramInputFormat::DiagramSource, "contract-test")
    }

    fn begin_with_captured_input(
        &self,
        source: &str,
    ) -> anyhow::Result<(RenderAttestation, katana_render_contract::RenderInput)> {
        let attestation = self.begin(source)?;
        let input = render_input(source.into());
        attestation.capture_input(&input)?;
        Ok((attestation, input))
    }

    fn begin_with_format(
        &self,
        source: &str,
        format: DiagramInputFormat,
        token: &str,
    ) -> anyhow::Result<RenderAttestation> {
        RenderAttestation::begin(
            AttestationPaths {
                input: &self.input,
                output: Some(&self.output),
                runtime: &self.runtime,
                receipt: &self.receipt,
            },
            Some(token),
            format,
            source.as_bytes(),
        )
    }
}

pub(super) fn unit_output() -> RenderOutput {
    RenderOutput {
        svg: "<svg xmlns=\"http://www.w3.org/2000/svg\"><text>unit contract output</text></svg>"
            .into(),
        width: 1.0,
        height: 1.0,
        view_box: "0 0 1 1".into(),
        runtime: RuntimeVersion {
            name: "unit-placeholder".into(),
            version: "0".into(),
            checksum: None,
        },
        profile: RendererProfile {
            id: "unit-contract".into(),
            description: None,
        },
        diagnostics: RenderDiagnostics {
            warnings: Vec::new(),
            errors: Vec::new(),
        },
        cache_fingerprint: "unit-contract".into(),
    }
}

fn assert_receipt_identity(receipt: &serde_json::Value, source: &str) {
    assert_eq!(receipt["schema"], "katana-native-render-attestation-v1");
    assert_eq!(receipt["actualRenderInput"]["source"], source);
    assert_eq!(
        receipt["actualRenderInput"]["config"]["vendor_config"],
        serde_json::Value::Null
    );
    assert_eq!(receipt["pid"], std::process::id());
    assert_eq!(receipt["attemptToken"], "contract-test");
    assert_eq!(receipt["actualExit"], serde_json::Value::Null);
    assert_eq!(receipt["accepted"], false);
    assert_eq!(receipt["requiresExternalExitEvidence"], true);
    assert_eq!(receipt["bindingsBefore"], receipt["bindingsAfter"]);
}

fn assert_artifact_hashes(receipt: &serde_json::Value) -> anyhow::Result<()> {
    for key in ["rawInput", "renderSource", "renderInput", "output"] {
        let record = &receipt["artifacts"][key];
        let path = record["path"]
            .as_str()
            .ok_or_else(|| anyhow::anyhow!("missing artifact path"))?;
        assert_eq!(record["sha256"], super::files::sha256(&fs::read(path)?));
    }
    Ok(())
}

#[test]
fn sha256_matches_standard_known_answer() {
    assert_eq!(
        super::files::sha256(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
}

#[path = "render_attestation_option_tests.rs"]
mod option_tests;
#[path = "render_attestation_rejection_tests.rs"]
mod rejection_tests;

#[path = "render_attestation_destination_tests.rs"]
mod destination_tests;

#[path = "render_attestation_input_tests.rs"]
mod input_tests;

fn capture_classic_events(source: &str) -> anyhow::Result<RenderOutput> {
    let request = serde_json::json!({"source":source,"svgId":"test","theme":"default",
        "background":"white","fill":"white","text":"black","stroke":"black",
        "arrow":"black","diagramType":"flowchart"})
    .to_string();
    tracing::event!(target: "katana_render_runtime::mermaid_classic_capture", tracing::Level::TRACE,
        phase = "request", request_json = request.as_str(), script_count = TEST_CLASSIC_PROGRAM_COUNT);
    for name in [
        "mermaid-runtime.min.js",
        "mermaid.min.js",
        "mermaid-zenuml.min.js",
        "render-mermaid.js",
    ] {
        let code = if name == "render-mermaid.js" {
            format!("katanaRunMermaidRuntime({request});")
        } else {
            "test program".to_string()
        };
        tracing::event!(target: "katana_render_runtime::mermaid_classic_capture", tracing::Level::TRACE,
            phase = "script", name = name, code = code.as_str());
        tracing::event!(target: "katana_render_runtime::mermaid_classic_capture", tracing::Level::TRACE,
            phase = "complete");
    }
    Ok(unit_output())
}
