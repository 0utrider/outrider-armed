/**
 * Keeps each actor's icon effects in step with what detection says. Effects are document writes, so
 * only the active GM does them.
 */
import { DATA_ID, I18N_ROOT, PACKAGE_ID } from "../constants.js";
import { adapterFor } from "../detection/index.js";
import { heldItems } from "../detection/held.js";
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

/** The icons an actor should have, keyed by effect slug, with whether each shows on the token. */
function wanted(actor) {
  const data = actor.toObject();
  const adapter = adapterFor(game.system.id);
  let icons = composeIcons(adapter.detect(data).icons, {
    item: heldItems(data).length > 0,
    revealed: data.flags?.[DATA_ID]?.revealed ?? [],
  });
  // A hazard without attacks is not an unarmed creature.
  if (actor.type === "hazard") icons = icons.filter((i) => i.kind !== "unarmed");

  const matrix = fullMatrix(game.settings.get(DATA_ID, "display"));
  const column = inCombat(actor) ? "combat" : "exploration";
  const out = new Map();
  for (const icon of icons) {
    const mode = matrix[rowOf(icon)]?.[column] ?? "token";
    if (mode !== "none") out.set(`armed-${iconKey(icon)}`, { icon, show: mode === "token" });
  }
  return out;
}

const imagePath = (icon) => `modules/${PACKAGE_ID}/icons/${iconKey(icon)}.svg`;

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

/** An attack roll gives the weapon away until the GM sets Auto again. */
async function onAttack(message) {
  if (!isWriter() || message.flags?.pf2e?.context?.type !== "attack-roll") return;
  const actor = message.actor;
  const item = message.item;
  if (!actor || !item || !ACTOR_TYPES.has(actor.type)) return;
  // A character's traits come from its ancestry, so they are only in the prepared data, not the source.
  const data = actor.toObject();
  data.system.traits = { ...data.system.traits, value: [...(actor.system.traits?.value ?? [])] };
  const kinds = revealKinds(adapterFor(game.system.id), data, item.toObject());
  const known = actor.flags?.[DATA_ID]?.revealed ?? [];
  const added = kinds.filter((k) => !known.includes(k));
  if (added.length) await actor.update({ [`flags.${DATA_ID}.revealed`]: [...known, ...added] });
}

/** Back to automatic: forget attack reveals and overrides. Defaults to the selected tokens. */
export async function resetToAuto(actors = canvas.tokens.controlled.map((t) => t.actor)) {
  if (!game.user.isGM) return;
  const list = actors.filter(Boolean);
  if (!list.length) return ui.notifications.warn(game.i18n.localize(`${I18N_ROOT}.Notify.SelectToken`));
  for (const actor of list) {
    await actor.update({ [`flags.${DATA_ID}.revealed`]: [], [`flags.${DATA_ID}.readiness`]: "auto" });
    schedule(actor);
  }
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
