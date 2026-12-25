import type { Dnd4eGlobal, Dnd4eSenseConfig } from "./types/dnd4e.js";

declare global {
  interface CONFIG {
    DND4E: {
      senses: Record<string, Dnd4eSenseConfig | undefined>;
      CONCEALMENT: Record<string, number>;
      LIGHT_LEVEL: Record<string, number>;
      OBSCUREMENT: Record<string, number>;
    };
  }

  const dnd4e: Dnd4eGlobal;
}

declare module "fvtt-types/configuration" {
  export interface SettingConfig {
    "dnd4e-low-light.concealmentFix": boolean;
    "dnd4e-low-light.lowLightVision": boolean;
    "dnd4e-low-light.lightLevelFromDarkness": boolean;
    "dnd4e-low-light.darknessBrightMax": number;
    "dnd4e-low-light.darknessDimMax": number;
    "dnd4e-low-light.presence": boolean;
    "dnd4e-low-light.presenceRange": number;
    "dnd4e-low-light.sneak": boolean;
    "dnd4e.dynamicAutomation": boolean;
  }
}

export {};
