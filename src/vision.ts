import { LOW_LIGHT_VISION_MODE, MODULE_ID } from "./constants.js";
import { extendLazyConfig } from "./lazy-config.js";
import type { Dnd4eSenseConfig } from "./types/dnd4e.js";

/** CONST.LIGHTING_LEVELS (Foundry v14 common/constants.mjs). */
const LIGHTING_LEVELS = { DIM: 1, BRIGHT: 2 } as const;

/**
 * VisionMode data for 4e low-light vision: dim light is perceived as bright, in full colour (no canvas shader, no
 * tint, no desaturation), and unlit areas stay dark because the mode grants no sight range of its own.
 */
export function lowLightVisionModeData(label: string): Record<string, unknown> {
  return {
    id: LOW_LIGHT_VISION_MODE,
    label,
    tokenConfig: true,
    lighting: {
      levels: { [LIGHTING_LEVELS.DIM]: LIGHTING_LEVELS.BRIGHT },
    },
    vision: {
      darkness: { adaptive: true },
      defaults: { attenuation: 0, contrast: 0, saturation: 0, brightness: 0 },
    },
  };
}

/** Point the dnd4e low-light sense at the lowLight vision mode; returns the previous mode. */
export function wireLowLightSense(senses: Record<string, Dnd4eSenseConfig | undefined>): string | null {
  const lv = senses.lv;
  if (!lv) return null;
  const previous = lv.visionMode ?? null;
  lv.visionMode = LOW_LIGHT_VISION_MODE;
  return previous;
}

type VisionModeCtor = new (data: Record<string, unknown>) => object;

/** Add the lowLight vision mode to CONFIG.Canvas.visionModes. */
export function registerLowLightVisionMode(): void {
  extendLazyConfig(CONFIG.Canvas as unknown as Record<string, unknown>, "visionModes", (modes) => {
    if (modes[LOW_LIGHT_VISION_MODE]) return;
    const VisionMode = foundry.canvas.perception.VisionMode as unknown as VisionModeCtor;
    modes[LOW_LIGHT_VISION_MODE] = new VisionMode(lowLightVisionModeData("DND4ELL.VisionMode"));
  });
}

export function registerLowLightVision(): void {
  registerLowLightVisionMode();
  const previous = wireLowLightSense(CONFIG.DND4E.senses);
  if (previous === null) console.warn(`${MODULE_ID} | CONFIG.DND4E.senses.lv not found, low-light vision not wired`);
}
