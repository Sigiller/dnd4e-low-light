import {
  applyCorrection,
  attackerSight,
  concealFlags,
  correctedConcealment,
  legacySystemSight,
  systemConcealment,
} from "./concealment.js";
import type { ConcealFlags, ConcealmentInputs, ConcealmentLevel } from "./concealment.js";
import { CLOSE_OR_AREA_RANGE_TYPES, CONCEALMENT_FIX_SETTING, MODULE_ID, OBSCUREMENT, PRESENCE_SETTING } from "./constants.js";
import { PRESENCE_MODE_ID } from "./presence.js";
import type { CommonAttackBonusesConfig, Dnd4eItemLike, Token4eLike } from "./types/dnd4e.js";

/** The canvas facts dnd4e's computeConcealment reads, gathered the same way (utils.mjs). */
export function gatherInputs(
  attacker: Token4eLike,
  target: Token4eLike,
  distance: (a: Token4eLike, b: Token4eLike) => number
): ConcealmentInputs {
  const detectedBySpecialSense = attacker.canDetect(target, { modes: ["seeAll", "feelTremor"] });
  const detected = detectedBySpecialSense || attacker.canDetect(target);
  let detectedIgnoringPresence = detected;
  if (detected && !detectedBySpecialSense && attacker.detectionModes?.[PRESENCE_MODE_ID]) {
    // Token4e#canDetect always adds lightPerception and basicSight to the token's own modes.
    const modes = new Set([...Object.keys(attacker.detectionModes), "lightPerception", "basicSight"]);
    modes.delete(PRESENCE_MODE_ID);
    detectedIgnoringPresence = attacker.canDetect(target, { modes });
  }
  let obscurement: number = OBSCUREMENT.NONE;
  for (const region of target.document.regions) {
    for (const behavior of region.behaviors) {
      if (behavior.type !== "obscuredTerrain") continue;
      if (!behavior.system.evaluateConditions(attacker)) continue;
      if (behavior.system.level > obscurement) obscurement = behavior.system.level;
    }
  }
  return {
    detectedBySpecialSense,
    detected,
    detectedIgnoringPresence,
    obscurement,
    distance: obscurement === OBSCUREMENT.HEAVY ? distance(attacker, target) : -1,
    light: target.lightLevel,
  };
}

export interface ConcealmentEvaluation {
  inputs: ConcealmentInputs;
  system: ConcealmentLevel;
  corrected: ConcealmentLevel;
}

/** What dnd4e decides for this pair and what the 4e rules say. */
export function evaluateConcealment(
  attacker: Token4eLike,
  target: Token4eLike,
  distance: (a: Token4eLike, b: Token4eLike) => number,
  { fixSenses = true }: { fixSenses?: boolean } = {}
): ConcealmentEvaluation {
  const inputs = gatherInputs(attacker, target, distance);
  const senses = attacker.actor?.system.senses;
  const legacy = legacySystemSight(senses);
  return {
    inputs,
    system: systemConcealment(inputs, legacy),
    // With the senses fix off, only the presence correction applies.
    corrected: correctedConcealment(inputs, fixSenses ? attackerSight(senses) : legacy),
  };
}

export interface CorrectionResult {
  evaluation: ConcealmentEvaluation;
  systemFlags: ConcealFlags;
  correctFlags: ConcealFlags;
  changed: boolean;
}

/** Correct the conceal / concealTotal flags of one target's bonuses in place. */
export function correctAttackBonuses(
  item: Dnd4eItemLike | null | undefined,
  attacker: Token4eLike,
  target: Token4eLike,
  config: CommonAttackBonusesConfig,
  distance: (a: Token4eLike, b: Token4eLike) => number,
  options: { fixSenses?: boolean } = {}
): CorrectionResult {
  const evaluation = evaluateConcealment(attacker, target, distance, options);
  const statuses = target.actor?.statuses ?? new Set<string>();
  const context = {
    statusTotal: statuses.has("concealedTotal"),
    statusPartial: statuses.has("concealed"),
    closeOrArea: CLOSE_OR_AREA_RANGE_TYPES.includes(item?.system?.rangeType ?? ""),
  };
  const systemFlags = concealFlags(evaluation.system, context);
  const correctFlags = concealFlags(evaluation.corrected, context);
  const changed = applyCorrection(config.bonuses, systemFlags, correctFlags);
  return { evaluation, systemFlags, correctFlags, changed };
}

function systemConstantsMatch(): boolean {
  const c = CONFIG.DND4E;
  return (
    c.CONCEALMENT.NONE === 0 && c.CONCEALMENT.PARTIAL === 1 && c.CONCEALMENT.TOTAL === 2
    && c.LIGHT_LEVEL.DARK === 0 && c.LIGHT_LEVEL.DIM === 1 && c.LIGHT_LEVEL.BRIGHT === 2
    && c.OBSCUREMENT.NONE === 0 && c.OBSCUREMENT.LIGHT === 1 && c.OBSCUREMENT.HEAVY === 2 && c.OBSCUREMENT.TOTAL === 3
  );
}

const systemDistance = (a: Token4eLike, b: Token4eLike): number => dnd4e.utils.computeDistance(a, b);

/** Hook into dnd4e's common attack bonus evaluation (dice.mjs, dialog and fast-forward paths). */
export function registerConcealmentFix(): void {
  if (!systemConstantsMatch()) {
    console.warn(`${MODULE_ID} | dnd4e concealment constants changed, concealment fix disabled`);
    return;
  }
  Hooks.on("dnd4e.evaluateCommonAttackBonuses" as never, ((
    item: Dnd4eItemLike | null | undefined,
    attacker: Token4eLike | null | undefined,
    target: Token4eLike | null | undefined,
    config: CommonAttackBonusesConfig | undefined
  ) => {
    const fixSenses = game.settings?.get(MODULE_ID, CONCEALMENT_FIX_SETTING) ?? false;
    const presence = game.settings?.get(MODULE_ID, PRESENCE_SETTING) ?? false;
    if (!fixSenses && !presence) return;
    // dnd4e only computes concealment with its client-scoped automation on; without it there is nothing to correct.
    if (!game.settings?.get("dnd4e", "dynamicAutomation")) return;
    if (!attacker?.actor || !target?.actor || !config?.bonuses) return;
    try {
      correctAttackBonuses(item, attacker, target, config, systemDistance, { fixSenses });
    } catch (error) {
      console.error(`${MODULE_ID} | concealment correction failed`, error);
    }
  }) as never);
}
