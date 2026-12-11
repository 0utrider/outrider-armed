/** Quick select: set what the selected tokens show, one slot at a time. Changes apply at once. */
import { CSS, I18N_ROOT, PACKAGE_ID } from "../constants.js";
import { iconKey, parseSlot, slotsOf, HAND_KINDS } from "../display/compose.js";
import { explain } from "../display/explain.js";
import { canOverride, evaluate, hide, resetToAuto, setSlot } from "../display/sync.js";
import { iconSrc } from "../display/art.js";

const t = (key, data) => game.i18n.format(`${I18N_ROOT}.Quick.${key}`, data);
const esc = (text) => foundry.utils.escapeHTML(String(text));

const CHOICES = {
  primary: ["auto", ...HAND_KINDS, "none"],
  offhand: ["auto", ...HAND_KINDS, "item", "none"],
  natural: ["auto", "on", "off"],
};

let open = null;

export class QuickSelect extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${CSS}-quick`,
    classes: [`${CSS}-window`, `${CSS}-quick`],
    window: { title: `${I18N_ROOT}.Quick.Title`, icon: "fa-solid fa-shield-halved" },
    position: { width: 440, height: "auto" },
    actions: {
      pick: QuickSelect.pick,
      state: QuickSelect.state,
      auto: QuickSelect.auto,
      hide: QuickSelect.hide,
    },
  };

  constructor(tokens, options) {
    super(options);
    this.tokens = tokens;
  }

  get actors() {
    return this.tokens.map((token) => token.actor).filter(canOverride);
  }

  /** The override, or else the automatic icon, that a hand slot shows. A second weapon takes the primary's kind. */
  #slot(view, slot) {
    const stored = parseSlot(view.overrides[slot]);
    const hands = slotsOf(view.icons);
    const icon = hands[slot];
    const kind = icon?.kind === "dual" ? hands.primary?.kind : icon?.kind;
    return { value: stored?.kind ?? "auto", kind: kind ?? null, state: stored?.state ?? icon?.state ?? "ready" };
  }

  async _renderHTML() {
    const [actor] = this.actors;
    const view = evaluate(actor);
    const button = (action, data, label, on) =>
      `<button type="button" data-action="${action}" ${data} class="${on ? "active" : ""}" aria-pressed="${on}">${label}</button>`;

    const row = (slot) => {
      const current = slot === "natural" ? { value: view.overrides.natural ?? "auto" } : this.#slot(view, slot);
      const kinds = CHOICES[slot]
        .map((v) => button("pick", `data-slot="${slot}" data-value="${v}"`, t(`Choice.${v}`), v === current.value))
        .join("");
      const states = HAND_KINDS.includes(current.kind)
        ? `<div class="${CSS}-choices">${["ready", "armed"]
            .map((s) => button("state", `data-slot="${slot}" data-value="${s}"`, t(`Choice.${s}`), s === current.state))
            .join("")}</div>`
        : "";
      return `<fieldset><legend>${t(`Slot.${slot}`)}</legend><div class="${CSS}-choices">${kinds}</div>${states}</fieldset>`;
    };

    const sources = await Promise.all(view.icons.map((i) => iconSrc(i, { write: false })));
    const icons = view.icons
      .map((i, n) => `<img src="${esc(sources[n])}" alt="${esc(iconKey(i))}" data-tooltip="${esc(game.i18n.localize(`${I18N_ROOT}.Effect.${iconKey(i)}`))}">`)
      .join("");
    const why = explain(view.data, view.detection, view)
      .map((line) => `<li>${esc(t(`Why.${line.key}`, line.data))}</li>`)
      .join("");
    const others = this.actors.length - 1;

    return `
      <header class="${CSS}-quick-head">
        <strong>${esc(this.tokens[0].name)}${others ? ` ${esc(t("More", { count: others }))}` : ""}</strong>
        <span>${icons}</span>
      </header>
      ${row("primary")}${row("offhand")}${row("natural")}
      <ul class="${CSS}-why">${why}</ul>
      <footer class="form-footer">
        <button type="button" data-action="auto"><i class="fa-solid fa-rotate-left"></i> ${t("Auto")}</button>
        <button type="button" data-action="hide" class="${view.readiness === "hidden" ? "active" : ""}"><i class="fa-solid fa-eye-slash"></i> ${t("Hide")}</button>
      </footer>`;
  }

  _replaceHTML(html, content) {
    content.innerHTML = html;
  }

  async #apply(change) {
    await change(this.actors);
    await this.render();
  }

  static async pick(_event, target) {
    const { slot, value } = target.dataset;
    const state = HAND_KINDS.includes(value) ? `:${this.#slot(evaluate(this.actors[0]), slot).state}` : "";
    await this.#apply((actors) => setSlot(actors, slot, `${value}${state}`));
  }

  static async state(_event, target) {
    const { slot, value } = target.dataset;
    const { kind } = this.#slot(evaluate(this.actors[0]), slot);
    await this.#apply((actors) => setSlot(actors, slot, `${kind}:${value}`));
  }

  static async auto() {
    await this.#apply((actors) => resetToAuto(actors));
  }

  static async hide() {
    await this.#apply((actors) => hide(actors));
  }

  /** Follow gear changes made while the window is open. */
  _onFirstRender() {
    const refresh = (doc) => {
      const actor = doc.documentName === "Actor" ? doc : doc.parent;
      if (this.actors.some((a) => a.uuid === actor?.uuid)) this.render();
    };
    this.hooks = ["updateActor", "createItem", "updateItem", "deleteItem"].map((name) => [name, Hooks.on(name, refresh)]);
  }

  _onClose() {
    for (const [name, id] of this.hooks ?? []) Hooks.off(name, id);
    if (open === this) open = null;
  }
}

/** Open for these tokens (default: the selected ones), replacing any open window. */
export async function openQuickSelect(tokens = canvas.tokens.controlled) {
  const list = tokens.filter((token) => canOverride(token.actor));
  if (!list.length) return ui.notifications.warn(game.i18n.localize(`${I18N_ROOT}.Notify.SelectToken`));
  await open?.close();
  open = new QuickSelect(list);
  return open.render({ force: true });
}

/** The Token HUD button. It acts on every selected token when the clicked one is among them. */
export function addHudButton(hud, element) {
  const token = hud.object;
  const column = element.querySelector(".col.left");
  if (!column || !canOverride(token?.actor)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = `control-icon ${CSS}-hud`;
  button.dataset.tooltip = `${I18N_ROOT}.Quick.Title`;
  button.innerHTML = `<img src="modules/${PACKAGE_ID}/icons/hud.svg" alt="">`;
  button.addEventListener("click", () => {
    const selected = canvas.tokens.controlled;
    openQuickSelect(selected.includes(token) ? [token, ...selected.filter((s) => s !== token)] : [token]);
  });
  column.append(button);
}
