import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSneakCard, escapeHtml } from "../src/sneak-card.js";
import {
  DISPOSITIONS,
  enemyDispositions,
  evaluateSneak,
  hiddenFromObserver,
  isHiddenFromFlag,
  isObserverCandidate,
  isSneakPenalty,
  sneakTotal,
} from "../src/sneak.js";

const observer = (name: string, passive: number) => ({ tokenId: name, name, passive });

describe("hiddenFromObserver", () => {
  it("higher result wins", () => {
    assert.equal(hiddenFromObserver({ base: 18, stealthMod: 8, penalty: 0 }, observer("a", 15)), true);
    assert.equal(hiddenFromObserver({ base: 14, stealthMod: 8, penalty: 0 }, observer("a", 15)), false);
  });

  it("applies the penalty", () => {
    const check = { base: 18, stealthMod: 8, penalty: -5 };
    assert.equal(sneakTotal(check), 13);
    assert.equal(hiddenFromObserver(check, observer("a", 15)), false);
  });

  it("a tie leaves the sneaker hidden: passive Perception has to beat the check", () => {
    assert.equal(hiddenFromObserver({ base: 15, stealthMod: 3, penalty: 0 }, observer("a", 15)), true);
    assert.equal(hiddenFromObserver({ base: 20, stealthMod: 3, penalty: -5 }, observer("a", 15)), true);
    assert.equal(hiddenFromObserver({ base: 20, stealthMod: 3, penalty: -10 }, observer("a", 15)), false);
  });
});

describe("evaluateSneak", () => {
  it("splits observers by their passive Perception", () => {
    const outcome = evaluateSneak({ base: 17, stealthMod: 9, penalty: 0 }, [observer("goblin", 12), observer("ogre", 19)]);
    assert.deepEqual(outcome.hiddenFrom.map((o) => o.name), ["goblin"]);
    assert.deepEqual(outcome.noticedBy.map((o) => o.name), ["ogre"]);
  });
});

describe("observers", () => {
  it("enemies are the opposite side; neutral or secret sneakers hide from both", () => {
    assert.deepEqual(enemyDispositions(DISPOSITIONS.FRIENDLY), [DISPOSITIONS.HOSTILE]);
    assert.deepEqual(enemyDispositions(DISPOSITIONS.HOSTILE), [DISPOSITIONS.FRIENDLY]);
    assert.deepEqual(enemyDispositions(DISPOSITIONS.NEUTRAL), [DISPOSITIONS.FRIENDLY, DISPOSITIONS.HOSTILE]);
  });

  it("skips the sneaker, allies, neutrals, the dead and hazards", () => {
    const base = { tokenId: "g", disposition: DISPOSITIONS.HOSTILE, actorType: "NPC", defeated: false };
    assert.equal(isObserverCandidate(base, "pc", DISPOSITIONS.FRIENDLY), true);
    assert.equal(isObserverCandidate({ ...base, tokenId: "pc" }, "pc", DISPOSITIONS.FRIENDLY), false);
    assert.equal(isObserverCandidate({ ...base, disposition: DISPOSITIONS.FRIENDLY }, "pc", DISPOSITIONS.FRIENDLY), false);
    assert.equal(isObserverCandidate({ ...base, disposition: DISPOSITIONS.NEUTRAL }, "pc", DISPOSITIONS.FRIENDLY), false);
    assert.equal(isObserverCandidate({ ...base, defeated: true }, "pc", DISPOSITIONS.FRIENDLY), false);
    assert.equal(isObserverCandidate({ ...base, actorType: "Hazard" }, "pc", DISPOSITIONS.FRIENDLY), false);
  });
});

describe("flags and penalties", () => {
  it("validates penalties and hidden-from flags", () => {
    assert.equal(isSneakPenalty(-5), true);
    assert.equal(isSneakPenalty(-3), false);
    assert.equal(isHiddenFromFlag({ sceneId: "s", sneakerTokenId: "a", observerTokenId: "b" }), true);
    assert.equal(isHiddenFromFlag({ sneakerTokenId: "a" }), false);
    assert.equal(isHiddenFromFlag(null), false);
  });
});

describe("buildSneakCard", () => {
  const labels = {
    title: "Nia <sneaks>",
    stealth: "Stealth",
    penalty: "Penalty",
    penaltyNames: { 0: "None", [-5]: "Moved", [-10]: "Ran" },
    penaltyHints: { 0: "no move", [-5]: "moved 3+", [-10]: "ran" },
    reroll: "Reroll",
    hiddenFrom: "Hidden from",
    noticedBy: "Noticed by",
    nobody: "nobody",
    passive: "pP",
  };

  it("shows the total, marks the active penalty and escapes names", () => {
    const html = buildSneakCard(
      { sneakerName: "Nia", check: { base: 21, stealthMod: 9, penalty: -5 }, d20: 12, outcome: { hiddenFrom: [observer("Gob & Co", 12)], noticedBy: [] } },
      labels
    );
    assert.match(html, /class="total">16</);
    assert.match(html, /class="penalty active" data-sneak-penalty="-5"/);
    assert.match(html, /Gob &amp; Co/);
    assert.match(html, /Nia &lt;sneaks&gt;/);
    assert.match(html, /<li class="none">nobody<\/li>/);
  });

  it("escapes HTML", () => {
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
