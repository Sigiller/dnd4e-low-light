import { evaluateConcealment, registerConcealmentFix } from "./concealment-hook.js";
import { LOW_LIGHT_VISION_SETTING, MODULE_ID, PRESENCE_SETTING, SNEAK_SETTING } from "./constants.js";
import { patchLightLevel } from "./light-level-patch.js";
import { registerPresence } from "./presence-canvas.js";
import { registerSneak } from "./sneak-canvas.js";
import { registerSettings } from "./settings.js";
import type { Token4eLike } from "./types/dnd4e.js";
import { registerLowLightVision } from "./vision.js";

// Runs after the dnd4e system's init hook, which sets CONFIG.DND4E.
Hooks.once("init", () => {
  if (game.system?.id !== "dnd4e") {
    console.warn(`${MODULE_ID} | Requires the dnd4e system, module disabled`);
    return;
  }
  registerSettings();
  if (game.settings?.get(MODULE_ID, LOW_LIGHT_VISION_SETTING)) registerLowLightVision();
  registerConcealmentFix();
  patchLightLevel();
  if (game.settings?.get(MODULE_ID, PRESENCE_SETTING)) registerPresence();
  // After presence: sneaking wraps every detection mode, the presence mode included.
  if (game.settings?.get(MODULE_ID, SNEAK_SETTING)) registerSneak();

  const module = game.modules?.get(MODULE_ID) as { api?: unknown } | undefined;
  if (module) {
    module.api = {
      /** Concealment dnd4e computes vs the corrected value for an attacker/target token pair. */
      evaluateConcealment: (attacker: Token4eLike, target: Token4eLike) =>
        evaluateConcealment(attacker, target, (a, b) => dnd4e.utils.computeDistance(a, b)),
    };
  }
});
