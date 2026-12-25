/**
 * Pure rules for the "presence" detection mode: a creature knows where other creatures are (by sound) even when it
 * cannot see them, unless they are hidden with Stealth. 4e: invisible is not hidden, so invisible creatures count.
 */

export const PRESENCE_MODE_ID = "presence";

/** dnd4e actor types that make noise and can be sensed. Hazards (traps) are left out. */
export const PRESENCE_ACTOR_TYPES: readonly string[] = ["Player Character", "NPC"];

export interface PresenceTarget {
  /** The token is hidden by the GM. */
  hidden: boolean;
  actorType: string | null;
  statuses: ReadonlySet<string>;
}

export interface PresenceViewer {
  statuses: ReadonlySet<string>;
}

export interface PresenceStatusIds {
  /** 4e Stealth: the creature's position is unknown. */
  hidden: string;
  deafened: string;
  defeated: string;
}

export const DEFAULT_PRESENCE_STATUS_IDS: PresenceStatusIds = { hidden: "hidden", deafened: "deafened", defeated: "dead" };

/** Can the viewer sense this target's presence (before range and sound walls)? */
export function canSensePresence(
  viewer: PresenceViewer,
  target: PresenceTarget,
  ids: PresenceStatusIds = DEFAULT_PRESENCE_STATUS_IDS
): boolean {
  if (target.hidden) return false;
  if (!target.actorType || !PRESENCE_ACTOR_TYPES.includes(target.actorType)) return false;
  if (target.statuses.has(ids.hidden) || target.statuses.has(ids.defeated)) return false;
  return !viewer.statuses.has(ids.deafened);
}

/** The mode's range in scene distance units: `squares` grid squares, or unlimited for 0 or less. */
export function presenceRange(squares: number, gridDistance: number): number {
  if (!Number.isFinite(squares) || squares <= 0) return Infinity;
  return squares * gridDistance;
}

/** The token parts the presence look hides; the mesh is replaced by the smoke filter, the border and target marks stay. */
export const PRESENCE_HIDDEN_PARTS = ["nameplate", "bars", "effects", "tooltip", "levelIndicator"] as const;

/** Is `point` the same canvas point as `center` (within a pixel)? Used to match floating text to a token. */
export function isAtPoint(center: { x: number; y: number }, point: { x: number; y: number } | null | undefined): boolean {
  if (!point) return false;
  return Math.abs(center.x - point.x) < 1 && Math.abs(center.y - point.y) < 1;
}
