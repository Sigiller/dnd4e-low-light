import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { correctAttackBonuses, gatherInputs } from "../src/concealment-hook.js";
import type { BonusMap } from "../src/concealment.js";
import { CONCEALMENT, LIGHT_LEVEL, OBSCUREMENT } from "../src/constants.js";
import type { ObscuredTerrainBehavior, Token4eLike } from "../src/types/dnd4e.js";

interface FakeOptions {
  basic?: string;
  light?: number;
  statuses?: string[];
  detects?: boolean;
  special?: boolean;
  /** Detected only through the presence sense. */
  presenceOnly?: boolean;
  behaviors?: ObscuredTerrainBehavior[];
}

function token(options: FakeOptions = {}): Token4eLike {
  return {
    actor: {
      system: { senses: { basic: options.basic ?? "nv", special: { lv: { value: false }, dv: { value: false } } } },
      statuses: new Set(options.statuses ?? []),
    },
    document: { regions: [{ behaviors: options.behaviors ?? [] }] },
    lightLevel: options.light ?? LIGHT_LEVEL.BRIGHT,
    detectionModes: options.presenceOnly ? { presence: {}, basicSight: {} } : { basicSight: {} },
    canDetect: (_target, detectOptions) => {
      if (!detectOptions?.modes) return options.detects ?? true;
      const modes = new Set(detectOptions.modes);
      if (modes.has("seeAll")) return options.special ?? false;
      return !options.presenceOnly;
    },
  };
}

function obscured(level: number, applies = true): ObscuredTerrainBehavior {
  return { type: "obscuredTerrain", system: { level, evaluateConditions: () => applies } };
}

function bonuses(): BonusMap {
  return { conceal: { shouldApply: false, value: -2 }, concealTotal: { shouldApply: false, value: -5 } };
}

const distance = () => 3;
const melee = { system: { rangeType: "melee" } };

describe("gatherInputs", () => {
  it("takes the highest applicable obscured terrain level and reads distance only for heavy", () => {
    const target = token({ behaviors: [obscured(OBSCUREMENT.LIGHT), obscured(OBSCUREMENT.TOTAL, false)] });
    const result = gatherInputs(token(), target, distance);
    assert.equal(result.obscurement, OBSCUREMENT.LIGHT);
    assert.equal(result.distance, -1);
    const heavy = gatherInputs(token(), token({ behaviors: [obscured(OBSCUREMENT.HEAVY)] }), distance);
    assert.equal(heavy.distance, 3);
  });

  it("ignores other behavior types", () => {
    const other = { ...obscured(OBSCUREMENT.TOTAL), type: "suppressWeather" };
    assert.equal(gatherInputs(token(), token({ behaviors: [other] }), distance).obscurement, OBSCUREMENT.NONE);
  });
});

describe("correctAttackBonuses", () => {
  // The system already set the flags before the hook; mirror that state so the correction is visible.
  function run(attacker: Token4eLike, target: Token4eLike, item: object = melee) {
    const config = { bonuses: bonuses() };
    const first = correctAttackBonuses(item, attacker, target, { bonuses: bonuses() }, distance);
    const flags = config.bonuses;
    if (flags.conceal) flags.conceal.shouldApply = first.systemFlags.conceal;
    if (flags.concealTotal) flags.concealTotal.shouldApply = first.systemFlags.concealTotal;
    const result = correctAttackBonuses(item, attacker, target, config, distance);
    return { ...result, bonuses: config.bonuses };
  }

  it("low-light attacker vs a target in dim light: system −2 removed", () => {
    const r = run(token({ basic: "lv" }), token({ light: LIGHT_LEVEL.DIM }));
    assert.equal(r.evaluation.system, CONCEALMENT.PARTIAL);
    assert.equal(r.evaluation.corrected, CONCEALMENT.NONE);
    assert.equal(r.changed, true);
    assert.equal(r.bonuses.conceal?.shouldApply, false);
  });

  it("darkvision attacker vs a target in darkness: system −5 removed", () => {
    const r = run(token({ basic: "dv" }), token({ light: LIGHT_LEVEL.DARK }));
    assert.equal(r.evaluation.system, CONCEALMENT.TOTAL);
    assert.equal(r.bonuses.concealTotal?.shouldApply, false);
    assert.equal(r.bonuses.conceal?.shouldApply, false);
  });

  it("normal vision is unchanged", () => {
    const dim = run(token(), token({ light: LIGHT_LEVEL.DIM }));
    assert.equal(dim.changed, false);
    assert.equal(dim.bonuses.conceal?.shouldApply, true);
    const dark = run(token({ detects: false }), token({ light: LIGHT_LEVEL.DARK }));
    assert.equal(dark.changed, false);
    assert.equal(dark.bonuses.concealTotal?.shouldApply, true);
  });

  it("keeps the 'concealed' status penalty for a low-light attacker", () => {
    const r = run(token({ basic: "lv" }), token({ light: LIGHT_LEVEL.DIM, statuses: ["concealed"] }));
    assert.equal(r.changed, false);
    assert.equal(r.bonuses.conceal?.shouldApply, true);
  });

  it("a target sensed only by presence keeps total concealment even in bright light", () => {
    const r = run(token({ presenceOnly: true }), token({ light: LIGHT_LEVEL.BRIGHT }));
    assert.equal(r.evaluation.inputs.detected, true);
    assert.equal(r.evaluation.inputs.detectedIgnoringPresence, false);
    assert.equal(r.evaluation.system, CONCEALMENT.NONE);
    assert.equal(r.bonuses.concealTotal?.shouldApply, true);
  });

  it("with the senses fix off, only the presence correction applies", () => {
    const config = { bonuses: bonuses() };
    if (config.bonuses.conceal) config.bonuses.conceal.shouldApply = true;
    const r = correctAttackBonuses(melee, token({ basic: "lv" }), token({ light: LIGHT_LEVEL.DIM }), config, distance, { fixSenses: false });
    assert.equal(r.changed, false);
    assert.equal(config.bonuses.conceal?.shouldApply, true);
  });

  it("does nothing for area attacks", () => {
    const r = run(token({ basic: "dv" }), token({ light: LIGHT_LEVEL.DARK }), { system: { rangeType: "closeBurst" } });
    assert.equal(r.changed, false);
    assert.equal(r.bonuses.concealTotal?.shouldApply, false);
  });
});
