export const MODULE_ID = "dnd4e-low-light";

/** World setting: correct the system's automatic concealment for low-light and darkvision attackers. */
export const CONCEALMENT_FIX_SETTING = "concealmentFix";

/** World setting: give low-light tokens the "lowLight" vision mode instead of the system's darkvision mode. */
export const LOW_LIGHT_VISION_SETTING = "lowLightVision";

/** World setting: derive dnd4e's target light level from the scene darkness when global light is on. */
export const LIGHT_LEVEL_SETTING = "lightLevelFromDarkness";

/** World setting: with global light on, darkness up to this value counts as bright light. */
export const DARKNESS_BRIGHT_MAX_SETTING = "darknessBrightMax";

/** World setting: with global light on, darkness below this value counts as dim light, from it on as darkness. */
export const DARKNESS_DIM_MAX_SETTING = "darknessDimMax";

/** World setting: creatures sense unseen, unhidden creatures and see them as dark smoke they can target. */
export const PRESENCE_SETTING = "presence";

/** World setting: range of the presence sense in squares, 0 for unlimited. */
export const PRESENCE_RANGE_SETTING = "presenceRange";

/** World setting: roll Stealth when a token gets the Sneaking status and hide it from enemies who fail to notice it. */
export const SNEAK_SETTING = "sneak";

/** Id of the vision mode this module registers in CONFIG.Canvas.visionModes. */
export const LOW_LIGHT_VISION_MODE = "lowLight";

/** dnd4e's CONFIG.DND4E.CONCEALMENT values (config.mjs). */
export const CONCEALMENT = { NONE: 0, PARTIAL: 1, TOTAL: 2 } as const;

/** dnd4e's CONFIG.DND4E.LIGHT_LEVEL values (config.mjs). */
export const LIGHT_LEVEL = { DARK: 0, DIM: 1, BRIGHT: 2 } as const;

/** dnd4e's CONFIG.DND4E.OBSCUREMENT values (config.mjs). */
export const OBSCUREMENT = { NONE: 0, LIGHT: 1, HEAVY: 2, TOTAL: 3 } as const;

/** Range types for which dnd4e never applies concealment penalties (dice.mjs). */
export const CLOSE_OR_AREA_RANGE_TYPES: readonly string[] = ["closeBurst", "closeBlast", "rangeBurst", "rangeBlast"];
