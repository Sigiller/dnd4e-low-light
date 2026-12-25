/**
 * Typed cast points for the dnd4e system objects this module reads (dnd4e 0.9.3).
 */
import type { BonusMap, SensesLike } from "../concealment.js";

/** A dnd4e CONFIG.DND4E.senses entry. */
export interface Dnd4eSenseConfig {
  label: string;
  detectionMode?: string;
  grantsSight?: boolean;
  range?: number;
  visionMode?: string;
}

/** The part of an obscuredTerrain region behavior (dnd4e) this module reads. */
export interface ObscuredTerrainBehavior {
  type: string;
  system: {
    level: number;
    evaluateConditions: (token: Token4eLike) => boolean;
  };
}

export interface RegionLike {
  behaviors: Iterable<ObscuredTerrainBehavior>;
}

/** The part of dnd4e's Token4e (canvas/placeables/token.mjs) this module reads. */
export interface Token4eLike {
  actor: { system: { senses?: SensesLike | null }; statuses: Set<string> } | null;
  document: { regions: Iterable<RegionLike> };
  /** dnd4e's environmental light at the token's centre (CONFIG.DND4E.LIGHT_LEVEL). */
  readonly lightLevel: number;
  canDetect: (target: Token4eLike, options?: { modes?: Iterable<string> }) => boolean;
  /** The token document's prepared detection modes, keyed by mode id. */
  detectionModes?: Record<string, unknown>;
}

/** The part of a dnd4e power or weapon Item this module reads. */
export interface Dnd4eItemLike {
  system?: { rangeType?: string | null } | null;
}

/** The `config` argument of the `dnd4e.evaluateCommonAttackBonuses` hook. */
export interface CommonAttackBonusesConfig {
  bonuses: BonusMap;
}

/** The `dnd4e` global the system installs (module/dnd4e.mjs). */
export interface Dnd4eGlobal {
  utils: {
    computeDistance: (token: Token4eLike, target: Token4eLike) => number;
  };
}
