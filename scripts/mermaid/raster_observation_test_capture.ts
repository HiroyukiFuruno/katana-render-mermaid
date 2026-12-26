import { expect, test } from "bun:test";
import { closeCaptureObservation } from "./raster-capture-observation";
import { captureSample, loadedSample, rawSvg } from "./raster_observation_test_support";
import { rasterSha256 } from "./raster-production-binding";

test("capture closure derives hashes from independently expected and actually observed DOM", () => {
  const before = captureSample(),
    actual = closeCaptureObservation(rawSvg, loadedSample(), before, structuredClone(before));
  expect(actual.domSha256Before).toBe(actual.domSha256After);
  expect(actual.resized).toBe(false);
  expect(actual.svg.inputSha256).toBe(rasterSha256(rawSvg));
  expect(actual.svg.expectedDomSha256).toBe(actual.svg.beforeDomSha256);
  expect(() =>
    closeCaptureObservation(Buffer.from("different expected raw"), loadedSample(), before, before),
  ).toThrow("input/DOM binding");
});
test("capture closure rejects DOM/bounds/viewport/scale/theme/readiness drift", () => {
  for (const field of ["dom", "bounds", "viewport", "scale", "theme", "fonts", "images"] as const) {
    const before = captureSample(),
      after = structuredClone(before);
    if (field === "dom") after.domHtml = "changed";
    if (field === "bounds") after.bounds.width++;
    if (field === "viewport") after.viewport.width++;
    if (field === "scale") after.deviceScaleFactor = 2;
    if (field === "theme") after.theme = "light";
    if (field === "fonts") after.fontsReady = false;
    if (field === "images") after.imagesDecoded = false;
    expect(() => closeCaptureObservation(rawSvg, loadedSample(), before, after)).toThrow();
  }
});
