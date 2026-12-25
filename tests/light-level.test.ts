import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIGHT_LEVEL } from "../src/constants.js";
import { DEFAULT_DARKNESS_BANDS, computeLightLevel, globalLightLevel, normalizeBands } from "../src/light-level.js";
import type { LightLevelInputs, LitBy } from "../src/light-level.js";

const bands = DEFAULT_DARKNESS_BANDS;

function inputs(overrides: Partial<LightLevelInputs> = {}): LightLevelInputs {
  return {
    globalLight: { enabled: true, min: 0, max: 1 },
    darkness: 0,
    inDarknessSource: false,
    lights: [],
    ...overrides,
  };
}

const brightLight: LitBy = { inBright: () => true };
const dimLight: LitBy = { inBright: () => false };

describe("globalLightLevel", () => {
  it("bright up to 0.45 inclusive, dim above 0.45 and below 0.8, dark from 0.8", () => {
    assert.equal(globalLightLevel(0, bands), LIGHT_LEVEL.BRIGHT);
    assert.equal(globalLightLevel(0.45, bands), LIGHT_LEVEL.BRIGHT);
    assert.equal(globalLightLevel(0.46, bands), LIGHT_LEVEL.DIM);
    assert.equal(globalLightLevel(0.79, bands), LIGHT_LEVEL.DIM);
    assert.equal(globalLightLevel(0.8, bands), LIGHT_LEVEL.DARK);
    assert.equal(globalLightLevel(1, bands), LIGHT_LEVEL.DARK);
  });
});

describe("normalizeBands", () => {
  it("clamps to [0, 1] and keeps dimMax at or above brightMax", () => {
    assert.deepEqual(normalizeBands({ brightMax: 0.6, dimMax: 0.4 }), { brightMax: 0.6, dimMax: 0.6 });
    assert.deepEqual(normalizeBands({ brightMax: -1, dimMax: 2 }), { brightMax: 0, dimMax: 1 });
    assert.deepEqual(normalizeBands({ brightMax: Number.NaN, dimMax: 0.5 }), { brightMax: 0, dimMax: 0.5 });
  });
});

describe("computeLightLevel", () => {
  it("uses the darkness bands under global light", () => {
    assert.equal(computeLightLevel(inputs({ darkness: 0.3 }), bands), LIGHT_LEVEL.BRIGHT);
    assert.equal(computeLightLevel(inputs({ darkness: 0.6 }), bands), LIGHT_LEVEL.DIM);
    assert.equal(computeLightLevel(inputs({ darkness: 0.9 }), bands), LIGHT_LEVEL.DARK);
  });

  it("ignores global light that is off, outside its darkness range or inside a darkness source", () => {
    assert.equal(computeLightLevel(inputs({ globalLight: { enabled: false, min: 0, max: 1 } }), bands), LIGHT_LEVEL.DARK);
    assert.equal(computeLightLevel(inputs({ darkness: 0.3, globalLight: { enabled: true, min: 0, max: 0.25 } }), bands), LIGHT_LEVEL.DARK);
    assert.equal(computeLightLevel(inputs({ darkness: 0.1, globalLight: { enabled: true, min: 0.2, max: 1 } }), bands), LIGHT_LEVEL.DARK);
    assert.equal(computeLightLevel(inputs({ inDarknessSource: true }), bands), LIGHT_LEVEL.DARK);
  });

  it("lets light sources raise the level", () => {
    assert.equal(computeLightLevel(inputs({ darkness: 0.9, lights: [dimLight] }), bands), LIGHT_LEVEL.DIM);
    assert.equal(computeLightLevel(inputs({ darkness: 0.9, lights: [dimLight, brightLight] }), bands), LIGHT_LEVEL.BRIGHT);
    assert.equal(computeLightLevel(inputs({ darkness: 0.6, lights: [brightLight] }), bands), LIGHT_LEVEL.BRIGHT);
    assert.equal(computeLightLevel(inputs({ globalLight: { enabled: false, min: 0, max: 1 }, lights: [dimLight] }), bands), LIGHT_LEVEL.DIM);
  });

  it("never lowers the level with a dim light and skips the bright test once bright", () => {
    let tested = false;
    const spy: LitBy = { inBright: () => { tested = true; return false; } };
    assert.equal(computeLightLevel(inputs({ darkness: 0.2, lights: [spy] }), bands), LIGHT_LEVEL.BRIGHT);
    assert.equal(tested, false);
  });
});
