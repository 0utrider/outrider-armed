/**
 * Turn detection output into the icons to show. Pure functions, no Foundry globals.
 */
import { classifyName } from "../detection/names.js";

/** Matrix rows, in the order the settings window lists them. */
export const ROWS = ["ready", "natural", "item", "armed", "unarmed"];
export const COLUMNS = ["exploration", "combat"];
/** "token": on the token and in the effects panel. "panel": panel only. "none": no effect. */
export const MODES = ["token", "panel", "none"];

// In a fight the board stays clear: creatures are taken to be armed, and tokens fill with other markers.
export const DEFAULT_MATRIX = {
  ready: { exploration: "token", combat: "panel" },
  natural: { exploration: "token", combat: "panel" },
  item: { exploration: "token", combat: "panel" },
  armed: { exploration: "token", combat: "panel" },
  unarmed: { exploration: "none", combat: "panel" },
};

/** A stored matrix with anything missing or unknown filled from the defaults. */
export function fullMatrix(stored) {
  const out = {};
  for (const row of ROWS) {
    out[row] = {};
    for (const col of COLUMNS) {
      const mode = stored?.[row]?.[col];
      out[row][col] = MODES.includes(mode) ? mode : DEFAULT_MATRIX[row][col];
    }
  }
  return out;
}

/** The matrix row an icon belongs to. Weapon kinds go by state, the rest by kind. */
export const rowOf = (icon) => icon.state ?? icon.kind;

/** File stem of an icon, also the tail of its effect slug: "melee-ready", "natural". */
export const iconKey = (icon) => (icon.state ? `${icon.kind}-${icon.state}` : icon.kind);

/** Kinds a hand can hold. "dual" is the crossed swords for a second weapon of the same kind. */
export const HAND_KINDS = ["melee", "ranged", "polearm"];

/**
 * Which icons stand for the two hands. Detection has no left or right: the primary is the first
 * Readied weapon, the offhand the crossed swords, a second Readied weapon or a held item.
 */
export function slotsOf(icons) {
  const hands = icons.filter((i) => HAND_KINDS.includes(i.kind) && i.state === "ready");
  return {
    primary: hands[0] ?? null,
    offhand: icons.find((i) => i.kind === "dual") ?? hands[1] ?? icons.find((i) => i.kind === "item") ?? null,
  };
}

/** A stored slot override ("melee:ready", "item", "none") as an icon; null when automatic. */
export function parseSlot(value) {
  if (!value || value === "auto") return null;
  const [kind, state = null] = value.split(":");
  return { kind, state };
}

/** Replace the hand and natural icons the GM has set. Unset slots stay automatic. */
function applyOverrides(icons, overrides) {
  const auto = slotsOf(icons);
  const primary = parseSlot(overrides.primary);
  const offhand = parseSlot(overrides.offhand);
  let out = icons.filter((i) => !(primary && i === auto.primary) && !(offhand && i === auto.offhand));
  if (primary && primary.kind !== "none") out = [primary, ...out.filter((i) => i.kind !== primary.kind)];
  if (offhand && offhand.kind !== "none") {
    const second = offhand.kind === (primary ?? auto.primary)?.kind;
    const icon = second ? { kind: "dual", state: offhand.state } : offhand;
    out = [...out.filter((i) => i.kind !== icon.kind), icon];
  }
  if (overrides.natural === "off") out = out.filter((i) => i.kind !== "natural");
  if (overrides.natural === "on" && !out.some((i) => i.kind === "natural")) out.push({ kind: "natural", state: null });
  return out;
}

/**
 * Detection, then the GM's slot overrides, then what attack rolls have given away.
 *
 * @param {object[]} detected  Icons from the detection adapter.
 * @param {object} options
 * @param {boolean} [options.item]  Something that is not a weapon or shield is in hand.
 * @param {object} [options.overrides]  { primary, offhand, natural } as stored on the actor.
 * @param {string[]} [options.revealed]  Weapon kinds shown by an attack roll; they count as Readied.
 */
export function composeIcons(detected, { item = false, overrides = {}, revealed = [] } = {}) {
  let icons = detected.map((i) => ({ ...i }));
  // Two weapons show the weapon and the crossed swords beside it. Detection reports "dual" alone.
  const dual = icons.findIndex((i) => i.kind === "dual");
  if (dual >= 0 && !icons.some((i) => i.kind === "melee")) icons.splice(dual, 0, { kind: "melee", state: icons[dual].state });
  if (item) icons.push({ kind: "item", state: null });

  icons = applyOverrides(icons, overrides);

  for (const kind of revealed) {
    const found = icons.filter((i) => i.kind === kind || (kind === "melee" && i.kind === "dual"));
    for (const icon of found) icon.state = "ready";
    if (!found.length) icons.push({ kind, state: "ready" });
  }

  // Unarmed shows when there is no weapon or natural icon.
  const armed = icons.some((i) => i.kind !== "unarmed" && i.kind !== "item");
  icons = icons.filter((i) => i.kind !== "unarmed");
  if (!armed && detected.length) {
    const at = icons.findIndex((i) => i.kind === "item");
    icons.splice(at < 0 ? icons.length : at, 0, { kind: "unarmed", state: null });
  }
  return icons;
}

/**
 * Weapon kinds an attack with this item gives away.
 *
 * @param {object} adapter  Detection adapter.
 * @param {object} actor    Actor source data.
 * @param {object} item     Source data of the weapon or NPC attack that was rolled.
 */
export function revealKinds(adapter, actor, item) {
  if (item?.type !== "weapon" && item?.type !== "melee") return [];
  const humanoid = (actor.system?.traits?.value ?? []).includes("humanoid");
  const unarmed = item.type === "weapon" && item.system?.category === "unarmed";
  const cls = classifyName(item.name);
  if (unarmed || (item.type === "melee" && cls === "basic")) {
    // Jaws and claws are natural, which is always shown already.
    return humanoid && cls !== "natural" && cls !== "touch" ? ["brawler"] : [];
  }
  const linked = item.flags?.pf2e?.linkedWeapon;
  const weapon = linked ? (actor.items ?? []).find((i) => i._id === linked) : null;
  const probe = { type: actor.type, system: actor.system, flags: {}, items: weapon ? [item, weapon] : [item] };
  return adapter
    .detect(probe)
    .icons.map((i) => i.kind)
    .filter((kind) => kind === "melee" || kind === "ranged" || kind === "polearm");
}
