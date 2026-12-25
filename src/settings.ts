import {
  CONCEALMENT_FIX_SETTING,
  DARKNESS_BRIGHT_MAX_SETTING,
  DARKNESS_DIM_MAX_SETTING,
  LIGHT_LEVEL_SETTING,
  LOW_LIGHT_VISION_SETTING,
  MODULE_ID,
  PRESENCE_RANGE_SETTING,
  PRESENCE_SETTING,
  SNEAK_SETTING,
} from "./constants.js";
import { DEFAULT_DARKNESS_BANDS } from "./light-level.js";

export function registerSettings(): void {
  game.settings?.register(MODULE_ID, CONCEALMENT_FIX_SETTING, {
    name: "DND4ELL.Settings.ConcealmentFix.Name",
    hint: "DND4ELL.Settings.ConcealmentFix.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });
  game.settings?.register(MODULE_ID, LOW_LIGHT_VISION_SETTING, {
    name: "DND4ELL.Settings.LowLightVision.Name",
    hint: "DND4ELL.Settings.LowLightVision.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true,
  });
  game.settings?.register(MODULE_ID, LIGHT_LEVEL_SETTING, {
    name: "DND4ELL.Settings.LightLevel.Name",
    hint: "DND4ELL.Settings.LightLevel.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });
  game.settings?.register(MODULE_ID, DARKNESS_BRIGHT_MAX_SETTING, {
    name: "DND4ELL.Settings.DarknessBrightMax.Name",
    hint: "DND4ELL.Settings.DarknessBrightMax.Hint",
    scope: "world",
    config: true,
    type: Number,
    range: { min: 0, max: 1, step: 0.01 },
    default: DEFAULT_DARKNESS_BANDS.brightMax,
  });
  game.settings?.register(MODULE_ID, DARKNESS_DIM_MAX_SETTING, {
    name: "DND4ELL.Settings.DarknessDimMax.Name",
    hint: "DND4ELL.Settings.DarknessDimMax.Hint",
    scope: "world",
    config: true,
    type: Number,
    range: { min: 0, max: 1, step: 0.01 },
    default: DEFAULT_DARKNESS_BANDS.dimMax,
  });
  game.settings?.register(MODULE_ID, PRESENCE_SETTING, {
    name: "DND4ELL.Settings.Presence.Name",
    hint: "DND4ELL.Settings.Presence.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true,
  });
  game.settings?.register(MODULE_ID, PRESENCE_RANGE_SETTING, {
    name: "DND4ELL.Settings.PresenceRange.Name",
    hint: "DND4ELL.Settings.PresenceRange.Hint",
    scope: "world",
    config: true,
    type: Number,
    default: 0,
    requiresReload: true,
  });
  game.settings?.register(MODULE_ID, SNEAK_SETTING, {
    name: "DND4ELL.Settings.Sneak.Name",
    hint: "DND4ELL.Settings.Sneak.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true,
  });
}
