/**
 * Pure concealment logic. `systemConcealment` reproduces dnd4e 0.9.3's `utils.computeConcealment` decision exactly
 * (including its reliance on `senses.special.lv/dv`, which the senses migration always empties), so the hook knows
 * which flags the system set. `correctedConcealment` is the 4e rule: low-light vision ignores dim light, darkvision
 * ignores dim light and darkness.
 */
import { CONCEALMENT, LIGHT_LEVEL, OBSCUREMENT } from "./constants.js";

export type ConcealmentLevel = (typeof CONCEALMENT)[keyof typeof CONCEALMENT];

/** The part of an actor's `system.senses` this module reads. */
export interface SensesLike {
  basic?: string | null;
  special?: Partial<Record<string, { value?: boolean | null } | null | undefined>> | null;
}

/** What the attacker's eyes do in poor light. */
export interface AttackerSight {
  lowLight: boolean;
  darkvision: boolean;
}

/** Everything `computeConcealment` reads from the canvas, gathered once per attacker/target pair. */
export interface ConcealmentInputs {
  /** The attacker detects the target with seeAll or feelTremor (blindsight, tremorsense, truesight). */
  detectedBySpecialSense: boolean;
  /** The attacker detects the target with any of its detection modes (what dnd4e tests). */
  detected: boolean;
  /**
   * The attacker detects the target without the presence sense. Presence only tells where a creature is; it must not
   * count as seeing it (a target behind a wall that passes sound is still totally concealed).
   */
  detectedIgnoringPresence: boolean;
  /** The highest OBSCUREMENT level of the target's obscuredTerrain regions whose conditions apply to the attacker. */
  obscurement: number;
  /** Distance in squares between attacker and target (only read for heavy obscurement). */
  distance: number;
  /** The target's LIGHT_LEVEL. */
  light: number;
}

/** Sight from the basic sense (`senses.basic`, where the migration puts lv/dv) and from any special sense entry. */
export function attackerSight(senses: SensesLike | null | undefined): AttackerSight {
  const basic = senses?.basic ?? "nv";
  const special = senses?.special ?? {};
  const darkvision = basic === "dv" || special.dv?.value === true;
  const lowLight = darkvision || basic === "lv" || special.lv?.value === true;
  return { lowLight, darkvision };
}

/** The sight dnd4e 0.9.3's computeConcealment sees: only `senses.special.lv/dv.value`. */
export function legacySystemSight(senses: SensesLike | null | undefined): AttackerSight {
  const special = senses?.special ?? {};
  return { lowLight: special.lv?.value === true, darkvision: special.dv?.value === true };
}

function obscurementConcealment(obscurement: number, distance: number): ConcealmentLevel {
  switch (obscurement) {
    case OBSCUREMENT.LIGHT:
      return CONCEALMENT.PARTIAL;
    case OBSCUREMENT.HEAVY:
      return distance >= 0 && distance <= 1 ? CONCEALMENT.PARTIAL : CONCEALMENT.TOTAL;
    case OBSCUREMENT.TOTAL:
      return CONCEALMENT.TOTAL;
    default:
      return CONCEALMENT.NONE;
  }
}

/** dnd4e 0.9.3 `utils.computeConcealment`, decision for decision. */
export function systemConcealment(inputs: ConcealmentInputs, sight: AttackerSight): ConcealmentLevel {
  if (inputs.detectedBySpecialSense) return CONCEALMENT.NONE;
  if (!inputs.detected) return CONCEALMENT.TOTAL;
  const level = obscurementConcealment(inputs.obscurement, inputs.distance);
  if (level === CONCEALMENT.TOTAL) return level;
  switch (inputs.light) {
    case LIGHT_LEVEL.DARK:
      // The system keeps NONE for darkvision only without obscurement; light obscurement in darkness becomes TOTAL.
      return sight.darkvision && level === CONCEALMENT.NONE ? CONCEALMENT.NONE : CONCEALMENT.TOTAL;
    case LIGHT_LEVEL.DIM:
      if ((sight.darkvision || sight.lowLight) && level === CONCEALMENT.NONE) return CONCEALMENT.NONE;
      return CONCEALMENT.PARTIAL;
    default:
      return level;
  }
}

/** The 4e rule: the worse of obscurement and light, with dim light excused by low-light and darkness by darkvision. */
export function correctedConcealment(inputs: ConcealmentInputs, sight: AttackerSight): ConcealmentLevel {
  if (inputs.detectedBySpecialSense) return CONCEALMENT.NONE;
  if (!inputs.detectedIgnoringPresence) return CONCEALMENT.TOTAL;
  const obscured = obscurementConcealment(inputs.obscurement, inputs.distance);
  let fromLight: ConcealmentLevel = CONCEALMENT.NONE;
  if (inputs.light === LIGHT_LEVEL.DARK && !sight.darkvision) fromLight = CONCEALMENT.TOTAL;
  else if (inputs.light === LIGHT_LEVEL.DIM && !sight.lowLight && !sight.darkvision) fromLight = CONCEALMENT.PARTIAL;
  return Math.max(obscured, fromLight) as ConcealmentLevel;
}

/** The parts of the attack that decide whether a concealment level turns into a bonus (dice.mjs). */
export interface ConcealContext {
  /** The target has the "concealedTotal" status. */
  statusTotal: boolean;
  /** The target has the "concealed" status. */
  statusPartial: boolean;
  /** The power is a close or area attack; dnd4e then applies no concealment penalty. */
  closeOrArea: boolean;
}

export interface ConcealFlags {
  conceal: boolean;
  concealTotal: boolean;
}

/** The `shouldApply` values dnd4e derives from a concealment level (dice.mjs, both attack paths). */
export function concealFlags(level: ConcealmentLevel, context: ConcealContext): ConcealFlags {
  if (context.closeOrArea) return { conceal: false, concealTotal: false };
  const concealTotal = context.statusTotal || level === CONCEALMENT.TOTAL;
  const conceal = !concealTotal && (context.statusPartial || level === CONCEALMENT.PARTIAL);
  return { conceal, concealTotal };
}

/** A common attack bonus entry as dnd4e passes it to `dnd4e.evaluateCommonAttackBonuses`. */
export interface BonusEntry {
  shouldApply: boolean;
  value: number;
}

export type BonusMap = Partial<Record<string, BonusEntry>>;

/**
 * Flip only the concealment flags whose system value differs from the corrected one, so flags set for other reasons
 * (macros, statuses) stay as they are and the −2 / −5 entries are never counted twice.
 * @returns true when a flag changed
 */
export function applyCorrection(bonuses: BonusMap, systemFlags: ConcealFlags, correctFlags: ConcealFlags): boolean {
  let changed = false;
  for (const key of ["conceal", "concealTotal"] as const) {
    const entry = bonuses[key];
    if (!entry || systemFlags[key] === correctFlags[key]) continue;
    entry.shouldApply = correctFlags[key];
    changed = true;
  }
  return changed;
}
