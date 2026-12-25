import { DARKNESS_BRIGHT_MAX_SETTING, DARKNESS_DIM_MAX_SETTING, LIGHT_LEVEL_SETTING, MODULE_ID } from "./constants.js";
import { computeLightLevel, normalizeBands } from "./light-level.js";
import type { LightLevelInputs, LitBy } from "./light-level.js";

interface Point {
  x: number;
  y: number;
}

/** The parts of a core light source this module reads. */
interface LightSourceLike {
  active: boolean;
  data: { x: number; y: number };
  ratio: number;
  shape: { contains: (x: number, y: number) => boolean; config: { radius: number } };
}

/** The parts of the core EffectsCanvasGroup this module reads. */
interface EffectsLike {
  lightSources: Iterable<LightSourceLike>;
  getDarknessLevel: (point: Point & { elevation: number }) => number;
  testInsideDarkness: (point: Point & { elevation: number }) => boolean;
}

interface TokenLike {
  center: Point;
  document: {
    elevation: number;
    parent: { environment: { globalLight: { enabled: boolean; darkness: { min: number; max: number } } } } | null;
  };
}

interface ClockwiseSweepLike {
  create: (origin: Point, config: { type: string; boundaryShapes: unknown[] }) => { contains: (x: number, y: number) => boolean };
}

/** Same bright-radius test as dnd4e's lightLevel: the light's sweep clipped to its bright circle. */
function inBrightRadius(light: LightSourceLike, point: Point): boolean {
  const { x, y } = light.data;
  const sweep = foundry.canvas.geometry.ClockwiseSweepPolygon as unknown as ClockwiseSweepLike;
  const bright = sweep.create({ x, y }, {
    type: "light",
    boundaryShapes: [new PIXI.Circle(x, y, light.ratio * light.shape.config.radius)],
  });
  return bright.contains(point.x, point.y);
}

export function gatherLightInputs(token: TokenLike): LightLevelInputs {
  const effects = canvas?.effects as unknown as EffectsLike;
  const globalLightClass = foundry.canvas.sources.GlobalLightSource as unknown as abstract new (...args: never[]) => unknown;
  const point = { ...token.center, elevation: token.document.elevation };
  const environment = token.document.parent?.environment;
  const lights: LitBy[] = [];
  for (const light of effects.lightSources) {
    if (!light.active || light instanceof globalLightClass) continue;
    if (!light.shape.contains(point.x, point.y)) continue;
    lights.push({ inBright: () => inBrightRadius(light, point) });
  }
  return {
    globalLight: {
      enabled: environment?.globalLight.enabled ?? false,
      min: environment?.globalLight.darkness.min ?? 0,
      max: environment?.globalLight.darkness.max ?? 1,
    },
    darkness: effects.getDarknessLevel(point),
    inDarknessSource: effects.testInsideDarkness(point),
    lights,
  };
}

function currentBands() {
  return normalizeBands({
    brightMax: game.settings?.get(MODULE_ID, DARKNESS_BRIGHT_MAX_SETTING) ?? 0.45,
    dimMax: game.settings?.get(MODULE_ID, DARKNESS_DIM_MAX_SETTING) ?? 0.8,
  });
}

/**
 * Replace dnd4e's `Token4e#lightLevel` getter (only read by `utils.computeConcealment`). With the setting off, or if
 * anything throws, the system's own getter answers.
 */
export function patchLightLevel(): void {
  let proto: object | null = CONFIG.Token.objectClass.prototype as object;
  let descriptor: (Omit<PropertyDescriptor, "get"> & { get?: (this: unknown) => number }) | undefined;
  while (proto && !(descriptor = Object.getOwnPropertyDescriptor(proto, "lightLevel"))) proto = Object.getPrototypeOf(proto) as object | null;
  const original = descriptor?.get;
  if (!proto || !original) {
    console.warn(`${MODULE_ID} | Token4e#lightLevel not found, light level patch skipped`);
    return;
  }
  Object.defineProperty(proto, "lightLevel", {
    configurable: true,
    enumerable: descriptor?.enumerable ?? false,
    get(this: TokenLike) {
      if (!game.settings?.get(MODULE_ID, LIGHT_LEVEL_SETTING)) return original.call(this);
      try {
        return computeLightLevel(gatherLightInputs(this), currentBands());
      } catch (error) {
        console.error(`${MODULE_ID} | light level failed, using the system's`, error);
        return original.call(this);
      }
    },
  });
}
