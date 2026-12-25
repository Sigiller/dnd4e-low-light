import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canSensePresence, isAtPoint, presenceRange } from "../src/presence.js";

const viewer = { statuses: new Set<string>() };
const creature = (overrides: Partial<{ hidden: boolean; actorType: string | null; statuses: Set<string> }> = {}) => ({
  hidden: false,
  actorType: "NPC",
  statuses: new Set<string>(),
  ...overrides,
});

describe("canSensePresence", () => {
  it("senses player characters and NPCs, including invisible ones", () => {
    assert.equal(canSensePresence(viewer, creature()), true);
    assert.equal(canSensePresence(viewer, creature({ actorType: "Player Character" })), true);
    assert.equal(canSensePresence(viewer, creature({ statuses: new Set(["invisible"]) })), true);
  });

  it("does not sense Stealth-hidden, GM-hidden, dead creatures or hazards", () => {
    assert.equal(canSensePresence(viewer, creature({ statuses: new Set(["hidden"]) })), false);
    assert.equal(canSensePresence(viewer, creature({ hidden: true })), false);
    assert.equal(canSensePresence(viewer, creature({ statuses: new Set(["dead"]) })), false);
    assert.equal(canSensePresence(viewer, creature({ actorType: "Hazard" })), false);
    assert.equal(canSensePresence(viewer, creature({ actorType: null })), false);
  });

  it("a deafened viewer senses nothing", () => {
    assert.equal(canSensePresence({ statuses: new Set(["deafened"]) }, creature()), false);
  });

  it("a blinded viewer still senses creatures", () => {
    assert.equal(canSensePresence({ statuses: new Set(["blinded"]) }, creature()), true);
  });
});

describe("presenceRange", () => {
  it("0 or less is unlimited, otherwise squares times grid distance", () => {
    assert.equal(presenceRange(0, 1), Infinity);
    assert.equal(presenceRange(-3, 5), Infinity);
    assert.equal(presenceRange(10, 1), 10);
    assert.equal(presenceRange(6, 5), 30);
  });
});

describe("isAtPoint", () => {
  it("matches the token centre within a pixel only", () => {
    assert.equal(isAtPoint({ x: 100, y: 200 }, { x: 100.4, y: 199.6 }), true);
    assert.equal(isAtPoint({ x: 100, y: 200 }, { x: 100, y: 250 }), false);
    assert.equal(isAtPoint({ x: 100, y: 200 }, null), false);
  });
});
