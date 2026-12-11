/**
 * Keeps each actor's icon effects in step with what detection says. Effects are document writes, so
 * only the active GM does them.
 */
import { AUTO_TAG_NAME, DATA_ID, I18N_ROOT, PACKAGE_ID } from "../constants.js";
import { adapterFor } from "../detection/index.js";
import { TAGS } from "../detection/pf2e.js";
import { composeIcons, fullMatrix, iconKey, revealKinds, rowOf } from "./compose.js";

const ACTOR_TYPES = new Set(["character", "npc", "hazard", "familiar"]);
const DELAY = 100;

const isOurs = (item) => !!item.flags?.[DATA_ID]?.icon;
const isWriter = () => game.user.isActiveGM;

const timers = new Map();
const chains = new Map();

/** Debounced, and one at a time per actor so two changes can't both create the same effect. */
export function schedule(actor) {
  if (!actor || !isWriter() || !ACTOR_TYPES.has(actor.type) || actor.pack) return;
  const key = actor.uuid;
  clearTimeout(timers.get(key));
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      const chain = (chains.get(key) ?? Promise.resolve())
        .then(() => sync(actor))
        .catch((err) => console.error(`${PACKAGE_ID} | could not update icons for ${actor.name}`, err));
      chains.set(key, chain);
    }, DELAY),
  );
}

/** The scenes whose tokens are kept current: the one on screen and the active one. */
const scenes = () => new Set([canvas.scene, game.scenes.active].filter(Boolean));

export function scheduleAll() {
  if (!isWriter()) return;
  for (const scene of scenes()) for (const token of scene.tokens) schedule(token.actor);
}

/** True when a change to this actor should be followed. */
function watched(actor) {
  if (actor.isToken || actor.items.some(isOurs)) return true;
  return [...scenes()].some((s) => s.tokens.some((t) => t.actorLink && t.actorId === actor.id));
}

const inCombat = (actor) =>
  game.combats.some((c) => c.started && c.combatants.some((cb) => cb.actor?.uuid === actor.uuid));

/** What an actor shows right now, and what that was worked out from. */
export function evaluate(actor) {
  const data = actor.toObject();
  const detection = adapterFor(game.system.id).detect(data, {
    countFists: game.settings.get(DATA_ID, "countFists"),
    hideConcealable: game.settings.get(DATA_ID, "hideConcealable"),
  });
  const flags = data.flags?.[DATA_ID] ?? {};
  const state = { readiness: flags.readiness ?? "auto", overrides: flags.slots ?? {}, revealed: flags.revealed ?? [] };
  let icons = composeIcons(detection.icons, state);
  // A hazard without attacks is not an unarmed creature.
  if (actor.type === "hazard") icons = icons.filter((i) => i.kind !== "unarmed");
  return { data, detection, icons, ...state };
}

/** The icons an actor should have, keyed by effect slug, with whether each shows on the token. */
function wanted(actor) {
  const { icons } = evaluate(actor);

  const matrix = fullMatrix(game.settings.get(DATA_ID, "display"));
  const column = inCombat(actor) ? "combat" : "exploration";
  const out = new Map();
  for (const icon of icons) {
    const mode = matrix[rowOf(icon)]?.[column] ?? "token";
    if (mode !== "none") out.set(`armed-${iconKey(icon)}`, { icon, show: mode === "token" });
  }
  return out;
}

/** Icons with their own SF2e art. */
const SF2E_ART = new Set(["melee-ready", "ranged-ready", "ranged-armed"]);

export const imagePath = (icon) => {
  const key = iconKey(icon);
  const suffix = game.system.id === "sf2e" && SF2E_ART.has(key) ? "-sf2e" : "";
  return `modules/${PACKAGE_ID}/icons/${key}${suffix}.svg`;
};

function effectSource(slug, { icon, show }) {
  return {
    type: "effect",
    name: game.i18n.localize(`${I18N_ROOT}.Effect.${iconKey(icon)}`),
    img: imagePath(icon),
    system: { slug, tokenIcon: { show }, duration: { value: -1, unit: "unlimited" } },
    flags: { [DATA_ID]: { icon: iconKey(icon) } },
  };
}

async function sync(actor) {
  if (!isWriter()) return;
  // An unlinked token may have been deleted while this waited.
  if (actor.isToken && !actor.token?.parent?.tokens.has(actor.token.id)) return;
  if (!actor.isToken && !game.actors.has(actor.id)) return;

  const want = wanted(actor);
  const remove = [];
  const update = [];
  for (const item of actor.items.filter(isOurs)) {
    const slug = item.system.slug;
    const entry = want.get(slug);
    if (!entry) {
      remove.push(item.id);
      continue;
    }
    want.delete(slug);
    const img = imagePath(entry.icon);
    if (item.system.tokenIcon?.show !== entry.show || item.img !== img) {
      update.push({ _id: item.id, img, "system.tokenIcon.show": entry.show });
    }
  }
  if (remove.length) await actor.deleteEmbeddedDocuments("Item", remove);
  if (update.length) await actor.updateEmbeddedDocuments("Item", update);
  if (want.size) await actor.createEmbeddedDocuments("Item", [...want].map(([slug, e]) => effectSource(slug, e)));
}

/** The Martial Artist tag added by an unarmed strike, as in the Effects pack. */
const martialArtistSource = () => ({
  type: "effect",
  name: AUTO_TAG_NAME,
  img: "icons/svg/combat.svg",
  system: {
    slug: TAGS.martialArtist,
    description: { value: "<p>Shows this creature as a brawler.</p>" },
    tokenIcon: { show: false },
    duration: { value: -1, unit: "unlimited" },
  },
  flags: { [DATA_ID]: { revealedTag: true } },
});

const hasTag = (actor, slug) => actor.items.some((i) => i.type === "effect" && i.system?.slug === slug);

/** Strikes can arrive together, so one tag at a time per actor. */
const tagging = new Set();

async function tagMartialArtist(actor) {
  if (tagging.has(actor.uuid) || hasTag(actor, TAGS.martialArtist)) return;
  tagging.add(actor.uuid);
  try {
    await actor.createEmbeddedDocuments("Item", [martialArtistSource()]);
  } finally {
    tagging.delete(actor.uuid);
  }
}

/**
 * An attack roll gives the weapon away until the GM sets Auto again. An unarmed strike by a humanoid
 * turns on the Martial Artist tag.
 */
async function onAttack(message) {
  // Each system files its message flags under its own id: pf2e or sf2e.
  if (!isWriter() || message.flags?.[game.system.id]?.context?.type !== "attack-roll") return;
  const actor = message.actor;
  const item = message.item;
  if (!actor || !item || !ACTOR_TYPES.has(actor.type)) return;
  // A character's traits come from its ancestry, so they are only in the prepared data, not the source.
  const data = actor.toObject();
  data.system.traits = { ...data.system.traits, value: [...(actor.system.traits?.value ?? [])] };
  const kinds = revealKinds(adapterFor(game.system.id), data, item.toObject());
  const known = actor.flags?.[DATA_ID]?.revealed ?? [];
  if (kinds.includes("brawler")) await tagMartialArtist(actor);
  const added = kinds.filter((k) => k !== "brawler" && !known.includes(k));
  if (added.length) await actor.update({ [`flags.${DATA_ID}.revealed`]: [...known, ...added] });
}

/** The GM, or an owner when the world lets players override. */
export const canOverride = (actor) =>
  !!actor && ACTOR_TYPES.has(actor.type) && (game.user.isGM || (game.settings.get(DATA_ID, "playerOverride") && actor.isOwner));

const AUTO_SLOTS = { primary: "auto", offhand: "auto", natural: "auto" };

/** Write overrides to each actor. A change by hand replaces what earlier attacks revealed. */
async function write(actors, readiness, slots) {
  for (const actor of actors.filter(canOverride)) {
    const changes = { [`flags.${DATA_ID}.revealed`]: [], [`flags.${DATA_ID}.readiness`]: readiness };
    for (const [slot, value] of Object.entries(slots)) changes[`flags.${DATA_ID}.slots.${slot}`] = value;
    await actor.update(changes);
    // A tag the GM added stays; one an attack added goes with the rest of what attacks revealed.
    const tags = actor.items.filter((i) => i.flags?.[DATA_ID]?.revealedTag).map((i) => i.id);
    if (tags.length) await actor.deleteEmbeddedDocuments("Item", tags);
    schedule(actor);
  }
}

export const setSlot = (actors, slot, value) => write(actors, "auto", { [slot]: value });

/** Show no weapons until one is used in an attack or the actor is set back to Auto. */
export const hide = (actors) => write(actors, "hidden", AUTO_SLOTS);

/** Back to automatic: forget attack reveals and overrides. Defaults to the selected tokens. */
export async function resetToAuto(actors = canvas.tokens.controlled.map((t) => t.actor)) {
  const list = actors.filter(canOverride);
  if (!list.length) return ui.notifications.warn(game.i18n.localize(`${I18N_ROOT}.Notify.SelectToken`));
  await write(list, "auto", AUTO_SLOTS);
}

export function registerSync() {
  const onItem = (item) => {
    const actor = item.parent;
    if (actor?.documentName === "Actor" && !isOurs(item) && watched(actor)) schedule(actor);
  };
  Hooks.on("createItem", onItem);
  Hooks.on("updateItem", onItem);
  Hooks.on("deleteItem", onItem);
  Hooks.on("updateActor", (actor) => watched(actor) && schedule(actor));
  Hooks.on("createToken", (token) => schedule(token.actor));
  Hooks.on("canvasReady", scheduleAll);
  Hooks.on("userConnected", scheduleAll);
  for (const hook of ["createCombatant", "deleteCombatant", "updateCombat", "deleteCombat"]) {
    Hooks.on(hook, scheduleAll);
  }
  Hooks.on("createChatMessage", (message) => {
    onAttack(message).catch((err) => console.error(`${PACKAGE_ID} | reveal on attack failed`, err));
  });
  scheduleAll();
}
