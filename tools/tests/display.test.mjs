// Display tests. Run from the repo root: node --test tools/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { composeIcons, fullMatrix, iconKey, revealKinds, rowOf } from "../../scripts/display/compose.js";
import { heldItems } from "../../scripts/detection/held.js";
import * as pf2e from "../../scripts/detection/pf2e.js";

const keys = (icons) => icons.map(iconKey).join(" ");
const humanoid = { type: "character", system: { traits: { value: ["humanoid"] } }, items: [] };
const weapon = (name, extra = {}) => ({
  _id: name, name, type: "weapon",
  system: { category: "martial", group: "sword", equipped: { carryType: "stowed", handsHeld: 0 }, ...extra },
});

test("held items: not weapons or shields, and only in hand", () => {
  const items = [
    { type: "equipment", system: { equipped: { carryType: "held", handsHeld: 1 } } },
    { type: "consumable", system: { equipped: { carryType: "worn" } } },
    { type: "shield", system: { equipped: { carryType: "held", handsHeld: 1 } } },
    weapon("Longsword", { equipped: { carryType: "held", handsHeld: 1 } }),
  ];
  assert.equal(heldItems({ items }).length, 1);
});

test("compose: item beside unarmed, reveal readies and replaces unarmed", () => {
  const unarmed = [{ kind: "unarmed", state: null }];
  assert.equal(keys(composeIcons(unarmed, { item: true })), "unarmed item");
  assert.equal(keys(composeIcons(unarmed, { revealed: ["melee"] })), "melee-ready");
  assert.equal(keys(composeIcons([{ kind: "melee", state: "armed" }], { revealed: ["melee"] })), "melee-ready");
  assert.equal(keys(composeIcons([{ kind: "dual", state: "ready" }], { revealed: ["melee"] })), "melee-ready dual-ready");
});

test("matrix: defaults fill gaps, rows follow state", () => {
  const m = fullMatrix({ item: { combat: "none" }, armed: { exploration: "bogus" } });
  assert.equal(m.item.combat, "none");
  assert.equal(m.item.exploration, "token");
  assert.equal(m.armed.exploration, "token");
  assert.equal(rowOf({ kind: "melee", state: "armed" }), "armed");
  assert.equal(rowOf({ kind: "natural", state: null }), "natural");
});

test("reveal: stowed weapon gives its kind, humanoid fist the brawler, jaws nothing", () => {
  assert.deepEqual(revealKinds(pf2e, humanoid, weapon("Longsword")), ["melee"]);
  assert.deepEqual(revealKinds(pf2e, humanoid, weapon("Fist", { category: "unarmed" })), ["brawler"]);
  assert.deepEqual(revealKinds(pf2e, humanoid, weapon("Jaws", { category: "unarmed" })), []);
  const beast = { ...humanoid, type: "npc", system: { traits: { value: [] } } };
  assert.deepEqual(revealKinds(pf2e, beast, { _id: "a", name: "fist", type: "melee", system: {} }), []);
});
