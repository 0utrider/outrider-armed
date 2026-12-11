// Detection tests. Run from the repo root: node --test tools/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detect, TAGS } from "../../scripts/detection/pf2e.js";
import { adapterFor } from "../../scripts/detection/index.js";
import { classifyName, normalizeName } from "../../scripts/detection/names.js";
import { DATA_ID } from "../../scripts/constants.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = Object.fromEntries(
  ["pf2e", "sf2e"].map((s) => [s, JSON.parse(fs.readFileSync(path.join(here, "fixtures", `${s}.json`), "utf8"))]),
);
const actor = (system, name) => {
  const a = fixtures[system].actors.find((x) => x.name === name);
  assert.ok(a, `fixture ${system}/${name} missing`);
  return structuredClone(a);
};
/** Icons as a compact string: "melee:ready ranged:armed natural". */
const summary = (result) => result.icons.map((i) => (i.state ? `${i.kind}:${i.state}` : i.kind)).join(" ");

const EXPECTED = {
  pf2e: {
    "Seelah (Level 1)": "melee:ready ranged:armed",
    "Amiri (Level 1)": "melee:armed ranged:armed",
    "Ezren (Level 1)": "polearm:armed",
    "Sajan (Level 1)": "melee:ready ranged:armed",
    "Valeros (Level 1)": "melee:armed ranged:armed",
    "Kyra (Level 1)": "melee:armed ranged:armed",
    Wolf: "natural",
    "Goblin Warrior": "melee:ready ranged:armed",
    Werewolf: "melee:ready ranged:ready",
    "Skeleton Guard": "melee:ready ranged:armed natural",
    "Ghost Commoner": "natural",
    "Will-o'-Wisp": "unarmed",
    "Living Landslide": "natural",
    "Frost Giant": "melee:ready",
    "Horned Dragon (Young)": "natural",
    Guard: "melee:armed ranged:armed",
    Commoner: "melee:armed ranged:armed",
    "Martial Student": "unarmed",
    "Mixed Martial Artist": "unarmed",
    "Scythe Blades": "melee:ready",
    Cart: "",
  },
  sf2e: {
    "Navasi (Level 1)": "melee:armed ranged:armed",
    "Zemir (Level 1)": "melee:armed ranged:armed",
    "Robotic Advanced War Machine": "melee:ready ranged:ready",
    "Akashic Dragon (Young, Spellcaster)": "natural",
    "Hellknight Signifer": "ranged:armed natural",
  },
};

for (const [system, cases] of Object.entries(EXPECTED)) {
  test(`${system} fixtures cover every expected actor`, () => {
    const names = fixtures[system].actors.map((a) => a.name).sort();
    assert.deepEqual(names, Object.keys(cases).sort());
  });
  for (const [name, expected] of Object.entries(cases)) {
    test(`${system}: ${name} -> ${expected || "(no icon)"}`, () => {
      assert.equal(summary(adapterFor(system).detect(actor(system, name))), expected);
    });
  }
}

test("both systems share the adapter, unknown systems get none", () => {
  assert.equal(adapterFor("pf2e"), adapterFor("sf2e"));
  assert.equal(adapterFor("dnd5e"), null);
});

test("two melee weapons in hand show dual", () => {
  const a = actor("pf2e", "Valeros (Level 1)");
  for (const i of a.items) if (i.name === "Longsword") i.system.equipped = { carryType: "held", handsHeld: 1 };
  a.items.push({ ...structuredClone(a.items.find((i) => i.name === "Longsword")), _id: "second", name: "Shortsword" });
  assert.equal(summary(detect(a)), "melee:ready dual:ready ranged:armed");
});

test("polearm or staff is Readied only in two hands", () => {
  const a = actor("pf2e", "Ezren (Level 1)");
  const staff = a.items.find((i) => i.name === "Staff");
  staff.system.equipped = { carryType: "held", handsHeld: 2 };
  assert.equal(summary(detect(a)), "polearm:ready");
  staff.system.equipped = { carryType: "worn", handsHeld: 0 };
  assert.equal(summary(detect(a)), "polearm:armed");
});

test("readiness toggle overrides weapon states, hidden removes them", () => {
  const a = actor("pf2e", "Goblin Warrior");
  a.flags = { [DATA_ID]: { readiness: "ready" } };
  assert.equal(summary(detect(a)), "melee:ready ranged:ready");
  a.flags[DATA_ID].readiness = "armed";
  assert.equal(summary(detect(a)), "melee:armed ranged:armed");
  a.flags[DATA_ID].readiness = "hidden";
  assert.equal(summary(detect(a)), "unarmed");
  const skeleton = actor("pf2e", "Skeleton Guard");
  skeleton.flags = { [DATA_ID]: { readiness: "hidden" } };
  assert.equal(summary(detect(skeleton)), "natural", "hiding weapons keeps natural attacks");
});

test("tags: martial artist shows brawler, always ready readies everything", () => {
  const student = actor("pf2e", "Martial Student");
  student.items.push({ _id: "tag1", name: "Martial Artist", type: "effect", system: { slug: TAGS.martialArtist, traits: { value: [] } } });
  assert.equal(summary(detect(student)), "brawler:ready");
  const guard = actor("pf2e", "Guard");
  guard.items.push({ _id: "tag2", name: "Always Ready", type: "effect", system: { slug: TAGS.alwaysReady, traits: { value: [] } } });
  assert.equal(summary(detect(guard)), "melee:ready ranged:ready");
});

test("hide concealable: only when every weapon is concealable", () => {
  const a = actor("pf2e", "Amiri (Level 1)");
  a.items = a.items.filter((i) => i.name === "Bastard Sword");
  a.items[0].system.traits.value.push("concealable");
  assert.equal(summary(detect(a, { hideConcealable: true })), "unarmed");
  assert.equal(summary(detect(a)), "melee:armed", "setting off: concealable shows like any weapon");
  a.flags = { [DATA_ID]: { readiness: "armed" } };
  assert.equal(summary(detect(a, { hideConcealable: true })), "melee:armed", "the GM toggle reveals it");
  const seelah = actor("pf2e", "Seelah (Level 1)");
  seelah.items.find((i) => i.name === "Longsword").system.traits.value.push("concealable");
  assert.equal(summary(detect(seelah, { hideConcealable: true })), "melee:ready ranged:armed");
});

test("character natural attacks from Strike rules; stances, polymorphs and conditional ones ignored", () => {
  const a = actor("pf2e", "Kyra (Level 1)");
  const strike = (name, rule, traits = []) => ({ _id: name, name, type: "feat", system: { traits: { value: traits }, rules: [{ key: "Strike", category: "unarmed", ...rule }] } });
  a.items.push(strike("Tiger Stance", { slug: "tiger-claw" }, ["monk", "stance"]));
  a.items.push(strike("Wild Shape", { slug: "jaws" }, ["polymorph"]));
  a.items.push(strike("Battle Form", { slug: "claw", predicate: ["self:effect:battle-form"] }));
  assert.equal(summary(detect(a)), "melee:armed ranged:armed");
  a.items.push(strike("Sharp Beak", { slug: "beak" }, ["tengu"]));
  assert.equal(summary(detect(a)), "melee:armed ranged:armed natural");
});

test("fist is basic on humanoids, natural on anything else", () => {
  const commoner = actor("pf2e", "Martial Student");
  assert.equal(summary(detect(commoner)), "unarmed");
  commoner.system.traits.value = ["elemental", "earth"];
  assert.equal(summary(detect(commoner)), "natural");
});

test("names: classification", () => {
  const cases = {
    Jaws: "natural",
    "Chin Blade": "natural",
    "Bladed Limb": "natural",
    "Ghostly Hand": "touch",
    "Phantom Dagger": "touch",
    "Aqueous Fist": "basic",
    Headbutt: "basic",
    "+1 Striking Longsword": "weapon",
    Athame: "weapon",
    "Eye Beam": "innate",
    Thunderbolt: "innate",
    Drill: "tech",
    "Hammerfist": "tech",
    Rock: "improvised",
    "Pewter Mug": "improvised",
    "Table Flip": null,
  };
  for (const [name, expected] of Object.entries(cases)) assert.equal(classifyName(name), expected, name);
  assert.equal(normalizeName("+1 Striking Longsword (Agile)"), "longsword");
});

/** A character holding exactly these weapons. */
const armedWith = (...weapons) => ({
  type: "character",
  system: { traits: { value: [] } },
  items: weapons.map(([name, group, hands, extra = {}], n) => ({
    _id: `w${n}`,
    name,
    type: extra.type ?? "weapon",
    system: {
      group,
      category: "martial",
      equipped: { carryType: hands ? "held" : "worn", handsHeld: hands },
      damage: { die: extra.die ?? "d6" },
      usage: { value: extra.usage ?? "held-in-one-hand" },
      range: extra.range ?? null,
      traits: { value: [] },
      baseItem: extra.baseItem ?? null,
    },
  })),
});
const slots = (result) => result.icons.map((i) => `${i.slot ?? "-"}=${i.kind}:${i.state ?? ""}`).join(" ");

test("slots: second weapon of a kind is crossed swords, of another kind its own icon", () => {
  const sword = ["Longsword", "sword", 1, { die: "d8" }];
  assert.equal(slots(detect(armedWith(sword, ["Dagger", "knife", 1]))), "primary=melee:ready offhand=dual:ready");
  assert.equal(slots(detect(armedWith(["Pistol", "firearm", 1, { range: 60 }], sword))), "primary=melee:ready offhand=ranged:ready");
  const torch = ["Torch", null, 1, { type: "equipment" }];
  assert.equal(slots(detect(armedWith(sword, torch))), "primary=melee:ready offhand=item:");
  assert.equal(slots(detect(armedWith(sword, ["Shortbow", "bow", 0, { range: 60 }]))), "primary=melee:ready -=ranged:armed");
});

test("grip: two-handed melee needs both hands, ranged does not", () => {
  const two = "held-in-two-hands";
  assert.equal(summary(detect(armedWith(["Greatsword", "sword", 1, { usage: two }]))), "melee:armed");
  assert.equal(summary(detect(armedWith(["Greatsword", "sword", 2, { usage: two }]))), "melee:ready");
  for (const group of ["bow", "firearm", "sniper"]) {
    assert.equal(summary(detect(armedWith(["Gun", group, 1, { usage: two, range: 100 }]))), "ranged:ready", group);
  }
});

test("shield attachments show nothing, countFists makes fists natural", () => {
  const boss = armedWith(["Shield Boss", "shield", 1, { baseItem: "shield-boss" }]);
  assert.equal(summary(detect(boss)), "unarmed");
  assert.equal(classifyName("Shield Bash"), "shield");
  assert.equal(summary(detect(armedWith(), { countFists: true })), "natural");
  assert.equal(summary(detect(actor("pf2e", "Martial Student"), { countFists: true })), "natural");
});

test("names: creature parts are natural even when a weapon name contains the word", () => {
  for (const name of ["Black Claw", "Long Tongue", "Cold Bite", "Holy Hoof", "Three Tails", "Tree Branch", "Mass of Tentacles", "Spider Fangs"]) {
    assert.equal(classifyName(name), "natural", name);
  }
  assert.equal(classifyName("Bone Shortsword"), "weapon");
});

test("names: a gun attack is a weapon without a machine trait, a laser beam is not", () => {
  for (const name of ["Zero Pistol", "Arc Pistol", "Bigger Boom Pistol", "Machine Gun", "Injection Rifle"]) {
    assert.equal(classifyName(name), "weapon", name);
  }
  assert.equal(classifyName("Laser"), "tech");
  assert.equal(classifyName("Eye Beam"), "innate");
});

test("a weapon item with no range takes ranged from its attacks, unless melee or thrown", () => {
  const item = { _id: "w", name: "Advanced Injection Rifle", type: "weapon", system: { group: "dart", range: null, equipped: { carryType: "worn" } } };
  const strike = (name, system) => ({ _id: name + JSON.stringify(system), name, type: "melee", system });
  const kinds = (...strikes) => detect({ type: "npc", system: { traits: { value: [] } }, items: [item, ...strikes] }).icons.map((i) => i.kind);
  const shot = strike("Injection Rifle", { range: { increment: 100 } });
  assert.deepEqual(kinds(shot), ["ranged"]);
  const dagger = { ...item, name: "Dagger", system: { ...item.system, baseItem: "dagger" } };
  const thrownDagger = strike("Dagger", { range: { increment: 10 } });
  assert.deepEqual(detect({ type: "npc", system: { traits: { value: [] } }, items: [dagger, thrownDagger] }).icons.map((i) => i.kind), ["melee"]);
  assert.deepEqual(kinds(shot, strike("Injection Rifle", {})), ["melee"]);
  assert.deepEqual(kinds(strike("Injection Rifle", { range: { increment: 20 }, traits: { value: ["thrown-20"] } })), ["melee"]);
});
