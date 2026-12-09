use super::api::{RenderError, RenderInput, RenderOutput};
use super::runtime::RuntimeDescriptor;
use crate::markdown::DiagramResult;

pub(super) struct RenderOutputFactory;

impl RenderOutputFactory {
    pub(super) fn bind_resource(output: RenderOutput, digest: Option<&str>) -> RenderOutput {
        katana_render_support::output::RenderOutputFactory::bind_resource(output, digest)
    }

    pub(super) fn from_diagram_result(
        input: &RenderInput,
        result: DiagramResult,
        runtime: RuntimeDescriptor,
    ) -> Result<RenderOutput, RenderError> {
        katana_render_support::output::RenderOutputFactory::from_diagram_result(
            input,
            result,
            shared_runtime(runtime),
            env!("CARGO_PKG_VERSION"),
            include_str!("../markdown/diagram_runtime/generated/runtime-bundles.sha256"),
        )
    }

    pub(super) fn from_raw_string(
        input: &RenderInput,
        source: String,
        error: String,
        runtime: RuntimeDescriptor,
    ) -> RenderOutput {
        katana_render_support::output::RenderOutputFactory::from_raw_string(
            input,
            source,
            error,
            shared_runtime(runtime),
            env!("CARGO_PKG_VERSION"),
            include_str!("../markdown/diagram_runtime/generated/runtime-bundles.sha256"),
        )
    }
}

fn shared_runtime(runtime: RuntimeDescriptor) -> katana_render_support::runtime::RuntimeDescriptor {
    katana_render_support::runtime::RuntimeDescriptor {
        name: runtime.name,
        version: runtime.version,
        checksum: runtime.checksum,
        profile_id: runtime.profile_id,
    }
}

#[cfg(test)]
#[path = "output_tests.rs"]
mod tests;
