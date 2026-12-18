import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { validateHistoricalOfficialProducer } from "./historical-official-admission";
import { historicalBuilderFixture } from "./historical-raster-builder-fixture";

test("historical admission checks the original producer without reopening its browser", () => {
  const fixture = historicalBuilderFixture();
  try {
    const pairDirectory = path.join(fixture.directory, "admission-pairs");
    fs.mkdirSync(pairDirectory);
    fs.copyFileSync(
      path.join(fixture.directory, "unit.pair.json"),
      path.join(pairDirectory, "unit.pair.json"),
    );
    const official = { ...fixture.input.official, pairDirectory };
    const browser = fixture.trustedConfig.roles.official.observedEndpoints.find(
      (endpoint) => endpoint.kind === "browser",
    );
    if (browser === undefined) throw new Error("Missing browser fixture");
    fs.writeFileSync(browser.end.path, "changed after capture");
    expect(() =>
      validateHistoricalOfficialProducer(fixture.directory, official, ["unit"]),
    ).not.toThrow();
    expect(() =>
      validateHistoricalOfficialProducer(
        fixture.directory,
        { ...official, processEvidenceSha256: "0".repeat(64) },
        ["unit"],
      ),
    ).toThrow("SHA differs");
    expect(() =>
      validateHistoricalOfficialProducer(
        fixture.directory,
        { ...official, receiptSha256: "0".repeat(64) },
        ["unit"],
      ),
    ).toThrow("SHA differs");
    fs.writeFileSync(path.join(pairDirectory, "extra.pair.json"), "{}");
    expect(() => validateHistoricalOfficialProducer(fixture.directory, official, ["unit"])).toThrow(
      "pair inventory mismatch",
    );
  } finally {
    fixture.cleanup();
  }
});
