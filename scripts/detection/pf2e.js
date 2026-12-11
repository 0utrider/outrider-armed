/**
 * Detection for PF2e and SF2e (same data model). A pure function over an actor's source data
 * (actor.toObject() shape: { type, system, items, flags }), so it runs under plain Node in tests.
 * No Foundry globals.
 */
import { DATA_ID } from "../constants.js";
import { heldItems } from "./held.js";
import { classifyName, matchName } from "./names.js";

/** Icon kinds, in display order. "dual" is the crossed swords for a second weapon of the same kind. */
export const KINDS = ["melee", "dual", "ranged", "polearm", "brawler", "natural", "unarmed", "item"];

/** Shield attachments show nothing until used in an attack. */
export const SHIELD_ATTACKS = new Set(["shield-boss", "shield-spikes"]);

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

/**
 * Some custom weapon items carry no range (the injection rifle, scrap-built guns), so they read as
 * melee. The NPC attacks that use one settle it: all ranged, none of them thrown. Items with a base
 * weapon are left alone, so a dagger a bandit throws stays a dagger.
 */
function shotByAttacks(item, strikes) {
  if (item.system?.baseItem) return false;
  const uses = strikes.filter((s) => s.flags?.pf2e?.linkedWeapon === item._id || matchName(s.name) === matchName(item.name));
  const thrown = (s) => (s.system?.traits?.value ?? []).some((t) => t.startsWith("thrown"));
  return uses.length > 0 && uses.every((s) => strikeIsRanged(s) && !thrown(s));
}

const isWeaponItem = (item) =>
  item.type === "weapon" &&
  item.system?.category !== "unarmed" &&
  !SHIELD_ATTACKS.has(item.system?.baseItem) &&
  item.system?.equipped?.carryType !== "dropped";

/**
 * Readied or Armed for a weapon item. Polearms and staves need two hands, and so does any melee
 * weapon that can only be used that way. Ranged weapons are Readied while held.
 */
function weaponState(item, kind) {
  const { carryType, handsHeld = 0 } = item.system.equipped ?? {};
  if (carryType !== "held") return "armed";
  const needsTwo = kind === "polearm" || (kind === "melee" && item.system.usage?.value === "held-in-two-hands");
  return needsTwo && handsHeld < 2 ? "armed" : "ready";
}

/** Average damage of a weapon's die, to pick the primary of two. */
const dieSize = (item) => Number(String(item.system.damage?.die ?? "d0").slice(1)) * (item.system.damage?.dice ?? 1);

/**
 * Put the weapons into the primary, offhand and carried icons.
 *
 * @param {{ kind: string, state: string }[]} hands  Weapons in hand (or attacks without hand data), best first.
 * @param {Map<string, string>} others  kind -> state for the rest.
 */
function arrange(hands, others) {
  const icons = [];
  const [first, ...rest] = hands;
  if (first) icons.push({ ...first, slot: "primary" });
  // A second weapon of the primary's kind needs real hand data; two attack names don't make two hands.
  const second = rest.find((w) => w.kind !== first.kind || w.inHand);
  if (second) {
    const state = second.state;
    icons.push({ kind: second.kind === first.kind ? "dual" : second.kind, state, slot: "offhand" });
  }
  const shown = new Set(icons.map((i) => i.kind));
  for (const w of [...rest, ...[...others].map(([kind, state]) => ({ kind, state }))]) {
    if (shown.has(w.kind)) continue;
    shown.add(w.kind);
    icons.push({ kind: w.kind, state: w.state });
  }
  return icons.map(({ kind, state, slot }) => (slot ? { kind, state, slot } : { kind, state }));
}

/**
 * Detect an actor's icons.
 *
 * @param {object} actor  Source data: { type, system: { traits: { value } }, items: [], flags }.
 * @param {object} [options]
 * @param {boolean} [options.hideConcealable=false]  World setting: weapons with the concealable trait show nothing until revealed.
 * @param {boolean} [options.countFists=false]  World setting: a humanoid fist counts as a natural attack.
 * @returns {{ icons: { kind: string, state: "ready"|"armed"|null, slot?: "primary"|"offhand" }[], sources: object[] }}
 *   icons in KINDS order; state is null for natural, unarmed and item. Icons without a slot are
 *   carried weapons, natural attacks and unarmed.
 */
export function detect(actor, { hideConcealable = false, countFists = false } = {}) {
  const sources = [];
  if (!actor || actor.type === "vehicle" || actor.type === "loot" || actor.type === "party" || actor.type === "army") {
    return { icons: [], sources };
  }
  const items = actor.items ?? [];
  const traits = new Set(actor.system?.traits?.value ?? []);
  const effectSlugs = new Set(items.filter((i) => i.type === "effect").map((i) => i.system?.slug));
  const readiness = actor.flags?.[DATA_ID]?.readiness ?? "auto";

  /** Every weapon found: { kind, state, held (in hand), inHand (known from an item), die }. */
  const weapons = [];
  const add = (weapon, source) => {
    weapons.push(weapon);
    sources.push({ kind: weapon.kind, state: weapon.state, ...source });
  };
  // Every character has a fist.
  let natural = countFists && actor.type === "character";
  let concealableOnly = true;

  // Weapon items (characters, and NPC weapons their attacks link to).
  const weaponItems = items.filter(isWeaponItem);
  const strikes = items.filter((i) => i.type === "melee");
  for (const item of weaponItems) {
    let kind = weaponKind(item);
    if (kind === "melee" && shotByAttacks(item, strikes)) kind = "ranged";
    const held = item.system.equipped?.carryType === "held" && (item.system.equipped.handsHeld ?? 0) > 0;
    if (!(item.system.traits?.value ?? []).includes("concealable")) concealableOnly = false;
    add({ kind, state: weaponState(item, kind), held, inHand: held, die: dieSize(item) }, { from: "weapon", id: item._id, name: item.name });
  }

  // NPC and hazard attacks not covered by a weapon item.
  const weaponIds = new Set(weaponItems.map((i) => i._id));
  const weaponNames = new Set(weaponItems.map((i) => matchName(i.name)));
  for (const strike of strikes) {
    const linked = strike.flags?.pf2e?.linkedWeapon;
    if ((linked && weaponIds.has(linked)) || weaponNames.has(matchName(strike.name))) continue;
    const ranged = strikeIsRanged(strike);
    if (actor.type === "hazard") {
      add({ kind: ranged ? "ranged" : "melee", state: "ready", held: true }, { from: "hazard", name: strike.name });
      concealableOnly = false;
      continue;
    }
    let cls = classifyName(strike.name);
    const unarmedTrait = (strike.system?.traits?.value ?? []).includes("unarmed");
    if (cls === null && unarmedTrait) cls = "natural";
    if (cls === "basic" && (countFists || !traits.has("humanoid"))) cls = "natural";
    // Built-in weapons only on machines; a dragon's "laser beam" is innate magic.
    if (cls === "tech" && !MACHINE_TRAITS.some((t) => traits.has(t))) cls = "innate";
    sources.push({ from: "strike", name: strike.name, class: cls });
    if (cls === "natural" || cls === "touch") natural = true;
    else if (cls === "weapon" || cls === "tech" || cls === "improvised") {
      // Unlinked weapon attacks have no hand data: Readied, and never counted as dual. Improvised
      // objects are only Armed, and thrown ones are ranged.
      const thrown = (strike.system?.traits?.value ?? []).some((t) => t.startsWith("thrown"));
      const kind = ranged || (cls === "improvised" && thrown) ? "ranged" : "melee";
      const state = cls === "improvised" ? "armed" : "ready";
      add({ kind, state, held: state === "ready" }, { from: "strike", name: strike.name });
      concealableOnly = false;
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

  // Tags and the readiness toggle.
  const hidden =
    readiness === "hidden" ||
    effectSlugs.has(TAGS.hiddenWeapon) ||
    (hideConcealable && readiness === "auto" && weapons.length > 0 && concealableOnly);
  if (hidden) weapons.length = 0;
  const forced = effectSlugs.has(TAGS.alwaysReady) ? "ready" : readiness;
  if (forced === "ready" || forced === "armed") {
    for (const weapon of weapons) {
      weapon.state = readiness === "armed" ? "armed" : "ready";
      weapon.held = weapon.state === "ready";
    }
  }
  if (effectSlugs.has(TAGS.martialArtist)) weapons.push({ kind: "brawler", state: "ready", held: true });

  // Readied weapons first, then the bigger die.
  const rank = (w) => (w.state === "ready" ? 1000 : 0) + (w.die ?? 0);
  const hands = weapons.filter((w) => w.held).sort((a, b) => rank(b) - rank(a));
  const others = new Map();
  for (const w of weapons.filter((w) => !w.held)) if (others.get(w.kind) !== "ready") others.set(w.kind, w.state);

  const icons = arrange(hands, others);
  if (natural) icons.push({ kind: "natural", state: null });
  if (!icons.length) icons.push({ kind: "unarmed", state: null });
  if (heldItems(actor).length && !icons.some((i) => i.slot === "offhand")) icons.push({ kind: "item", state: null, slot: "offhand" });
  icons.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  return { icons, sources };
}
