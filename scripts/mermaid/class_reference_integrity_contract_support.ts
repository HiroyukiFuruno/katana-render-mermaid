import { readFileSync } from "node:fs";
import { expect } from "bun:test";
import { DOMParser, XMLSerializer, type Element as XmlElement } from "@xmldom/xmldom";
import { type ClassReferenceLanguage, inspectClassReference } from "./class-reference-integrity";

const fixtures: Record<ClassReferenceLanguage, string> = {
  ja: "../../tests/fixtures/mermaid/structural-regression/ja/03-02-class-diagram.svg",
  en: "../../tests/fixtures/mermaid/structural-regression/en/03-02-class-diagram-inheritance.svg",
};

export const current = (language: ClassReferenceLanguage) =>
  readFileSync(new URL(fixtures[language], import.meta.url), "utf8");
export const elements = (root: XmlElement, tag: string) => Array.from(root.getElementsByTagName(tag));
export const group = (element: XmlElement, className: string) =>
  (element.getAttribute("class") ?? "").split(/\s+/).includes(className);

export function mutate(change: (root: XmlElement) => void): string {
  const document = new DOMParser().parseFromString(current("en"), "image/svg+xml");
  const root = document.documentElement as XmlElement;
  change(root);
  return new XMLSerializer().serializeToString(root);
}

export function rejects(svg: string, reason: string): void {
  const result = inspectClassReference(svg, "en");
  expect(result.accepted).toBe(false);
  expect(result.reasons.join("\n")).toContain(reason);
}

export function inspect(svg: string) {
  return inspectClassReference(svg, "en");
}

export function nodeCascadeSvg(stylesheet: (id: string) => string, inline?: string): string {
  return mutate((root) => {
    const node = elements(root, "g").find((element) => group(element, "node")) as XmlElement;
    const id = node.getAttribute("id") ?? "";
    expect(id.length).toBeGreaterThan(0);
    node.setAttribute("data-cascade", "#.#.#.#.#.#.#.#.#.#.#.");
    if (inline) node.setAttribute("style", inline);
    const style = elements(root, "style")[0] as XmlElement;
    style.textContent = `${style.textContent ?? ""} ${stylesheet(id)}`;
  });
}

export function nodeCommentSvg(stylesheet: string, inline?: string): string {
  return mutate((root) => {
    const node = elements(root, "g").find((element) => group(element, "node")) as XmlElement;
    node.setAttribute("data-comment", "/*literal*/");
    if (inline) node.setAttribute("style", inline);
    const style = elements(root, "style")[0] as XmlElement;
    style.textContent = `${style.textContent ?? ""} ${stylesheet}`;
  });
}
