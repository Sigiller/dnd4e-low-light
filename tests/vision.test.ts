import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lowLightVisionModeData, wireLowLightSense } from "../src/vision.js";

describe("lowLightVisionModeData", () => {
  it("maps dim (1) to bright (2) and nothing else", () => {
    const data = lowLightVisionModeData("label") as { lighting: { levels: Record<string, number> } };
    assert.deepEqual(data.lighting.levels, { 1: 2 });
  });

  it("has no canvas shader, tint or desaturation", () => {
    const data = lowLightVisionModeData("label") as Record<string, unknown> & {
      vision: { defaults: Record<string, number> };
    };
    assert.equal("canvas" in data, false);
    assert.equal(data.vision.defaults.saturation, 0);
    assert.equal(JSON.stringify(data).includes("tint"), false);
  });
});

describe("wireLowLightSense", () => {
  it("points lv at lowLight and leaves the other senses alone", () => {
    const senses = {
      nv: { label: "nv", visionMode: "basic" },
      lv: { label: "lv", visionMode: "darkvision", range: 0 },
      dv: { label: "dv", visionMode: "darkvision", range: Infinity },
    };
    assert.equal(wireLowLightSense(senses), "darkvision");
    assert.equal(senses.lv.visionMode, "lowLight");
    assert.equal(senses.lv.range, 0);
    assert.equal(senses.dv.visionMode, "darkvision");
  });

  it("returns null without an lv sense", () => {
    assert.equal(wireLowLightSense({}), null);
  });
});
