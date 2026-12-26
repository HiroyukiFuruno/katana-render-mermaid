use super::diagram_type::MermaidDiagramType;
use crate::markdown::diagram_js_runtime::DiagramRuntimeScript;

pub(super) struct MermaidRuntimeScripts;

impl MermaidRuntimeScripts {
    pub(super) fn build<'a>(
        bundle: &'a str,
        request_json: &str,
        diagram_type: MermaidDiagramType,
    ) -> Vec<DiagramRuntimeScript<'a>> {
        Self::build_scripts(
            bundle,
            MERMAID_ZENUML_RUNTIME,
            request_json,
            diagram_type == MermaidDiagramType::Zenuml,
        )
    }

    fn build_scripts<'a>(
        bundle: &'a str,
        zenuml_bundle: &'a str,
        request_json: &str,
        uses_zenuml_runtime: bool,
    ) -> Vec<DiagramRuntimeScript<'a>> {
        let mut scripts = vec![
            DiagramRuntimeScript::borrowed("mermaid-runtime.min.js", MERMAID_RUNTIME),
            DiagramRuntimeScript::borrowed("mermaid.min.js", bundle),
            DiagramRuntimeScript::borrowed("mermaid-zenuml.min.js", zenuml_bundle),
        ];
        if uses_zenuml_runtime {
            scripts.push(DiagramRuntimeScript::borrowed(
                "zenuml-runtime.min.js",
                ZENUML_RUNTIME,
            ));
        }
        scripts.push(DiagramRuntimeScript::owned(
            "render-mermaid.js",
            render_script(request_json),
        ));
        scripts
    }

    #[cfg(test)]
    fn build_with_zenuml<'a>(
        bundle: &'a str,
        zenuml_bundle: &'a str,
        request_json: &str,
    ) -> Vec<DiagramRuntimeScript<'a>> {
        Self::build_scripts(
            bundle,
            zenuml_bundle,
            request_json,
            request_uses_zenuml_runtime(request_json),
        )
    }
}

fn render_script(request_json: &str) -> String {
    format!("katanaRunMermaidRuntime({request_json});")
}

#[cfg(test)]
fn request_uses_zenuml_runtime(request_json: &str) -> bool {
    let value = match serde_json::from_str::<serde_json::Value>(request_json) {
        Ok(value) => value,
        Err(error) => {
            tracing::debug!(%error, "Cannot select ZenUML for an invalid render request");
            return false;
        }
    };
    if value
        .get("diagramType")
        .and_then(serde_json::Value::as_str)
        .is_some_and(|diagram_type| diagram_type.eq_ignore_ascii_case("zenuml"))
    {
        return true;
    }
    let Some(source) = value.get("source").and_then(serde_json::Value::as_str) else {
        return false;
    };
    MermaidDiagramType::from_source(source) == MermaidDiagramType::Zenuml
}

const MERMAID_RUNTIME: &str = include_str!("../diagram_runtime/generated/mermaid-runtime.min.js");
const MERMAID_ZENUML_RUNTIME: &str =
    include_str!(concat!(env!("OUT_DIR"), "/mermaid-zenuml.min.js"));
const ZENUML_RUNTIME: &str = include_str!("../diagram_runtime/generated/zenuml-runtime.min.js");

#[cfg(test)]
#[path = "js_runtime_scripts_class_tests.rs"]
mod class_tests;
#[cfg(test)]
#[path = "js_runtime_scripts_entrypoint_tests.rs"]
mod entrypoint_tests;
#[cfg(test)]
#[path = "js_runtime_scripts_svg_tests.rs"]
mod svg_tests;

#[cfg(test)]
#[path = "js_runtime_scripts_contract_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "js_runtime_scripts_raw_geometry_tests.rs"]
mod raw_geometry_tests;
