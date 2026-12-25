import { MODULE_ID, PRESENCE_RANGE_SETTING, PRESENCE_SETTING } from "./constants.js";
import { PRESENCE_HIDDEN_PARTS, PRESENCE_MODE_ID, canSensePresence, isAtPoint, presenceRange } from "./presence.js";
import type { PresenceStatusIds } from "./presence.js";
import { extendLazyConfig } from "./lazy-config.js";

/* -------------------------------------------- */
/*  Minimal shapes of the core objects used     */
/* -------------------------------------------- */

interface Point {
  x: number;
  y: number;
}

interface TokenDocumentLike {
  hidden: boolean;
  level: string | null;
  actor: { type: string; statuses: Set<string> } | null;
  parent: { grid: { distance: number } } | null;
  detectionModes: Record<string, { enabled: boolean; range: number } | undefined>;
}

interface TokenObjectLike {
  document: TokenDocumentLike;
  detectionFilter: unknown;
  controlled: boolean;
  alpha: number;
  mesh: { alpha: number } | null;
  [part: string]: unknown;
}

interface VisionSourceLike {
  object: { document: TokenDocumentLike } | null;
}

interface DetectionModeInstance {
  type: number;
}

type DetectionModeCtor = (new (data: Record<string, unknown>) => DetectionModeInstance) & {
  DETECTION_TYPES: { SOUND: number };
  _testCollision: (source: unknown, test: unknown, config: Record<string, unknown>) => boolean;
};

interface FilterInstance {
  uniforms: Record<string, unknown>;
  animated: boolean;
}

type FilterCtor = (new (...args: never[]) => FilterInstance) & {
  create: (uniforms?: Record<string, unknown>) => FilterInstance;
};

interface FilterManagerLike {
  applyFilter: (filter: unknown, input: unknown, output: unknown, clear: unknown) => void;
}

function statusIds(): PresenceStatusIds {
  const special = CONFIG.specialStatusEffects as unknown as Record<string, string | undefined>;
  return { hidden: "hidden", deafened: "deafened", defeated: special.DEFEATED ?? "dead" };
}

/* -------------------------------------------- */
/*  Smoke filter                                */
/* -------------------------------------------- */

const SMOKE_FRAGMENT = `
precision mediump float;
varying vec2 vFilterCoord;
uniform float time;
uniform vec3 darkColor;
uniform vec3 lightColor;
uniform float strength;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec2 c = vFilterCoord - 0.5;
  float d = length(c) * 2.0;
  float t = time * 0.00035;
  float n1 = fbm(c * 3.5 + vec2(t, -0.7 * t));
  float n2 = fbm(c * 6.0 - vec2(1.3 * t, 0.4 * t) + n1);
  float edge = 1.0 - smoothstep(0.6 + 0.25 * n1, 0.97 + 0.05 * n2, d);
  float density = clamp(edge * (0.8 + 0.35 * n2), 0.0, 1.0) * strength;
  vec3 color = mix(darkColor, lightColor, smoothstep(0.35, 0.8, n2));
  gl_FragColor = vec4(color * density, density);
}`;

let smokeFilter: FilterInstance | null = null;

/** An animated dark smoke that fills the token's bounds and ignores the token art, so its shape is not revealed. */
function getSmokeFilter(): FilterInstance {
  if (smokeFilter) return smokeFilter;
  const filters = foundry.canvas.rendering.filters as unknown as Record<string, unknown>;
  const Outline = filters.OutlineOverlayFilter as unknown as FilterCtor & { _createVertexShader: () => string };
  class SmokeFilter extends (filters.AbstractBaseFilter as unknown as FilterCtor) {
    static get defaultUniforms() {
      return { time: 0, darkColor: [0.03, 0.03, 0.05], lightColor: [0.2, 0.18, 0.26], strength: 0.95 };
    }
    static _createVertexShader(): string {
      return Outline._createVertexShader();
    }
    static _createFragmentShader(): string {
      return SMOKE_FRAGMENT;
    }
    override animated = true;
    apply(filterManager: FilterManagerLike, input: unknown, output: unknown, clear: unknown): void {
      const app = canvas?.app as unknown as { ticker: { lastTime: number } } | undefined;
      const photosensitive = (canvas as unknown as { photosensitiveMode?: boolean } | null)?.photosensitiveMode;
      this.uniforms.time = this.animated && !photosensitive ? (app?.ticker.lastTime ?? 0) : 0;
      filterManager.applyFilter(this, input, output, clear);
    }
  }
  smokeFilter = (SmokeFilter as unknown as FilterCtor).create();
  return smokeFilter;
}

/* -------------------------------------------- */
/*  Detection mode                              */
/* -------------------------------------------- */

function createPresenceMode(): DetectionModeInstance {
  const Base = foundry.canvas.perception.DetectionMode as unknown as DetectionModeCtor;
  const Token = foundry.canvas.placeables.Token as unknown as abstract new (...args: never[]) => unknown;
  class PresenceDetectionMode extends Base {
    static getDetectionFilter(): FilterInstance {
      return getSmokeFilter();
    }
    _canDetect(visionSource: VisionSourceLike, target: unknown, level?: { id: string } | null): boolean {
      if (!(target instanceof Token)) return false;
      const viewer = visionSource.object?.document;
      const tokenDoc = (target as TokenObjectLike).document;
      if (!viewer || !tokenDoc.actor) return false;
      // Presence stays on the viewer's own level, like core tremorsense in pf2e.
      if (level && viewer.level && level.id !== viewer.level) return false;
      return canSensePresence(
        { statuses: viewer.actor?.statuses ?? new Set() },
        { hidden: tokenDoc.hidden, actorType: tokenDoc.actor.type, statuses: tokenDoc.actor.statuses },
        statusIds()
      );
    }
    _testLOS(visionSource: unknown, _mode: unknown, _target: unknown, test: unknown): boolean {
      // Sound walls block presence; same collision test pf2e uses for hearing.
      const config = { type: "sound", edgeDirectionMode: CONST.EDGE_DIRECTION_MODES.REVERSED, useThreshold: true };
      return !Base._testCollision(visionSource, test, config);
    }
  }
  return new PresenceDetectionMode({
    id: PRESENCE_MODE_ID,
    label: "DND4ELL.DetectionMode.Presence",
    type: Base.DETECTION_TYPES.SOUND,
    walls: true,
    angle: false,
    tokenConfig: false,
  });
}

/* -------------------------------------------- */
/*  Token wiring                                */
/* -------------------------------------------- */

/** Give every creature token the presence mode during data preparation (prepared data only, nothing is saved). */
function patchDetectionModes(): void {
  const proto = CONFIG.Token.documentClass.prototype as unknown as { _prepareDetectionModes: (this: TokenDocumentLike) => void };
  const original = proto._prepareDetectionModes;
  const squares = game.settings?.get(MODULE_ID, PRESENCE_RANGE_SETTING) ?? 0;
  proto._prepareDetectionModes = function (this: TokenDocumentLike) {
    original.call(this);
    if (!this.actor) return;
    const range = presenceRange(squares, this.parent?.grid.distance ?? 1);
    this.detectionModes[PRESENCE_MODE_ID] = { enabled: true, range };
  };
}

const zeroedMeshes = new WeakSet();

/** Is this token currently shown only through presence? */
export function shownByPresence(token: TokenObjectLike): boolean {
  return !token.controlled && token.detectionFilter !== null && token.detectionFilter === smokeFilter;
}

function applyPresenceLook(token: TokenObjectLike): void {
  const mesh = token.mesh;
  if (shownByPresence(token)) {
    for (const part of PRESENCE_HIDDEN_PARTS) {
      const display = token[part] as { visible: boolean } | undefined;
      if (display) display.visible = false;
    }
    // The art in the primary group would show in unlit areas inside line of sight; the smoke is drawn separately.
    if (mesh) {
      mesh.alpha = 0;
      zeroedMeshes.add(mesh);
    }
  } else if (mesh && zeroedMeshes.has(mesh)) {
    zeroedMeshes.delete(mesh);
    mesh.alpha = token.alpha * (token.document as unknown as { alpha: number }).alpha;
  }
}

function patchTokenRefresh(): void {
  const proto = CONFIG.Token.objectClass.prototype as unknown as Record<string, (this: TokenObjectLike, ...args: unknown[]) => unknown>;
  for (const method of ["_refreshVisibility", "_refreshState"]) {
    const original = proto[method];
    if (!original) continue;
    proto[method] = function (this: TokenObjectLike, ...args: unknown[]) {
      const result = original.apply(this, args);
      applyPresenceLook(this);
      return result;
    };
  }
}

/**
 * Core status text (ActiveEffect#_displayScrollingStatus) and dnd4e damage numbers float at the token's centre
 * whenever the token is visible, which a smoke token is. Drop text placed on a token shown only through presence.
 */
function patchScrollingText(): void {
  const groups = foundry.canvas.groups as unknown as Record<string, { prototype: Record<string, unknown> } | undefined>;
  const proto = groups.InterfaceCanvasGroup?.prototype;
  const original = proto?.createScrollingText as ((this: unknown, origin: Point, ...rest: unknown[]) => unknown) | undefined;
  if (!proto || !original) return;
  proto.createScrollingText = function (this: unknown, origin: Point, ...rest: unknown[]) {
    const tokens = (canvas?.tokens?.placeables ?? []) as unknown as (TokenObjectLike & { center: Point })[];
    const onSmoke = tokens.some((token) => shownByPresence(token) && isAtPoint(token.center, origin));
    if (onSmoke) return Promise.resolve(null);
    return original.call(this, origin, ...rest);
  };
}

export function presenceEnabled(): boolean {
  return game.settings?.get(MODULE_ID, PRESENCE_SETTING) ?? false;
}

export function registerPresence(): void {
  extendLazyConfig(CONFIG.Canvas as unknown as Record<string, unknown>, "detectionModes", (modes) => {
    modes[PRESENCE_MODE_ID] ??= createPresenceMode();
  });
  patchDetectionModes();
  patchTokenRefresh();
  patchScrollingText();
  // Core refreshes vision for invisibility only; presence also depends on hidden, deafened and defeated. dnd4e
  // statuses on unlinked tokens do not reach applyTokenStatusEffect, so watch the effects themselves.
  const onEffect = (effect: { statuses?: Set<string> }) => {
    const ids = statusIds();
    const statuses = effect.statuses ?? new Set<string>();
    if ([ids.hidden, ids.deafened, ids.defeated].some((id) => statuses.has(id))) {
      canvas?.perception.update({ refreshVision: true });
    }
  };
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook as never, onEffect as never);
}
