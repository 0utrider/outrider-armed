/**
 * The module's settings pages, as data for the Outpost Panel, which draws them (scripts/lib/outpost-bridge.js).
 * Players have one setting of their own, "Show icons". Everything else is for the GM.
 */
import { DATA_ID, I18N_ROOT, MACRO_FOLDER, PACKAGE_ID, prodActive } from "./constants.js";
import { adapterFor } from "./detection/index.js";
import { COLUMNS, DEFAULT_MATRIX, ROWS } from "./display/compose.js";
import { COLORS, KINDS, imageSlots } from "./icons/custom.js";
import { defaultPart, draftConfig, partOf, readPart, writePart } from "./settings-parts.js";
import { drawAdjust, drawColor, drawDisplay, drawType, iconError } from "./ui/settings-controls.js";

const S = `${I18N_ROOT}.Settings`;
const t = (key) => game.i18n.localize(`${S}.${key}`);

const toggle = (key, extra) => ({ key, type: "switch", label: `${S}.${key}.Name`, hint: `${S}.${key}.Hint`, ...extra });
/** A row that is part of a setting. The panel cannot see that it belongs to a world setting, so it says so with `gm`. */
const part = (key, label, hint, extra) => ({ key, type: "custom", gm: true, label: `${S}.${label}`, hint: `${S}.${hint}`, ...extra });

const general = () => [
  toggle("showIcons"),
  ...["countFists", "hideConcealable", "hoverIcons", "playerOverride"].map((key) => toggle(key, { gm: true })),
];

const display = () =>
  ROWS.map((row) =>
    part(`display.${row}`, `Row.${row}`, `RowHint.${row}`, {
      render: (element, field) => drawDisplay(element, field, field.form.value(`colors.${row === "armed" ? "carried" : row}`)),
      defaultText: COLUMNS.map((c) => `${t(`Column.${c}`)}: ${t(`Mode.${DEFAULT_MATRIX[row][c]}`)}`).join(", "),
    }),
  );

const names = Object.keys(COLORS);
const icons = () => [
  {
    title: `${S}.Icons.Group.colors`,
    fields: names.map((name) =>
      part(`colors.${name}`, `Icons.Color.${name}`, `Icons.ColorHint.${name}`, {
        render: (element, field) => drawColor(element, field, t(`Icons.Color.${name}`)),
        defaultText: COLORS[name],
      }),
    ),
  },
  {
    title: `${S}.Icons.Group.types`,
    fields: KINDS.map((kind) =>
      part(`types.${kind}`, `Icons.Kind.${kind}`, `Icons.KindHint.${kind}`, {
        render: (element, field) => drawType(element, field, kind, t(`Icons.Kind.${kind}`)),
        defaultText: `${S}.Icons.Source.default`,
      }),
    ),
  },
  {
    title: `${S}.Icons.Group.adjust`,
    hint: `${S}.Icons.Group.adjustHint`,
    fields: names.map((name) =>
      part(`adjust.${name}`, `Icons.Adjust.${name}`, `Icons.AdjustHint.${name}`, {
        render: drawAdjust,
        defaultText: `${S}.Icons.Adjust.none`,
        needs: (form) => imageSlots(draftConfig(form.value)).has(name),
      }),
    ),
  },
];

const stored = (key) => game.settings.get(DATA_ID, key);
const initial = (key) => game.settings.settings.get(`${DATA_ID}.${key}`).default;

const defaultOf = (key) => {
  const row = partOf(key);
  return row ? defaultPart(row) : initial(key);
};
async function write(key, value) {
  const row = partOf(key);
  if (!row) return game.settings.set(DATA_ID, key, value);
  const error = row.group === "types" ? iconError(value) : null;
  if (error) {
    // The panel only says that saving failed, and keeps the edit. This says why.
    ui.notifications.error(`${t(`Icons.Kind.${row.name}`)}: ${error}`);
    throw new Error(error);
  }
  // Read again each time, so rows saved one after another, or by another GM, are all kept.
  await game.settings.set(DATA_ID, row.setting, writePart(row, stored(row.setting), value));
}
const io = {
  read(key) {
    const row = partOf(key);
    return row ? readPart(row, stored(row.setting)) : stored(key);
  },
  defaultOf,
  write,
  clear: (key) => write(key, defaultOf(key)),
};

/** The declaration, or null when this copy has nothing to show. Read once the settings are registered. */
export function declaration() {
  if (prodActive() || !adapterFor(game.system.id)) return null;
  return {
    schema: 1,
    id: DATA_ID,
    title: "Armed & Dangerous",
    image: `modules/${PACKAGE_ID}/assets/outrider-armed.webp`,
    sections: [
      { id: "general", label: `${S}.Tab.general`, icon: "fa-solid fa-sliders", fields: general() },
      { id: "defaults", label: `${S}.Tab.defaults`, icon: "fa-solid fa-table-cells", gm: true, groups: [{ hint: `${S}.ModeHint`, fields: display() }] },
      { id: "icons", label: `${S}.Tab.icons`, icon: "fa-solid fa-icons", gm: true, groups: icons() },
    ],
    macros: { folder: MACRO_FOLDER.id },
    io,
  };
}
