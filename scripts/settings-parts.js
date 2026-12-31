/**
 * The panel shows one row for each color, icon type and state, but they are stored in two settings,
 * `icons` and `display`. This maps a row's key ("colors.ready", "types.melee", "display.armed") to its
 * part of them. Pure, no Foundry globals.
 */
import { DEFAULT_MATRIX, ROWS, fullMatrix } from "./display/compose.js";
import { COLORS, KINDS, fullConfig } from "./icons/custom.js";

const NAMES = { colors: Object.keys(COLORS), adjust: Object.keys(COLORS), types: KINDS, display: ROWS };

/** `{ setting, group, name }` for a row that is part of a setting, or null for a setting of its own. */
export function partOf(key) {
  const [group, name, ...rest] = key.split(".");
  if (rest.length || !NAMES[group]?.includes(name)) return null;
  return { setting: group === "display" ? "display" : "icons", group, name };
}

/** A row's value in its stored setting, with anything missing filled from the defaults. */
export function readPart({ setting, group, name }, stored) {
  return setting === "display" ? fullMatrix(stored)[name] : fullConfig(stored)[group][name];
}

export const defaultPart = (part) => structuredClone(part.setting === "display" ? DEFAULT_MATRIX[part.name] : readPart(part, {}));

/** The whole setting with one row changed. */
export function writePart(part, stored, value) {
  const { setting, group, name } = part;
  if (setting === "display") return { ...fullMatrix(stored), [name]: value };
  const config = fullConfig(stored);
  config[group][name] = value;
  return config;
}

/** The icon choices as a form shows them, saved or not. `value(key)` gives one row's value. */
export function draftConfig(value) {
  const draft = {};
  for (const group of ["colors", "types", "adjust"]) {
    draft[group] = Object.fromEntries(NAMES[group].map((name) => [name, value(`${group}.${name}`)]));
  }
  return fullConfig(draft);
}
