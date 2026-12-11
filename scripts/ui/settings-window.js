/**
 * The settings window, laid out like the other Outrider modules: search, a tab for each section,
 * nothing stored until Save, changed fields marked, a reset on every field and Reset Defaults for the
 * form.
 */
import { CSS, DATA_ID, I18N_ROOT, PACKAGE_ID } from "../constants.js";
import { iconConfig } from "../display/art.js";
import { COLUMNS, DEFAULT_MATRIX, MODES, ROWS, fullMatrix } from "../display/compose.js";
import {
  ICONES_URL, ICON_FIELDS, browseImage, defaultIcon, iconError, iconRow, readIcon, refreshIcons, setIcon, storedIcon,
  writeIcon,
} from "./icons-tab.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const OUTPOST_URL = "https://0utrider.github.io/outpost/";
const t = (key) => game.i18n.localize(`${I18N_ROOT}.Settings.${key}`);

/**
 * A switch holds one boolean setting; a states row holds one row of the display matrix; an icons row
 * (which has a type) holds one part of the icons setting.
 */
const SECTIONS = [
  {
    id: "general",
    icon: "fa-solid fa-sliders",
    fields: [
      { key: "showIcons" },
      { key: "countFists", gmOnly: true },
      { key: "hideConcealable", gmOnly: true },
      { key: "hoverIcons", gmOnly: true }, { key: "playerOverride", gmOnly: true },
    ],
  },
  {
    id: "defaults",
    icon: "fa-solid fa-table-cells",
    fields: ROWS.map((row) => ({ key: `display.${row}`, row, gmOnly: true })),
  },
  {
    id: "icons",
    icon: "fa-solid fa-icons",
    fields: ICON_FIELDS,
  },
];

const visible = (section) => section.fields.filter((f) => !f.gmOnly || game.user.isGM);
const fields = () => SECTIONS.flatMap(visible);

const stored = (f) =>
  f.type ? storedIcon(f, iconConfig()) : f.row ? fullMatrix(game.settings.get(DATA_ID, "display"))[f.row] : game.settings.get(DATA_ID, f.key);
const defaultOf = (f) =>
  f.type ? defaultIcon(f) : f.row ? DEFAULT_MATRIX[f.row] : game.settings.settings.get(`${DATA_ID}.${f.key}`).default;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export class SettingsWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${CSS}-settings`,
    tag: "form",
    classes: [`${CSS}-settings`],
    window: { title: `${I18N_ROOT}.Settings.Title`, icon: "fa-solid fa-shield-halved", resizable: true },
    position: { width: 860, height: 560 },
    form: { handler: SettingsWindow.#onSubmit, closeOnSubmit: false, submitOnChange: false },
    actions: {
      // not "tab": that name is Foundry's own tab action
      pickTab: SettingsWindow.#onTab,
      reset: SettingsWindow.#onReset,
      resetAll: SettingsWindow.#onResetAll,
      openOutpost: SettingsWindow.#onOpenOutpost,
      openIcones: SettingsWindow.#onOpenIcones,
      browse: SettingsWindow.#onBrowse,
    },
  };

  static PARTS = {
    body: { template: `modules/${PACKAGE_ID}/templates/settings.hbs`, scrollable: [`.${CSS}-set-panels`] },
  };

  #tab = SECTIONS[0].id;
  #query = "";
  #base = new Map(); // key -> what the field held when it was drawn

  async _prepareContext() {
    const config = iconConfig();
    const dots = { ready: config.colors.ready, armed: config.colors.carried, ...config.colors };
    const row = (f) => {
      if (f.type) return iconRow(f, config);
      const value = stored(f);
      return {
        key: f.key,
        label: t(f.row ? `Row.${f.row}` : `${f.key}.Name`),
        hint: t(f.row ? `RowHint.${f.row}` : `${f.key}.Hint`),
        dot: f.row ?? "",
        dotColor: dots[f.row] ?? "",
        isSwitch: !f.row,
        checked: value === true,
        columns: f.row
          ? COLUMNS.map((column) => ({
              name: `${f.key}.${column}`,
              label: t(`Column.${column}`),
              options: MODES.map((m) => ({ value: m, label: t(`Mode.${m}`), selected: m === value[column] })),
            }))
          : [],
      };
    };
    return {
      query: this.#query,
      icon: `modules/${PACKAGE_ID}/assets/header.webp`,
      outpostIcon: `modules/${PACKAGE_ID}/assets/outpost-128.webp`,
      note: t(game.user.isGM ? "NoteGM" : "Note"),
      tabs: SECTIONS.filter((s) => visible(s).length).map((s) => ({
        id: s.id,
        icon: s.icon,
        label: t(`Tab.${s.id}`),
        note: s.id === "defaults" ? t("ModeHint") : "",
        active: s.id === this.#tab,
        rows: visible(s).map(row),
        isIcons: s.id === "icons",
      })),
    };
  }

  /** The wheel never edits a value: it scrolls the window instead. */
  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.element.addEventListener(
      "wheel",
      (event) => {
        if (!event.target.closest?.("select, input[type=range]")) return;
        event.stopImmediatePropagation();
        event.target.blur?.();
      },
      { capture: true, passive: true },
    );
    for (const name of ["input", "change"]) {
      this.element.addEventListener(name, (event) => {
        const row = event.target.closest("[data-row]");
        if (!row) return;
        this.#mark(row);
        const f = fields().find((x) => x.key === row.dataset.row);
        if (f?.type) refreshIcons(this.element, f);
      });
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.#base.clear();
    for (const f of fields()) {
      this.#base.set(f.key, this.#read(f));
      this.#mark(this.#row(f.key));
    }
    this.element.querySelector(`.${CSS}-set-search`)?.addEventListener("input", (event) => {
      this.#query = event.currentTarget.value;
      this.#filter();
    });
    refreshIcons(this.element);
    this.#filter();
  }

  #row(key) {
    return this.element.querySelector(`[data-row="${key}"]`);
  }

  /** The value a field shows now, in the shape the setting stores. */
  #read(f) {
    const row = this.#row(f.key);
    if (f.type) return readIcon(row, f);
    if (!f.row) return row.querySelector(`[name="${f.key}"]`).checked;
    return Object.fromEntries(COLUMNS.map((c) => [c, row.querySelector(`[name="${f.key}.${c}"]`).value]));
  }

  #write(f, value) {
    const row = this.#row(f.key);
    if (f.type) writeIcon(row, f, value);
    else if (!f.row) row.querySelector(`[name="${f.key}"]`).checked = value === true;
    else for (const c of COLUMNS) row.querySelector(`[name="${f.key}.${c}"]`).value = value[c];
    this.#mark(row);
  }

  /** Marks a row changed since it was drawn, and dims its reset button while it sits at its default. */
  #mark(row) {
    const f = fields().find((x) => x.key === row?.dataset.row);
    if (!f || !this.#base.has(f.key)) return;
    const value = this.#read(f);
    row.classList.toggle("is-changed", !same(value, this.#base.get(f.key)));
    row.querySelector(`.${CSS}-set-reset-field`).disabled = same(value, defaultOf(f));
  }

  /** Search shows matching rows from every tab. */
  #filter() {
    const words = this.#query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    this.element.classList.toggle(`${CSS}-searching`, words.length > 0);
    for (const row of this.element.querySelectorAll(`.${CSS}-set-row`)) {
      const text = row.querySelector(`.${CSS}-set-text`).textContent.toLocaleLowerCase();
      row.hidden = words.length > 0 && !words.every((w) => text.includes(w));
    }
    for (const panel of this.element.querySelectorAll(`.${CSS}-set-panel`)) {
      panel.classList.toggle("has-match", !!panel.querySelector(`.${CSS}-set-row:not([hidden], .is-unused)`));
    }
  }

  /** Tabs switch in place, so the form keeps what was set on the other tab. */
  static #onTab(_event, target) {
    this.#tab = target.dataset.tab;
    for (const el of this.element.querySelectorAll("[data-tab]")) el.classList.toggle("active", el.dataset.tab === this.#tab);
    for (const el of this.element.querySelectorAll("[data-panel]")) el.classList.toggle("active", el.dataset.panel === this.#tab);
  }

  static #onReset(_event, target) {
    const f = fields().find((x) => x.key === target.dataset.key);
    if (!f) return;
    this.#write(f, defaultOf(f));
    if (f.type) refreshIcons(this.element, f);
  }

  /** Every field back to its default. Form only: nothing is stored until Save. */
  static #onResetAll() {
    for (const f of fields()) this.#write(f, defaultOf(f));
    refreshIcons(this.element);
  }

  static #onOpenIcones() {
    window.open(ICONES_URL, "_blank", "noopener,noreferrer");
  }

  static #onBrowse(_event, target) {
    browseImage(this.element, target.dataset.kind);
  }

  static #onOpenOutpost() {
    window.open(OUTPOST_URL, "_blank", "noopener,noreferrer");
  }

  /** Saves what changed since the window was drawn, and nothing else. */
  static async #onSubmit() {
    const changed = fields().filter((f) => !same(this.#read(f), this.#base.get(f.key)));
    if (!changed.length) return;
    // Refuse the whole save, so what was typed stays in the form to be fixed.
    const error = changed.map((f) => f.type && iconError(f, this.#read(f))).find(Boolean);
    if (error) return ui.notifications.error(error);
    const matrix = fullMatrix(game.settings.get(DATA_ID, "display"));
    const icons = iconConfig();
    for (const f of changed) {
      if (f.type) setIcon(icons, f, this.#read(f));
      else if (f.row) matrix[f.row] = this.#read(f);
      else await game.settings.set(DATA_ID, f.key, this.#read(f));
    }
    if (changed.some((f) => f.row)) await game.settings.set(DATA_ID, "display", matrix);
    if (changed.some((f) => f.type)) await game.settings.set(DATA_ID, "icons", icons);
    ui.notifications.info(t("Saved"));
    await this.render();
  }
}
