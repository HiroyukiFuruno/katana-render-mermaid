import {
  type ClassReferenceLanguage,
  type ClassReferenceIntegrity,
  CONTRACTS,
} from "./class-reference-types";
import { readSvg } from "./class-reference-document";
import { inspectNodes, assertSeparation, inspectEdges } from "./class-reference-graph";

export type { ClassReferenceIntegrity, ClassReferenceLanguage } from "./class-reference-types";

export function inspectClassReference(
  svg: string,
  language: ClassReferenceLanguage,
): ClassReferenceIntegrity {
  const report: ClassReferenceIntegrity = {
    accepted: false,
    reasons: [],
    nodes: [],
    edges: 0,
    scope: "class-inheritance-text-anchors",
  };
  try {
    const { root, css } = readSvg(svg);
    const contract = CONTRACTS[language];
    inspectNodes(root, css, contract, report);
    assertSeparation(report.nodes);
    inspectEdges(root, css, contract, report);
    report.accepted = true;
  } catch (error) {
    report.reasons.push(error instanceof Error ? error.message : "unsupported:exception");
  }
  return report;
}
