import { SNEAK_PENALTIES, sneakTotal } from "./sneak.js";
import type { SneakCheck, SneakOutcome } from "./sneak.js";

export const SNEAK_CARD_CLASS = "dnd4e-ll-sneak";
export const GM_ONLY_CLASS = "dnd4e-ll-gm-only";

export interface SneakCardLabels {
  title: string;
  stealth: string;
  penalty: string;
  penaltyNames: Record<number, string>;
  penaltyHints: Record<number, string>;
  reroll: string;
  hiddenFrom: string;
  noticedBy: string;
  nobody: string;
  passive: string;
}

export interface SneakCardModel {
  sneakerName: string;
  check: SneakCheck;
  d20: number;
  outcome: SneakOutcome;
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
}

function observerList(label: string, names: string[], nobody: string, passive: string, values: number[]): string {
  const items = names.length
    ? names.map((name, i) => `<li>${escapeHtml(name)} <span class="passive">${passive} ${values[i] ?? ""}</span></li>`).join("")
    : `<li class="none">${nobody}</li>`;
  return `<div class="observers"><h4>${label}</h4><ul>${items}</ul></div>`;
}

/** The sneak roll card: result, penalty buttons, reroll, and a GM-only list of who noticed the sneaker. */
export function buildSneakCard(model: SneakCardModel, labels: SneakCardLabels): string {
  const { check } = model;
  const total = sneakTotal(check);
  const formula = `d20 ${model.d20} ${signed(check.stealthMod)}${check.penalty ? ` ${signed(check.penalty)}` : ""}`;
  const buttons = SNEAK_PENALTIES.map((penalty) => {
    const active = penalty === check.penalty ? " active" : "";
    const hint = escapeHtml(labels.penaltyHints[penalty] ?? "");
    return `<button type="button" class="penalty${active}" data-sneak-penalty="${penalty}" data-tooltip="${hint}">${escapeHtml(labels.penaltyNames[penalty] ?? String(penalty))}</button>`;
  }).join("");
  const hidden = model.outcome.hiddenFrom;
  const noticed = model.outcome.noticedBy;
  return `<div class="${SNEAK_CARD_CLASS}">
  <header><h3>${escapeHtml(labels.title)}</h3></header>
  <div class="result"><span class="label">${escapeHtml(labels.stealth)}</span><span class="total">${total}</span><span class="formula">${escapeHtml(formula)}</span></div>
  <div class="penalties"><span class="label">${escapeHtml(labels.penalty)}</span>${buttons}</div>
  <button type="button" class="reroll" data-sneak-reroll="1">${escapeHtml(labels.reroll)}</button>
  <div class="${GM_ONLY_CLASS}">
    ${observerList(escapeHtml(labels.hiddenFrom), hidden.map((o) => o.name), escapeHtml(labels.nobody), escapeHtml(labels.passive), hidden.map((o) => o.passive))}
    ${observerList(escapeHtml(labels.noticedBy), noticed.map((o) => o.name), escapeHtml(labels.nobody), escapeHtml(labels.passive), noticed.map((o) => o.passive))}
  </div>
</div>`;
}
