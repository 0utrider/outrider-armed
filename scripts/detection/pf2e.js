/**
 * Detection for PF2e and SF2e (same data model). A pure function over an actor's source data
 * (actor.toObject() shape: { type, system, items, flags }), so it runs under plain Node in tests.
 * No Foundry globals.
 */
import { DATA_ID } from "../constants.js";
import { classifyName, normalizeName } from "./names.js";

/** Weapon kinds, in display order. "dual" replaces "melee" when two melee weapons are in hand. */
export const KINDS = ["melee", "dual", "ranged", "polearm", "brawler", "natural", "unarmed"];

/** Effect slugs of the tags the GM drags onto an actor from the Effects pack. */
export const TAGS = {
  martialArtist: "armed-tag-martial-artist",
  alwaysReady: "armed-tag-always-ready",
  hiddenWeapon: "armed-tag-hidden-weapon",
};

/** Base items that count as staves (group "club", so the group alone doesn't find them). */
const STAVES = new Set(["staff", "bo-staff", "whip-staff"]);

/** Actor traits that make "laser", "drill", "cannon" built-in weapons rather than innate magic. */
const MACHINE_TRAITS = ["tech", "construct", "robot", "mechanical", "clockwork"];

/** Weapon kind of a weapon item: polearm/staff, ranged, or melee. */
function weaponKind(item) {
  const s = item.system ?? {};
  if (s.group === "polearm" || STAVES.has(s.baseItem)) return "polearm";
  return s.range ? "ranged" : "melee";
}

/** True for an NPC or hazard attack that is ranged. */
function strikeIsRanged(item) {
  const s = item.system ?? {};
  if (s.range && (s.range.increment || s.range.max)) return true;
  return (s.traits?.value ?? []).some((t) => /^(range|range-increment|volley)-/.test(t));
}

const isWeaponItem = (item) =>
  item.type === "weapon" && item.system?.category !== "unarmed" && item.system?.equipped?.carryType !== "dropped";

/**
 * Detect an actor's icons.
 *
 * @param {object} actor  Source data: { type, system: { traits: { value } }, items: [], flags }.
 * @param {object} [options]
 * @param {boolean} [options.hideConcealable=false]  World setting: weapons with the concealable trait show nothing until revealed.
 * @returns {{ icons: { kind: string, state: "ready"|"armed"|null }[], sources: object[] }}
 *   icons in KINDS order; state is null for natural and unarmed.
 */
export function detect(actor, { hideConcealable = false } = {}) {
  const sources = [];
  if (!actor || actor.type === "vehicle" || actor.type === "loot" || actor.type === "party" || actor.type === "army") {
    return { icons: [], sources };
  }
  const items = actor.items ?? [];
  const traits = new Set(actor.system?.traits?.value ?? []);
  const effectSlugs = new Set(items.filter((i) => i.type === "effect").map((i) => i.system?.slug));
  const readiness = actor.flags?.[DATA_ID]?.readiness ?? "auto";

  /** kind -> "ready" | "armed" (ready wins). */
  const weapons = new Map();
  const add = (kind, state, source) => {
    if (weapons.get(kind) !== "ready") weapons.set(kind, state);
    sources.push({ kind, state, ...source });
  };
  let natural = false;
  let meleeInHand = 0;
  let weaponCount = 0;
  let concealableOnly = true;

  // Weapon items (characters, and NPC weapons their attacks link to).
  const weaponItems = items.filter(isWeaponItem);
  for (const item of weaponItems) {
    const kind = weaponKind(item);
    const held = item.system.equipped?.carryType === "held";
    const hands = item.system.equipped?.handsHeld ?? 0;
    const state = kind === "polearm" ? (held && hands >= 2 ? "ready" : "armed") : held ? "ready" : "armed";
    if (kind === "melee" && held) meleeInHand += 1;
    weaponCount += 1;
    if (!(item.system.traits?.value ?? []).includes("concealable")) concealableOnly = false;
    add(kind, state, { from: "weapon", name: item.name });
  }

  // NPC and hazard attacks not covered by a weapon item.
  const weaponIds = new Set(weaponItems.map((i) => i._id));
  const weaponNames = new Set(weaponItems.map((i) => normalizeName(i.name)));
  for (const strike of items.filter((i) => i.type === "melee")) {
    const linked = strike.flags?.pf2e?.linkedWeapon;
    if ((linked && weaponIds.has(linked)) || weaponNames.has(normalizeName(strike.name))) continue;
    const ranged = strikeIsRanged(strike);
    if (actor.type === "hazard") {
      add(ranged ? "ranged" : "melee", "ready", { from: "hazard", name: strike.name });
      concealableOnly = false;
      weaponCount += 1;
      continue;
    }
    let cls = classifyName(strike.name);
    const unarmedTrait = (strike.system?.traits?.value ?? []).includes("unarmed");
    if (cls === null && unarmedTrait) cls = "natural";
    if (cls === "basic" && !traits.has("humanoid")) cls = "natural";
    // Built-in weapons only on machines; a dragon's "laser beam" is innate magic.
    if (cls === "tech" && !MACHINE_TRAITS.some((t) => traits.has(t))) cls = "innate";
    sources.push({ from: "strike", name: strike.name, class: cls });
    if (cls === "natural" || cls === "touch") natural = true;
    else if (cls === "weapon" || cls === "tech" || cls === "improvised") {
      // Unlinked weapon attacks have no hand data: Readied, and never counted as dual. Improvised
      // objects are only Armed, and thrown ones are ranged.
      const thrown = (strike.system?.traits?.value ?? []).some((t) => t.startsWith("thrown"));
      const kind = ranged || (cls === "improvised" && thrown) ? "ranged" : "melee";
      add(kind, cls === "improvised" ? "armed" : "ready", { from: "strike", name: strike.name });
      concealableOnly = false;
      weaponCount += 1;
    }
  }

  // Character natural attacks from Strike rule elements (ancestry jaws, a tengu's beak). Skip
  // conditional ones (battle forms, Change Shape) and stances (a monk stays Unarmed unless tagged).
  for (const item of items) {
    const itemTraits = item.system?.traits?.value ?? [];
    if (itemTraits.includes("stance") || itemTraits.includes("polymorph")) continue;
    for (const rule of item.system?.rules ?? []) {
      if (rule.key !== "Strike" || rule.category !== "unarmed" || rule.predicate?.length) continue;
      const label = rule.slug ?? String(rule.label ?? "").split(".").pop() ?? item.name;
      const cls = classifyName(label.replace(/-/g, " ")) ?? classifyName(item.name);
      sources.push({ from: "rule", name: item.name, class: cls });
      if (cls === "natural" || cls === "touch") natural = true;
    }
  }

  if (meleeInHand >= 2) {
    weapons.delete("melee");
    weapons.set("dual", "ready");
  }

  // Tags and the readiness toggle.
  if (effectSlugs.has(TAGS.alwaysReady)) for (const kind of weapons.keys()) weapons.set(kind, "ready");
  const hidden =
    readiness === "hidden" ||
    effectSlugs.has(TAGS.hiddenWeapon) ||
    (hideConcealable && readiness === "auto" && weaponCount > 0 && concealableOnly);
  if (hidden) weapons.clear();
  else if (readiness === "ready" || readiness === "armed") {
    for (const kind of weapons.keys()) weapons.set(kind, kind === "dual" && readiness === "armed" ? "armed" : readiness);
    if (readiness === "armed" && weapons.has("dual")) {
      weapons.delete("dual");
      weapons.set("melee", "armed");
    }
  }
  if (effectSlugs.has(TAGS.martialArtist)) weapons.set("brawler", "ready");

  const icons = [];
  for (const kind of KINDS) {
    if (weapons.has(kind)) icons.push({ kind, state: weapons.get(kind) });
  }
  if (natural) icons.push({ kind: "natural", state: null });
  if (!icons.length) icons.push({ kind: "unarmed", state: null });
  icons.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  return { icons, sources };
}
