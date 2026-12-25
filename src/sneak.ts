/**
 * Pure rules for sneaking (Rules Compendium p. 152, Stealth): a Stealth check opposed by the passive Perception of
 * each enemy present. Cover and concealment are relative to each enemy and often granted by unautomated powers, so
 * the GM or player decides when a creature sneaks; the module only rolls and records who failed to notice it.
 */

export const SNEAKING_STATUS = "sneaking";

/** Penalties the roll card offers: none, moved more than 2 squares, ran. */
export const SNEAK_PENALTIES = [0, -5, -10] as const;
export type SneakPenalty = (typeof SNEAK_PENALTIES)[number];

export function isSneakPenalty(value: unknown): value is SneakPenalty {
  return SNEAK_PENALTIES.includes(value as SneakPenalty);
}

/** CONST.TOKEN_DISPOSITIONS. */
export const DISPOSITIONS = { SECRET: -2, HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 } as const;

/** Dispositions that count as enemies of a sneaker: the opposite side; a neutral or secret sneaker hides from both. */
export function enemyDispositions(sneaker: number): readonly number[] {
  if (sneaker === DISPOSITIONS.FRIENDLY) return [DISPOSITIONS.HOSTILE];
  if (sneaker === DISPOSITIONS.HOSTILE) return [DISPOSITIONS.FRIENDLY];
  return [DISPOSITIONS.FRIENDLY, DISPOSITIONS.HOSTILE];
}

export interface SneakObserver {
  tokenId: string;
  name: string;
  /** Passive Perception (10 + Perception modifier + passive bonuses). */
  passive: number;
}

export interface SneakCheck {
  /** d20 + Stealth modifier, before the penalty. */
  base: number;
  /** Stealth check modifier, shown on the card. */
  stealthMod: number;
  penalty: number;
}

export function sneakTotal(check: SneakCheck): number {
  return check.base + check.penalty;
}

/**
 * Is the sneaker hidden from this observer? Stealth is opposed by passive Perception, and an observer notices the
 * sneaker only if its passive Perception beats the check (RC p. 152, "Keep Still"), so a tie leaves it hidden.
 */
export function hiddenFromObserver(check: SneakCheck, observer: SneakObserver): boolean {
  return sneakTotal(check) >= observer.passive;
}

export interface SneakOutcome {
  hiddenFrom: SneakObserver[];
  noticedBy: SneakObserver[];
}

export function evaluateSneak(check: SneakCheck, observers: readonly SneakObserver[]): SneakOutcome {
  const outcome: SneakOutcome = { hiddenFrom: [], noticedBy: [] };
  for (const observer of observers) {
    (hiddenFromObserver(check, observer) ? outcome.hiddenFrom : outcome.noticedBy).push(observer);
  }
  return outcome;
}

/** A token that might observe the sneaker. */
export interface ObserverCandidate {
  tokenId: string;
  disposition: number;
  actorType: string | null;
  defeated: boolean;
}

/** Enemy creatures that can notice the sneaker: opposite disposition, alive, not a hazard, not the sneaker itself. */
export function isObserverCandidate(candidate: ObserverCandidate, sneakerTokenId: string, sneakerDisposition: number): boolean {
  if (candidate.tokenId === sneakerTokenId || candidate.defeated) return false;
  if (candidate.actorType !== "Player Character" && candidate.actorType !== "NPC") return false;
  return enemyDispositions(sneakerDisposition).includes(candidate.disposition);
}

/** Flag data of a "hidden from" effect on the sneaker's actor. */
export interface HiddenFromFlag {
  sceneId: string;
  sneakerTokenId: string;
  observerTokenId: string;
}

export function isHiddenFromFlag(value: unknown): value is HiddenFromFlag {
  if (!value || typeof value !== "object") return false;
  const flag = value as Record<string, unknown>;
  return typeof flag.sneakerTokenId === "string" && typeof flag.observerTokenId === "string" && typeof flag.sceneId === "string";
}
