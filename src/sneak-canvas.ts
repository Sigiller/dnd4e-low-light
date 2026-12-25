import { MODULE_ID } from "./constants.js";
import { extendLazyConfig } from "./lazy-config.js";
import { GM_ONLY_CLASS, SNEAK_CARD_CLASS, buildSneakCard } from "./sneak-card.js";
import type { SneakCardLabels } from "./sneak-card.js";
import {
  SNEAKING_STATUS,
  SNEAK_PENALTIES,
  evaluateSneak,
  isHiddenFromFlag,
  isObserverCandidate,
  isSneakPenalty,
} from "./sneak.js";
import type { HiddenFromFlag, SneakCheck, SneakObserver } from "./sneak.js";

/* -------------------------------------------- */
/*  Minimal shapes of the core objects used     */
/* -------------------------------------------- */

interface EffectLike {
  id: string;
  disabled: boolean;
  active: boolean;
  statuses: Set<string>;
  parent: unknown;
  flags: Record<string, Record<string, unknown> | undefined>;
}

interface ActorLike {
  id: string;
  type: string;
  isToken: boolean;
  token: TokenDocLike | null;
  statuses: Set<string>;
  effects: Iterable<EffectLike> & { contents: EffectLike[] };
  system: {
    skills: Record<string, { total: number } | undefined>;
    passive: Record<string, { value: number } | undefined>;
  };
  createEmbeddedDocuments: (type: string, data: object[]) => Promise<unknown>;
  deleteEmbeddedDocuments: (type: string, ids: string[]) => Promise<unknown>;
}

interface TokenDocLike {
  id: string;
  uuid: string;
  name: string;
  disposition: number;
  actorLink: boolean;
  actorId: string | null;
  isOwner: boolean;
  actor: ActorLike | null;
  parent: SceneLike | null;
  flags: Record<string, Record<string, unknown> | undefined>;
  update: (data: object) => Promise<unknown>;
  setFlag: (scope: string, key: string, value: unknown) => Promise<unknown>;
  unsetFlag: (scope: string, key: string) => Promise<unknown>;
}

interface SceneLike {
  id: string;
  tokens: { contents: TokenDocLike[] };
}

interface TokenObjectLike {
  document: TokenDocLike;
  actor: ActorLike | null;
}

interface VisionSourceLike {
  object: TokenObjectLike | null;
}

interface StoredSneak extends SneakCheck {
  d20: number;
  messageId: string | null;
}

interface SneakRequest {
  penalty?: number;
  reroll?: boolean;
  at: number;
}

const SNEAK_FLAG = "sneak";
const REQUEST_FLAG = "sneakRequest";
const CARD_FLAG = "sneakCard";
const HIDDEN_FROM_FLAG = "hiddenFrom";
const HIDDEN_ICON = "systems/dnd4e/icons/statusEffects/hidden.svg";

/** Detection modes a Stealth check cannot fool: tremorsense and true sight (blindsight, truesight in dnd4e). */
const UNFOOLED_MODES = new Set(["feelTremor", "seeAll", "senseAll"]);

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

function isActiveGM(): boolean {
  const users = game.users as unknown as { activeGM?: { isSelf: boolean } | null } | undefined;
  return users?.activeGM?.isSelf ?? false;
}

function localize(key: string): string {
  return game.i18n?.localize(key) ?? key;
}

function format(key: string, data: Record<string, string>): string {
  return game.i18n?.format(key, data) ?? key;
}

function hiddenFromFlag(effect: EffectLike): HiddenFromFlag | null {
  const flag = effect.flags[MODULE_ID]?.[HIDDEN_FROM_FLAG];
  return isHiddenFromFlag(flag) ? flag : null;
}

/** Is `target` (a sneaking token) hidden from `viewerTokenId` by a "hidden from" effect? */
export function isHiddenFrom(target: TokenObjectLike, viewerTokenId: string): boolean {
  const actor = target.actor ?? target.document.actor;
  if (!actor?.statuses.has(SNEAKING_STATUS)) return false;
  for (const effect of actor.effects) {
    if (effect.disabled) continue;
    const flag = hiddenFromFlag(effect);
    if (flag?.sneakerTokenId === target.document.id && flag.observerTokenId === viewerTokenId) return true;
  }
  return false;
}

function labels(): SneakCardLabels {
  return {
    title: "",
    stealth: localize("DND4ELL.Sneak.Stealth"),
    penalty: localize("DND4ELL.Sneak.Penalty"),
    penaltyNames: {
      0: localize("DND4ELL.Sneak.PenaltyNone"),
      [-5]: localize("DND4ELL.Sneak.PenaltyMoved"),
      [-10]: localize("DND4ELL.Sneak.PenaltyRan"),
    },
    penaltyHints: {
      0: localize("DND4ELL.Sneak.PenaltyNoneHint"),
      [-5]: localize("DND4ELL.Sneak.PenaltyMovedHint"),
      [-10]: localize("DND4ELL.Sneak.PenaltyRanHint"),
    },
    reroll: localize("DND4ELL.Sneak.Reroll"),
    hiddenFrom: localize("DND4ELL.Sneak.HiddenFromList"),
    noticedBy: localize("DND4ELL.Sneak.NoticedByList"),
    nobody: localize("DND4ELL.Sneak.Nobody"),
    passive: localize("DND4ELL.Sneak.Passive"),
  };
}

/** The sneaking actor's tokens: its own token if unlinked, otherwise its linked tokens on the active scene. */
function sneakerTokens(actor: ActorLike): TokenDocLike[] {
  if (actor.isToken) return actor.token ? [actor.token] : [];
  const scenes = game.scenes as unknown as { active?: SceneLike | null } | undefined;
  const scene = scenes?.active ?? (canvas?.scene as unknown as SceneLike | null);
  return scene ? scene.tokens.contents.filter((t) => t.actorLink && t.actorId === actor.id) : [];
}

/** Enemies that may notice the sneaker: the scene's encounter if there is one, otherwise the whole scene. */
function observers(sneaker: TokenDocLike): SneakObserver[] {
  const scene = sneaker.parent;
  if (!scene) return [];
  const combats = (game.combats as unknown as { contents: { scene: SceneLike | null; started: boolean; active: boolean; combatants: { contents: { token: TokenDocLike | null }[] } }[] } | undefined)?.contents ?? [];
  const combat = combats.find((c) => c.scene?.id === scene.id && (c.started || c.active));
  const pool = combat
    ? combat.combatants.contents.map((c) => c.token).filter((t): t is TokenDocLike => !!t)
    : scene.tokens.contents;
  const defeated = (CONFIG.specialStatusEffects as unknown as Record<string, string | undefined>).DEFEATED ?? "dead";
  const result: SneakObserver[] = [];
  const seen = new Set<string>();
  for (const token of pool) {
    const actor = token.actor;
    if (!actor || seen.has(token.id)) continue;
    seen.add(token.id);
    const candidate = { tokenId: token.id, disposition: token.disposition, actorType: actor.type, defeated: actor.statuses.has(defeated) };
    if (!isObserverCandidate(candidate, sneaker.id, sneaker.disposition)) continue;
    result.push({
      tokenId: token.id,
      name: token.name,
      passive: actor.system.passive.pasprc?.value ?? 10,
    });
  }
  return result;
}

/* -------------------------------------------- */
/*  GM-side workflow                            */
/* -------------------------------------------- */

async function replaceHiddenFromEffects(token: TokenDocLike, hiddenFrom: SneakObserver[]): Promise<void> {
  const actor = token.actor;
  const scene = token.parent;
  if (!actor || !scene) return;
  const stale = actor.effects.contents.filter((e) => hiddenFromFlag(e)?.sneakerTokenId === token.id).map((e) => e.id);
  if (stale.length) await actor.deleteEmbeddedDocuments("ActiveEffect", stale);
  if (!hiddenFrom.length) return;
  await actor.createEmbeddedDocuments(
    "ActiveEffect",
    hiddenFrom.map((observer) => ({
      name: format("DND4ELL.Sneak.HiddenFrom", { name: observer.name }),
      img: HIDDEN_ICON,
      showIcon: 0,
      description: localize("DND4ELL.Sneak.HiddenFromHint"),
      // dnd4e's ActiveEffect#_preCreate reads data.system.durationType unguarded.
      system: { durationType: "" },
      flags: {
        [MODULE_ID]: {
          [HIDDEN_FROM_FLAG]: { sceneId: scene.id, sneakerTokenId: token.id, observerTokenId: observer.tokenId } satisfies HiddenFromFlag,
        },
      },
    }))
  );
}

async function evaluateAndRecord(token: TokenDocLike, check: StoredSneak, roll: unknown): Promise<void> {
  const outcome = evaluateSneak(check, observers(token));
  await replaceHiddenFromEffects(token, outcome.hiddenFrom);
  const cardLabels = { ...labels(), title: format("DND4ELL.Sneak.Title", { name: token.name }) };
  const content = buildSneakCard({ sneakerName: token.name, check, d20: check.d20, outcome }, cardLabels);
  const messages = game.messages as unknown as { get: (id: string) => { update: (d: object) => Promise<unknown> } | undefined } | undefined;
  const existing = check.messageId ? messages?.get(check.messageId) : undefined;
  let messageId = check.messageId;
  if (roll || !existing) {
    const users = (game.users as unknown as { contents: { id: string; isGM: boolean }[] } | undefined)?.contents ?? [];
    const actor = token.actor as unknown as { testUserPermission: (user: unknown, level: string) => boolean } | null;
    const whisper = users.filter((u) => u.isGM || actor?.testUserPermission(u, "OWNER")).map((u) => u.id);
    const ChatMessageClass = ChatMessage as unknown as {
      create: (data: object) => Promise<{ id: string } | undefined>;
      getSpeaker: (options: object) => object;
    };
    const message = await ChatMessageClass.create({
      speaker: ChatMessageClass.getSpeaker({ token }),
      whisper,
      content,
      rolls: roll ? [roll] : [],
      flags: { [MODULE_ID]: { [CARD_FLAG]: { tokenUuid: token.uuid } } },
    });
    messageId = message?.id ?? null;
  } else {
    await existing.update({ content });
  }
  await token.setFlag(MODULE_ID, SNEAK_FLAG, { ...check, messageId } satisfies StoredSneak);
}

async function rollSneak(token: TokenDocLike): Promise<void> {
  const actor = token.actor;
  if (!actor) return;
  const stealthMod = actor.system.skills.stl?.total ?? 0;
  const RollClass = Roll as unknown as new (formula: string, data: object) => { evaluate: () => Promise<{ total: number; dice: { total: number }[] }> };
  const roll = await new RollClass("1d20 + @mod", { mod: stealthMod }).evaluate();
  const d20 = roll.dice[0]?.total ?? roll.total - stealthMod;
  await evaluateAndRecord(token, { base: roll.total, stealthMod, penalty: 0, d20, messageId: null }, roll);
}

async function changePenalty(token: TokenDocLike, penalty: number): Promise<void> {
  const stored = token.flags[MODULE_ID]?.[SNEAK_FLAG] as StoredSneak | undefined;
  if (!stored || !isSneakPenalty(penalty) || stored.penalty === penalty) return;
  await evaluateAndRecord(token, { ...stored, penalty }, null);
}

async function endSneak(actor: ActorLike): Promise<void> {
  const ours = actor.effects.contents.filter((e) => hiddenFromFlag(e)).map((e) => e.id);
  if (ours.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ours);
  for (const token of sneakerTokens(actor)) {
    if (token.flags[MODULE_ID]?.[SNEAK_FLAG]) await token.unsetFlag(MODULE_ID, SNEAK_FLAG);
  }
}

function actorOf(effect: EffectLike): ActorLike | null {
  const parent = effect.parent as (ActorLike & { documentName?: string }) | null;
  return parent?.documentName === "Actor" ? parent : null;
}

function registerWorkflow(): void {
  const run = (task: () => Promise<void>) => {
    task().catch((error: unknown) => console.error(`${MODULE_ID} | sneak workflow failed`, error));
  };
  Hooks.on("createActiveEffect" as never, ((effect: EffectLike) => {
    const actor = actorOf(effect);
    if (!isActiveGM() || !actor || !effect.statuses.has(SNEAKING_STATUS) || !effect.active) return;
    run(async () => { for (const token of sneakerTokens(actor)) await rollSneak(token); });
  }) as never);
  Hooks.on("updateActiveEffect" as never, ((effect: EffectLike, changes: Record<string, unknown>) => {
    const actor = actorOf(effect);
    if (!isActiveGM() || !actor || !effect.statuses.has(SNEAKING_STATUS) || !("disabled" in changes)) return;
    run(async () => {
      if (effect.active) for (const token of sneakerTokens(actor)) await rollSneak(token);
      else await endSneak(actor);
    });
  }) as never);
  Hooks.on("deleteActiveEffect" as never, ((effect: EffectLike) => {
    const actor = actorOf(effect);
    if (!isActiveGM() || !actor || !effect.statuses.has(SNEAKING_STATUS) || actor.statuses.has(SNEAKING_STATUS)) return;
    run(() => endSneak(actor));
  }) as never);
  // Players (and the GM) ask for a new penalty or a reroll through a flag on the sneaker's token, which they own.
  Hooks.on("updateToken" as never, ((token: TokenDocLike, changes: { flags?: Record<string, Record<string, unknown> | undefined> }) => {
    const request = changes.flags?.[MODULE_ID]?.[REQUEST_FLAG] as SneakRequest | undefined;
    if (!isActiveGM() || !request || !token.actor?.statuses.has(SNEAKING_STATUS)) return;
    run(async () => {
      if (request.reroll) await rollSneak(token);
      else if (typeof request.penalty === "number") await changePenalty(token, request.penalty);
    });
  }) as never);
}

/* -------------------------------------------- */
/*  Chat card                                   */
/* -------------------------------------------- */

const STYLE_ID = "dnd4e-low-light-sneak-styles";

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .${SNEAK_CARD_CLASS} { color: #191813; }
    .${SNEAK_CARD_CLASS} header h3 { margin: 0 0 4px; font-size: 1rem; color: #191813; border: none; }
    .${SNEAK_CARD_CLASS} .result { display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px; }
    .${SNEAK_CARD_CLASS} .result .total { font-size: 1.6rem; font-weight: bold; }
    .${SNEAK_CARD_CLASS} .result .formula { color: #4b4a44; font-size: 0.85rem; }
    .${SNEAK_CARD_CLASS} .penalties { display: flex; align-items: center; gap: 4px; margin-bottom: 4px; }
    .${SNEAK_CARD_CLASS} button { color: #191813; background: rgba(0, 0, 0, 0.06); border: 1px solid #7a7971; border-radius: 3px; line-height: 1.6; font-size: 0.8rem; white-space: nowrap; }
    .${SNEAK_CARD_CLASS} button:hover:not(:disabled) { color: #191813; background: rgba(0, 0, 0, 0.14); }
    .${SNEAK_CARD_CLASS} button:disabled { opacity: 0.5; }
    .${SNEAK_CARD_CLASS} .penalties button { flex: 1; min-width: 0; padding: 0 4px; }
    .${SNEAK_CARD_CLASS} .penalties button.active { border: 2px solid #c9593f; font-weight: bold; }
    .${SNEAK_CARD_CLASS} .reroll { width: 100%; margin-bottom: 4px; }
    .${SNEAK_CARD_CLASS} .observers h4 { margin: 4px 0 2px; font-size: 0.85rem; border: none; color: #191813; }
    .${SNEAK_CARD_CLASS} .observers ul { margin: 0; padding-left: 16px; }
    .${SNEAK_CARD_CLASS} .observers .passive { color: #4b4a44; font-size: 0.8rem; }
    .${SNEAK_CARD_CLASS} .label { color: #4b4a44; }
  `;
  document.head.append(style);
}

function registerCard(): void {
  Hooks.on("renderChatMessageHTML" as never, ((message: { flags: Record<string, Record<string, unknown> | undefined> }, html: HTMLElement) => {
    const card = message.flags[MODULE_ID]?.[CARD_FLAG] as { tokenUuid?: string } | undefined;
    if (!card?.tokenUuid) return;
    injectStyles();
    if (!game.user?.isGM) for (const el of html.querySelectorAll(`.${GM_ONLY_CLASS}`)) el.remove();
    const token = fromUuidSync(card.tokenUuid) as unknown as TokenDocLike | null;
    const canAct = !!token && (game.user?.isGM || token.isOwner);
    for (const button of html.querySelectorAll<HTMLButtonElement>(`.${SNEAK_CARD_CLASS} button`)) {
      if (!canAct) {
        button.disabled = true;
        continue;
      }
      button.addEventListener("click", (event) => {
        event.preventDefault();
        const penalty = Number(button.dataset.sneakPenalty);
        const request: SneakRequest = button.dataset.sneakReroll
          ? { reroll: true, at: Date.now() }
          : { penalty: SNEAK_PENALTIES.includes(penalty as never) ? penalty : 0, at: Date.now() };
        void token.update({ [`flags.${MODULE_ID}.${REQUEST_FLAG}`]: request });
      });
    }
  }) as never);
}

/* -------------------------------------------- */
/*  Visibility and combat advantage             */
/* -------------------------------------------- */

interface DetectionModeLike {
  _canDetect: (visionSource: VisionSourceLike, target: unknown, level?: unknown) => boolean;
}

const wrappedModes = new WeakSet();

/** Observers the sneaker is hidden from cannot detect it, except by tremorsense or true sight. */
function hideFromObservers(): void {
  const Token = foundry.canvas.placeables.Token as unknown as abstract new (...args: never[]) => unknown;
  extendLazyConfig(CONFIG.Canvas as unknown as Record<string, unknown>, "detectionModes", (modes) => {
    for (const [id, mode] of Object.entries(modes)) {
      if (!mode || UNFOOLED_MODES.has(id) || wrappedModes.has(mode)) continue;
      const detection = mode as unknown as DetectionModeLike;
      const original = detection._canDetect.bind(detection);
      detection._canDetect = (visionSource, target, level) => {
        const viewer = visionSource.object;
        if (viewer && target instanceof Token && isHiddenFrom(target as TokenObjectLike, viewer.document.id)) return false;
        return original(visionSource, target, level);
      };
      wrappedModes.add(mode);
    }
  });
}

interface BonusesConfig {
  bonuses?: Record<string, { shouldApply: boolean } | undefined>;
}

function registerCombatAdvantage(): void {
  Hooks.on("dnd4e.evaluateCommonAttackBonuses" as never, ((_item: unknown, attacker: TokenObjectLike | null, target: TokenObjectLike | null, config: BonusesConfig | undefined) => {
    const comAdv = config?.bonuses?.comAdv;
    if (!attacker || !target || !comAdv) return;
    if (isHiddenFrom(attacker, target.document.id)) comAdv.shouldApply = true;
  }) as never);
}

function registerVisionRefresh(): void {
  const refresh = (effect: EffectLike) => {
    if (effect.statuses.has(SNEAKING_STATUS) || hiddenFromFlag(effect)) canvas?.perception.update({ refreshVision: true });
  };
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook as never, refresh as never);
}

export function registerSneak(): void {
  hideFromObservers();
  registerWorkflow();
  registerCard();
  registerCombatAdvantage();
  registerVisionRefresh();
}
