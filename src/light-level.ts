/**
 * Pure light-level logic for dnd4e's `Token4e#lightLevel`. With global light on, the scene's darkness at the token
 * decides the level (a lit-for-orientation night scene still fights in darkness); light sources only raise it.
 */
import { LIGHT_LEVEL } from "./constants.js";

export type LightLevel = (typeof LIGHT_LEVEL)[keyof typeof LIGHT_LEVEL];

/** Darkness bands for global light: darkness ≤ brightMax is bright, below dimMax is dim, from dimMax on it is dark. */
export interface DarknessBands {
  brightMax: number;
  dimMax: number;
}

export const DEFAULT_DARKNESS_BANDS: DarknessBands = { brightMax: 0.45, dimMax: 0.8 };

/** A light source whose shape contains the point. */
export interface LitBy {
  /** The point lies inside the source's bright radius. Evaluated only when it can still change the result. */
  inBright: () => boolean;
}

export interface LightLevelInputs {
  globalLight: {
    enabled: boolean;
    /** The global light's darkness activation range (core: environment.globalLight.darkness). */
    min: number;
    max: number;
  };
  /** Darkness level at the point, after darkness-level regions (core: canvas.effects.getDarknessLevel). */
  darkness: number;
  /** The point lies inside an active darkness source. */
  inDarknessSource: boolean;
  /** Active, non-global light sources whose shape contains the point. */
  lights: readonly LitBy[];
}

/** Keep bands inside [0, 1] and ordered. */
export function normalizeBands(bands: DarknessBands): DarknessBands {
  const clamp = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const brightMax = clamp(bands.brightMax);
  return { brightMax, dimMax: Math.max(brightMax, clamp(bands.dimMax)) };
}

/** The light level global light gives at a darkness level. */
export function globalLightLevel(darkness: number, bands: DarknessBands): LightLevel {
  if (darkness <= bands.brightMax) return LIGHT_LEVEL.BRIGHT;
  if (darkness < bands.dimMax) return LIGHT_LEVEL.DIM;
  return LIGHT_LEVEL.DARK;
}

/**
 * Global light counts where core lets it light the point (enabled, darkness inside its activation range) and no
 * darkness source covers the point; its level comes from the darkness bands. A light source raises the result to
 * bright inside its bright radius and to at least dim elsewhere in its shape.
 */
export function computeLightLevel(inputs: LightLevelInputs, bands: DarknessBands): LightLevel {
  const { globalLight, darkness } = inputs;
  let level: LightLevel = LIGHT_LEVEL.DARK;
  const globalActive = globalLight.enabled && !inputs.inDarknessSource
    && darkness >= globalLight.min && darkness <= globalLight.max;
  if (globalActive) level = globalLightLevel(darkness, bands);
  for (const light of inputs.lights) {
    if (level === LIGHT_LEVEL.BRIGHT) break;
    if (light.inBright()) return LIGHT_LEVEL.BRIGHT;
    level = LIGHT_LEVEL.DIM;
  }
  return level;
}
