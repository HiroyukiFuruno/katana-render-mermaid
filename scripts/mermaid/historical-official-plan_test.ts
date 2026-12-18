import { expect, test } from "bun:test";
import {
  planOfficialReferences,
  type OfficialReferenceIdentity,
} from "./historical-official-plan";

function identity(slug: string, fixture = "a", mermaid = "b", zenuml = "c") {
  return {
    slug,
    fixtureSha256: fixture.repeat(64),
    mermaidJsSha256: mermaid.repeat(64),
    mermaidZenumlJsSha256: zenuml.repeat(64),
  } satisfies OfficialReferenceIdentity;
}

test("only changed or missing fixtures require new official images", () => {
  const old = [identity("one"), identity("two"), identity("removed")];
  const desired = [identity("one"), identity("two", "d"), identity("added")];
  expect(planOfficialReferences(desired, old)).toEqual({
    reuse: ["one"],
    generate: ["two", "added"],
  });
});

test("changes to either loaded official JS invalidate the matching images", () => {
  const old = [identity("one"), identity("two")];
  expect(planOfficialReferences([identity("one", "a", "d"), identity("two")], old)).toEqual({
    reuse: ["two"],
    generate: ["one"],
  });
  expect(planOfficialReferences([identity("one", "a", "b", "e")], old)).toEqual({
    reuse: [],
    generate: ["one"],
  });
  expect(
    planOfficialReferences([identity("one", "a", "d"), identity("two", "a", "d")], old),
  ).toEqual({ reuse: [], generate: ["one", "two"] });
});

test("duplicate, unsafe or malformed identities are rejected", () => {
  const value = identity("one");
  expect(() => planOfficialReferences([value, value], [])).toThrow("duplicate");
  expect(() => planOfficialReferences([value], [value, value])).toThrow("duplicate");
  expect(() => planOfficialReferences([identity("../unsafe")], [])).toThrow("Invalid");
  expect(() => planOfficialReferences([{ ...value, fixtureSha256: "bad" }], [])).toThrow("Invalid");
});
