import { afterEach, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sha256 } from "./mermaid-pair-manifest";
import { stageOfficialReferenceFixtures } from "./official-reference-fixture-stage";

const files: string[] = [];
afterEach(() => {
  for (const root of files.splice(0)) fs.rmSync(root, { recursive: true });
});

function fixtures() {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "mermaid-stage-"));
  files.push(root);
  const source = path.join(root, "base");
  const staged = path.join(root, "stage");
  fs.mkdirSync(source);
  const contents = Buffer.from("# Fixture\r\n\r\n```mermaid\r\ngraph TD; A-->B\r\n```\r\n");
  for (const slug of ["a", "b"]) fs.writeFileSync(path.join(source, `${slug}.md`), contents);
  fs.writeFileSync(path.join(source, "empty.md"), "```mermaid\n\n```\n");
  return { source, staged, contents, fixtureSha256: sha256(contents) };
}

test("stages exactly the selected canonical bytes without modifying the existing fixtures", () => {
  const { source, staged, fixtureSha256, contents } = fixtures();
  const result = stageOfficialReferenceFixtures(source, staged, [{ slug: "b", fixtureSha256 }]);
  expect(result.inventory).toEqual(["b"]);
  expect(fs.readFileSync(path.join(staged, "b.md"))).toEqual(contents);
  expect(fs.readdirSync(source).sort()).toEqual(["a.md", "b.md", "empty.md"]);
  expect(() => result.assertUnchanged()).not.toThrow();
});

test("rejects wrong digest, duplicates, empty fences and an existing attempt", () => {
  const { source, staged, fixtureSha256 } = fixtures();
  const a = { slug: "a", fixtureSha256 };
  for (const selection of [[a, a], [{ ...a, slug: "empty" }], [{ ...a, fixtureSha256: "0".repeat(64) }], []]) {
    expect(() => stageOfficialReferenceFixtures(source, staged, selection)).toThrow();
    expect(fs.existsSync(staged)).toBe(false);
  }
  fs.mkdirSync(staged);
  expect(() => stageOfficialReferenceFixtures(source, staged, [a])).toThrow();
});

test("rejects additions to staged files before receipt use", () => {
  const { source, staged, fixtureSha256 } = fixtures();
  const result = stageOfficialReferenceFixtures(source, staged, [{ slug: "a", fixtureSha256 }]);
  fs.writeFileSync(path.join(staged, "extra.md"), "");
  expect(() => result.assertUnchanged()).toThrow("inventory changed");
});

test("rejects replacement even with identical bytes", () => {
  const { source, staged, fixtureSha256, contents } = fixtures();
  const result = stageOfficialReferenceFixtures(source, staged, [{ slug: "a", fixtureSha256 }]);
  const file = path.join(staged, "a.md");
  fs.writeFileSync(path.join(staged, "replacement"), contents, { mode: 0o400 });
  fs.renameSync(path.join(staged, "replacement"), file);
  expect(() => result.assertUnchanged()).toThrow("changed while producing");
});

test("rejects source mutation during production", () => {
  const { source, staged, fixtureSha256 } = fixtures();
  const result = stageOfficialReferenceFixtures(source, staged, [{ slug: "a", fixtureSha256 }]);
  fs.appendFileSync(path.join(source, "a.md"), "changed");
  expect(() => result.assertUnchanged()).toThrow("changed while producing");
});
