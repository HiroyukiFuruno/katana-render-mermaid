import { expect, test } from "bun:test";
import fs from "node:fs";
import {
  NATIVE_FRAME_TARGETS,
  nativeFrameCaptureWrapper,
  verifyNativeFrameEvidence,
} from "./native-frame-evidence";
import { fixture } from "./native-frame-evidence-test-fixtures";

export function registerInventoryTests() {
  test("preserves no-viewBox fallback and rejects malformed natural dimensions", () => {
    const fallback = nativeFrameCaptureWrapper('<svg id="unit"/>', { width: 10, height: 8 });
    expect(fallback).toContain('<div id="diagram"><svg id="unit"/></div>');
    for (const viewBox of ["0 0 20", "0 0 0 20", "0 0 -1 20", "0 0 NaN 20"]) {
      expect(() =>
        nativeFrameCaptureWrapper(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"/>`,
          {
            width: 44,
            height: 44,
          },
        ),
      ).toThrow("invalid SVG viewBox");
    }
  });

  test("requires the exact C4 and TreeView target inventory and physical pins", () => {
    const data = fixture();
    try {
      expect(verifyNativeFrameEvidence(data.value, "en").rows).toHaveLength(8);
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });

  test("verifies the Japanese target inventory", () => {
    const data = fixture("ja");
    try {
      expect(verifyNativeFrameEvidence(data.value, "ja").rows).toHaveLength(8);
    } finally {
      fs.rmSync(data.root, { recursive: true, force: true });
    }
  });

  test("accepts full fixture evidence and rejects the old geometry-only sidecar", () => {
    const expected = [...NATIVE_FRAME_TARGETS, "native-extra-1"],
      complete = fixture("en", expected),
      geometryOnly = fixture();
    try {
      expect(verifyNativeFrameEvidence(complete.value, "en", expected).rows).toHaveLength(9);
      expect(() => verifyNativeFrameEvidence(complete.value, "en", expected.slice(0, -1))).toThrow(
        "Native frame inventory differs",
      );
      expect(() =>
        verifyNativeFrameEvidence(complete.value, "en", [...expected, expected[0] as string]),
      ).toThrow("Native frame inventory");
      expect(() => verifyNativeFrameEvidence(geometryOnly.value, "en", expected)).toThrow(
        "Native frame inventory differs",
      );
    } finally {
      fs.rmSync(complete.root, { recursive: true, force: true });
      fs.rmSync(geometryOnly.root, { recursive: true, force: true });
    }
  });
}
