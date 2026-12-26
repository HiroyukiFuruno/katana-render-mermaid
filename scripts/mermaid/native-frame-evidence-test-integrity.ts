import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  assertNativeFrameFontContext,
  readNativeFrameFontContext,
} from "./native-frame-capture-context";
import type { NativeFrameEvidence } from "./native-frame-evidence";
import { verifyNativeFrameEvidence } from "./native-frame-evidence";
import {
  fixture,
  nativeFrameConfigDefaults,
  rewritePin,
  validFontContext,
} from "./native-frame-evidence-test-fixtures";
import { fileSha256 } from "./mermaid-pair-manifest";
import { makeOnePixelPng } from "./mermaid_pair_test_support";

export function registerIntegrityTests() {
  test("rejects duplicate or missing target rows", () => {
    const data = fixture();
    try {
      const changed: NativeFrameEvidence = {
        ...data.value,
        rows: data.value.rows.slice(),
      };
      const duplicate = changed.rows[0];
      if (duplicate === undefined) throw new Error("missing native frame fixture");
      changed.rows.pop();
      changed.rows.push({ ...duplicate });
      expect(() => verifyNativeFrameEvidence(changed, "en")).toThrow(
        "Native frame inventory differs",
      );
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });

  test("binds config, frame values, and cacheable font context", () => {
    const data = fixture();
    try {
      const font = readNativeFrameFontContext(data.value.fontContext);
      expect(() => assertNativeFrameFontContext(data.value.fontContext, font)).not.toThrow();
      expect(() =>
        assertNativeFrameFontContext(data.value.fontContext, { ...font, platform: "other" }),
      ).toThrow("Native frame font context differs");
      const row = data.value.rows[0];
      if (row === undefined) throw new Error("missing native frame fixture");
      const changedRows: NativeFrameEvidence = {
        ...data.value,
        rows: [{ ...row, frame: { ...row.frame, scale: 2 } }, ...data.value.rows.slice(1)],
      };
      expect(() => verifyNativeFrameEvidence(changedRows, "en")).toThrow("pinned capture config");
      fs.writeFileSync(data.value.config.path, "config");
      data.value.config.sha256 = fileSha256(data.value.config.path);
      expect(() => verifyNativeFrameEvidence(data.value, "en")).toThrow();
      rewritePin(data.value.config, { ...nativeFrameConfigDefaults(), theme: "light" });
      expect(() => verifyNativeFrameEvidence(data.value, "en")).toThrow();
      rewritePin(data.value.config, nativeFrameConfigDefaults());
      rewritePin(data.value.fontContext, {
        ...validFontContext(),
        cacheable: false,
        recordCount: 0,
        missReasons: ["unavailable"],
      });
      expect(() => verifyNativeFrameEvidence(data.value, "en")).toThrow();
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });

  test("rejects a changed PNG or probe binding", () => {
    const data = fixture();
    try {
      const changed: NativeFrameEvidence = {
        ...data.value,
        rows: data.value.rows.map((row) => ({ ...row })),
      };
      const first = changed.rows[0];
      if (first === undefined) throw new Error("missing native frame fixture");
      fs.writeFileSync(first.png.path, "tampered", { flag: "w" });
      expect(() => verifyNativeFrameEvidence(changed, "en")).toThrow("native PNG changed");
      const bindingData = fixture();
      const bindingChanged: NativeFrameEvidence = {
        ...bindingData.value,
        rows: bindingData.value.rows.map((row) => ({ ...row, argv: [...row.argv] })),
      };
      const bindingRow = bindingChanged.rows[0];
      if (bindingRow === undefined) throw new Error("missing native frame binding fixture");
      bindingRow.argv[0] = path.join(bindingData.root, "other-probe");
      expect(() => verifyNativeFrameEvidence(bindingChanged, "en")).toThrow(
        "Native frame probe binding differs",
      );
      fs.rmSync(bindingData.root, { recursive: true, force: true });
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });

  test("rejects a truncated PNG after the physical decoder check", () => {
    const data = fixture();
    try {
      const first = data.value.rows[0];
      if (first === undefined) throw new Error("missing native frame fixture");
      fs.writeFileSync(first.png.path, makeOnePixelPng().subarray(0, 24), { flag: "w" });
      first.png.sha256 = fileSha256(first.png.path);
      expect(() => verifyNativeFrameEvidence(data.value, "en")).toThrow("Command failed");
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });

  test("rejects probe output with a mismatched wrapper source SHA", () => {
    const data = fixture();
    try {
      const first = data.value.rows[0];
      if (first === undefined) throw new Error("missing native frame fixture");
      fs.writeFileSync(first.stdout.path, `${"source_sha256="}${"0".repeat(64)}\n`, {
        flag: "w",
      });
      first.stdout.sha256 = fileSha256(first.stdout.path);
      expect(() => verifyNativeFrameEvidence(data.value, "en")).toThrow("HTML input SHA changed");
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });
}
