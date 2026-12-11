// Display tests. Run from the repo root: node --test tools/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { composeIcons, fullMatrix, iconKey, revealKinds, rowOf, slotsOf } from "../../scripts/display/compose.js";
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
  const held = [...unarmed, { kind: "item", state: null, slot: "offhand" }];
  assert.equal(keys(composeIcons(held)), "unarmed item");
  assert.equal(keys(composeIcons(unarmed, { revealed: ["melee"] })), "melee-ready");
  assert.equal(keys(composeIcons([{ kind: "melee", state: "armed" }], { revealed: ["melee"] })), "melee-ready");
  assert.equal(keys(composeIcons([{ kind: "melee", state: "ready", slot: "primary" }, { kind: "dual", state: "ready", slot: "offhand" }], { revealed: ["melee"] })), "melee-ready dual-ready");
});

test("matrix: defaults fill gaps, rows follow state", () => {
  const m = fullMatrix({ item: { combat: "none" }, armed: { exploration: "bogus" } });
  assert.equal(m.item.combat, "none");
  assert.equal(m.item.exploration, "token");
  assert.equal(m.ready.combat, "panel");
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

const detected = () => [{ kind: "melee", state: "ready", slot: "primary" }, { kind: "ranged", state: "armed" }];
const set = (overrides, extra = {}) => keys(composeIcons(detected(), { overrides, ...extra }));

test("slots: first Readied weapon is primary, item or crossed swords the offhand", () => {
  const icons = composeIcons([...detected(), { kind: "item", state: null, slot: "offhand" }]);
  assert.equal(slotsOf(icons).primary.kind, "melee");
  assert.equal(slotsOf(icons).offhand.kind, "item");
});

test("overrides: unset slots stay automatic", () => {
  assert.equal(set({ primary: "auto" }), "melee-ready ranged-armed");
  assert.equal(set({ primary: "ranged:ready" }), "ranged-ready");
  assert.equal(set({ primary: "melee:armed" }), "melee-armed ranged-armed");
  assert.equal(set({ offhand: "melee:ready" }), "melee-ready ranged-armed dual-ready");
  assert.equal(set({ offhand: "item" }), "melee-ready ranged-armed item");
  assert.equal(keys(composeIcons([...detected(), { kind: "item", state: null, slot: "offhand" }], { overrides: { offhand: "none" } })), "melee-ready ranged-armed");
  assert.equal(set({ natural: "on" }), "melee-ready ranged-armed natural");
});

test("overrides: nothing left is unarmed, and an attack still reveals", () => {
  const sword = [{ kind: "melee", state: "ready", slot: "primary" }];
  assert.equal(keys(composeIcons(sword, { overrides: { primary: "none" } })), "unarmed");
  assert.equal(keys(composeIcons(sword, { overrides: { primary: "melee:armed" }, revealed: ["melee"] })), "melee-ready");
});

test("reveal: a shield attack gives melee, and a revealed weapon takes a free hand", () => {
  assert.deepEqual(revealKinds(pf2e, humanoid, weapon("Shield Boss", { baseItem: "shield-boss", group: "shield" })), ["melee"]);
  const icons = composeIcons([{ kind: "ranged", state: "armed" }], { revealed: ["ranged"] });
  assert.equal(slotsOf(icons).primary.kind, "ranged");
});

test("reveal: an unlinked NPC gun attack uses the weapon of the same name", () => {
  const pistol = weapon("Advanced Laser Pistol", { group: "projectile", range: 80 });
  const strike = { _id: "s", name: "Laser Pistol", type: "melee", system: { range: { increment: 80 } } };
  const npc = { type: "npc", system: { traits: { value: ["humanoid"] } }, items: [pistol, strike] };
  assert.deepEqual(revealKinds(pf2e, npc, strike), ["ranged"]);
});
