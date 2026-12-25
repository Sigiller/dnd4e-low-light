import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyCorrection,
  attackerSight,
  concealFlags,
  correctedConcealment,
  legacySystemSight,
  systemConcealment,
} from "../src/concealment.js";
import type { BonusMap, ConcealmentInputs } from "../src/concealment.js";
import { CONCEALMENT, LIGHT_LEVEL, OBSCUREMENT } from "../src/constants.js";

const NV = { lowLight: false, darkvision: false };
const LV = { lowLight: true, darkvision: false };
const DV = { lowLight: true, darkvision: true };

function inputs(overrides: Partial<ConcealmentInputs> = {}): ConcealmentInputs {
  return {
    detectedBySpecialSense: false,
    detected: true,
    detectedIgnoringPresence: true,
    obscurement: OBSCUREMENT.NONE,
    distance: -1,
    light: LIGHT_LEVEL.BRIGHT,
    ...overrides,
  };
}

/** Senses after dnd4e's migration: special lv/dv entries exist (initialKeys) but are false. */
function migratedSenses(basic: string) {
  return { basic, special: { lv: { value: false }, dv: { value: false }, ts: { value: false } } };
}

describe("attackerSight", () => {
  it("reads lv / dv from senses.basic, where the migration puts them", () => {
    assert.deepEqual(attackerSight(migratedSenses("nv")), NV);
    assert.deepEqual(attackerSight(migratedSenses("lv")), LV);
    assert.deepEqual(attackerSight(migratedSenses("dv")), DV);
    assert.deepEqual(attackerSight(migratedSenses("blind")), NV);
  });

  it("also honours special entries granted at runtime (e.g. by an active effect)", () => {
    assert.deepEqual(attackerSight({ basic: "nv", special: { lv: { value: true } } }), LV);
    assert.deepEqual(attackerSight({ basic: "lv", special: { dv: { value: true } } }), DV);
  });

  it("treats missing senses as normal vision", () => {
    assert.deepEqual(attackerSight(undefined), NV);
    assert.deepEqual(attackerSight({}), NV);
  });

  it("the system's view of migrated senses is normal vision", () => {
    assert.deepEqual(legacySystemSight(migratedSenses("lv")), NV);
    assert.deepEqual(legacySystemSight(migratedSenses("dv")), NV);
  });
});

describe("correctedConcealment", () => {
  it("dim light: −2 for normal vision only", () => {
    const dim = inputs({ light: LIGHT_LEVEL.DIM });
    assert.equal(correctedConcealment(dim, NV), CONCEALMENT.PARTIAL);
    assert.equal(correctedConcealment(dim, LV), CONCEALMENT.NONE);
    assert.equal(correctedConcealment(dim, DV), CONCEALMENT.NONE);
  });

  it("darkness: total for normal and low-light vision, none for darkvision", () => {
    const dark = inputs({ light: LIGHT_LEVEL.DARK });
    assert.equal(correctedConcealment(dark, NV), CONCEALMENT.TOTAL);
    assert.equal(correctedConcealment(dark, LV), CONCEALMENT.TOTAL);
    assert.equal(correctedConcealment(dark, DV), CONCEALMENT.NONE);
  });

  it("bright light: none", () => {
    for (const sight of [NV, LV, DV]) assert.equal(correctedConcealment(inputs(), sight), CONCEALMENT.NONE);
  });

  it("keeps obscurement concealment that vision does not excuse", () => {
    const light = inputs({ light: LIGHT_LEVEL.DARK, obscurement: OBSCUREMENT.LIGHT });
    assert.equal(correctedConcealment(light, DV), CONCEALMENT.PARTIAL);
    const heavyFar = inputs({ light: LIGHT_LEVEL.DIM, obscurement: OBSCUREMENT.HEAVY, distance: 3 });
    assert.equal(correctedConcealment(heavyFar, DV), CONCEALMENT.TOTAL);
    const heavyAdjacent = inputs({ light: LIGHT_LEVEL.DIM, obscurement: OBSCUREMENT.HEAVY, distance: 1 });
    assert.equal(correctedConcealment(heavyAdjacent, LV), CONCEALMENT.PARTIAL);
    assert.equal(correctedConcealment(inputs({ obscurement: OBSCUREMENT.TOTAL }), DV), CONCEALMENT.TOTAL);
  });

  it("special senses see everything, undetected targets are totally concealed", () => {
    const dark = inputs({ light: LIGHT_LEVEL.DARK, obscurement: OBSCUREMENT.TOTAL, detectedBySpecialSense: true });
    assert.equal(correctedConcealment(dark, NV), CONCEALMENT.NONE);
    assert.equal(correctedConcealment(inputs({ detected: false, detectedIgnoringPresence: false }), DV), CONCEALMENT.TOTAL);
  });

  it("does not count the presence sense as seeing the target", () => {
    const behindWall = inputs({ detected: true, detectedIgnoringPresence: false });
    assert.equal(correctedConcealment(behindWall, NV), CONCEALMENT.TOTAL);
    assert.equal(systemConcealment(behindWall, NV), CONCEALMENT.NONE);
  });
});

describe("systemConcealment (dnd4e 0.9.3 mirror)", () => {
  it("gives migrated low-light and darkvision attackers the normal-vision result", () => {
    const sight = legacySystemSight(migratedSenses("dv"));
    assert.equal(systemConcealment(inputs({ light: LIGHT_LEVEL.DIM }), sight), CONCEALMENT.PARTIAL);
    assert.equal(systemConcealment(inputs({ light: LIGHT_LEVEL.DARK }), sight), CONCEALMENT.TOTAL);
  });

  it("excuses special-entry senses like the system does", () => {
    assert.equal(systemConcealment(inputs({ light: LIGHT_LEVEL.DIM }), LV), CONCEALMENT.NONE);
    assert.equal(systemConcealment(inputs({ light: LIGHT_LEVEL.DARK }), DV), CONCEALMENT.NONE);
  });

  it("turns light obscurement in darkness into total concealment even for darkvision", () => {
    const dark = inputs({ light: LIGHT_LEVEL.DARK, obscurement: OBSCUREMENT.LIGHT });
    assert.equal(systemConcealment(dark, DV), CONCEALMENT.TOTAL);
  });

  it("agrees with the corrected rule for normal vision everywhere", () => {
    for (const light of [LIGHT_LEVEL.DARK, LIGHT_LEVEL.DIM, LIGHT_LEVEL.BRIGHT]) {
      for (const obscurement of [OBSCUREMENT.NONE, OBSCUREMENT.LIGHT, OBSCUREMENT.HEAVY, OBSCUREMENT.TOTAL]) {
        for (const distance of [1, 3]) {
          const i = inputs({ light, obscurement, distance });
          assert.equal(systemConcealment(i, NV), correctedConcealment(i, NV), JSON.stringify(i));
        }
      }
    }
  });
});

describe("concealFlags", () => {
  const none = { statusTotal: false, statusPartial: false, closeOrArea: false };

  it("maps levels to the system's conceal / concealTotal flags", () => {
    assert.deepEqual(concealFlags(CONCEALMENT.NONE, none), { conceal: false, concealTotal: false });
    assert.deepEqual(concealFlags(CONCEALMENT.PARTIAL, none), { conceal: true, concealTotal: false });
    assert.deepEqual(concealFlags(CONCEALMENT.TOTAL, none), { conceal: false, concealTotal: true });
  });

  it("keeps status-driven concealment", () => {
    assert.deepEqual(concealFlags(CONCEALMENT.NONE, { ...none, statusPartial: true }), { conceal: true, concealTotal: false });
    assert.deepEqual(concealFlags(CONCEALMENT.PARTIAL, { ...none, statusTotal: true }), { conceal: false, concealTotal: true });
  });

  it("never applies to close or area attacks", () => {
    assert.deepEqual(concealFlags(CONCEALMENT.TOTAL, { ...none, closeOrArea: true, statusTotal: true }), {
      conceal: false,
      concealTotal: false,
    });
  });
});

describe("applyCorrection", () => {
  function bonuses(conceal: boolean, concealTotal: boolean): BonusMap {
    return {
      conceal: { shouldApply: conceal, value: -2 },
      concealTotal: { shouldApply: concealTotal, value: -5 },
      comAdv: { shouldApply: true, value: 2 },
    };
  }

  it("removes the −2 the system applied for a low-light attacker in dim light", () => {
    const b = bonuses(true, false);
    assert.equal(applyCorrection(b, { conceal: true, concealTotal: false }, { conceal: false, concealTotal: false }), true);
    assert.equal(b.conceal?.shouldApply, false);
    assert.equal(b.concealTotal?.shouldApply, false);
    assert.equal(b.comAdv?.shouldApply, true);
  });

  it("removes the −5 for darkvision in darkness and adds −2 for darkvision in light obscurement", () => {
    const b = bonuses(false, true);
    applyCorrection(b, { conceal: false, concealTotal: true }, { conceal: true, concealTotal: false });
    assert.equal(b.conceal?.shouldApply, true);
    assert.equal(b.concealTotal?.shouldApply, false);
  });

  it("leaves flags alone when system and rule agree, even if a macro changed them", () => {
    const b = bonuses(true, false);
    const same = { conceal: false, concealTotal: false };
    assert.equal(applyCorrection(b, same, same), false);
    assert.equal(b.conceal?.shouldApply, true);
  });

  it("only touches the flag that differs", () => {
    const b = bonuses(true, true);
    applyCorrection(b, { conceal: false, concealTotal: true }, { conceal: false, concealTotal: false });
    assert.equal(b.conceal?.shouldApply, true);
    assert.equal(b.concealTotal?.shouldApply, false);
  });
});
