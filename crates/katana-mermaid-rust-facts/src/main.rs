use katana_render_rust_facts::{BuildInputs, RustFactsCli};

fn main() -> Result<(), String> {
    RustFactsCli::run_cli_with_embedded_profile(
        BuildInputs {
            cargo_lock: include_str!("../../../Cargo.lock").into(),
            workspace_manifest: include_str!("../../../Cargo.toml").into(),
            linter_manifest: include_str!("../Cargo.toml").into(),
        },
        include_str!("../owner-inputs.json"),
    )
}
