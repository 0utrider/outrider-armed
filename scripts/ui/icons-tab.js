/**
 * The Icons tab of the settings window: disc colors, image sliders and the art of each icon type.
 * Its fields follow the window's rules (nothing stored until Save, reset per field), and each row
 * previews what the form would make.
 */
import { CSS, I18N_ROOT } from "../constants.js";
import { adjustImage, defaultSvg, shippedPath } from "../display/art.js";
import { COLORS, KINDS, SOURCES, fullConfig, hasCustomImage, planIcon } from "../icons/custom.js";
import { cleanSvg } from "../icons/svg.js";

export const ICONES_URL = "https://icones.js.org/";
const WEAPON_KINDS = new Set(["melee", "ranged", "polearm", "dual", "brawler"]);
const t = (key, data) => game.i18n.format(`${I18N_ROOT}.Settings.Icons.${key}`, data);

export const ICON_FIELDS = [
  ...Object.keys(COLORS).map((name) => ({ key: `colors.${name}`, type: "color", name, gmOnly: true })),
  { key: "adjust", type: "adjust", gmOnly: true },
  ...KINDS.map((kind) => ({ key: `types.${kind}`, type: "icon", kind, gmOnly: true })),
];

const part = (config, f) =>
  f.type === "color" ? config.colors[f.name] : f.type === "adjust" ? config.adjust : config.types[f.kind];

export const storedIcon = (f, config) => part(config, f);
export const defaultIcon = (f) => part(fullConfig({}), f);

/** Put one field's value into a config. */
export function setIcon(config, f, value) {
  if (f.type === "color") config.colors[f.name] = value;
  else if (f.type === "adjust") config.adjust = value;
  else config.types[f.kind] = value;
}

const input = (row, name) => row.querySelector(`[name="${name}"]`);
const ADJUST = ["tint", "hue", "brightness"];
const TYPE = ["source", "svg", "color", "image"];

export function readIcon(row, f) {
  if (f.type === "color") return input(row, f.key).value;
  if (f.type === "adjust") {
    return {
      tint: input(row, "adjust.tint").value,
      hue: Number(input(row, "adjust.hue").value),
      brightness: Number(input(row, "adjust.brightness").value),
    };
  }
  const value = Object.fromEntries(TYPE.map((p) => [p, input(row, `${f.key}.${p}`).value]));
  value.image = value.image.trim();
  return value;
}

export function writeIcon(row, f, value) {
  if (f.type === "color") input(row, f.key).value = value;
  else for (const p of f.type === "adjust" ? ADJUST : TYPE) input(row, `${f.key}.${p}`).value = value[p];
}

/** What the template needs to draw one row. */
export function iconRow(f, config) {
  const value = part(config, f);
  const base = { key: f.key, dot: "" };
  if (f.type === "color") {
    return { ...base, isColor: true, value, label: t(`Color.${f.name}`), hint: t(`ColorHint.${f.name}`) };
  }
  if (f.type === "adjust") {
    return { ...base, isAdjust: true, ...value, label: t("Adjust.Name"), hint: t("Adjust.Hint") };
  }
  return {
    ...base,
    isIcon: true,
    kind: f.kind,
    ...value,
    label: t(`Kind.${f.kind}`),
    hint: t(`KindHint.${f.kind}`),
    sources: SOURCES.map((s) => ({ value: s, label: t(`Source.${s}`), selected: s === value.source })),
  };
}

/** Why a field can't be saved as it is, or null. */
export function iconError(f, value) {
  if (f.type !== "icon") return null;
  if (value.source === "svg" && value.svg.trim()) {
    const clean = cleanSvg(value.svg);
    if (!clean.ok) return t(`Error.${clean.error}`, { detail: clean.detail ?? "" });
  }
  // Foundry refuses an effect image whose path has no image extension.
  if (value.source === "image" && value.image && !foundry.helpers.media.ImageHelper.hasImageExtension(value.image)) {
    return t("Error.extension");
  }
  return null;
}

const dataUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** True when a web image's host lets the canvas, and so the token, use it. */
const allowed = new Map();
function loadable(src) {
  if (!allowed.has(src)) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = /^(https?:|data:)/i.test(src) ? src : foundry.utils.getRoute(src);
    allowed.set(src, image.decode().then(() => true, () => false));
  }
  return allowed.get(src);
}

/** Preview of one icon in one state: an image source, never pasted markup in the page. */
async function previewSrc(icon, config) {
  const plan = planIcon(icon, config, await defaultSvg(icon));
  if (plan.use === "generated") return dataUrl(plan.svg);
  if (plan.use === "image") return plan.src;
  if (plan.use === "adjusted") {
    try {
      return (await adjustImage(plan.src, plan.adjust)).toDataURL();
    } catch {
      return plan.src;
    }
  }
  return shippedPath(icon);
}

const turns = new WeakMap();
async function preview(row, f, config) {
  const turn = (turns.get(row) ?? 0) + 1;
  turns.set(row, turn);
  const type = config.types[f.kind];
  const image = type.source === "image" && type.image;
  const states = !WEAPON_KINDS.has(f.kind) ? [null] : image ? ["ready"] : ["ready", "armed"];
  const sources = await Promise.all(states.map((state) => previewSrc({ kind: f.kind, state }, config)));
  const blocked = image && !(await loadable(type.image));
  if (turns.get(row) !== turn) return;
  row.querySelector(`.${CSS}-set-preview`).replaceChildren(
    ...sources.map((src) => Object.assign(new Image(), { src, alt: "" })),
  );
  const error = iconError(f, type) ?? (blocked ? t("Error.blocked") : null);
  const line = row.querySelector(`.${CSS}-set-error`);
  line.textContent = error ?? "";
  line.hidden = !error;
}

/** Show the inputs each choice needs, grey out unused sliders and redraw the previews. */
export function refreshIcons(root, changed) {
  const rows = ICON_FIELDS.map((f) => [f, root.querySelector(`[data-row="${f.key}"]`)]).filter(([, row]) => row);
  if (!rows.length) return;
  const draft = { colors: {}, types: {}, adjust: {} };
  for (const [f, row] of rows) setIcon(draft, f, readIcon(row, f));
  const config = fullConfig(draft);

  const custom = hasCustomImage(config);
  for (const el of root.querySelectorAll(`[data-row="adjust"] input`)) el.disabled = !custom;
  root.querySelector(`[data-row="adjust"]`).classList.toggle("is-off", !custom);
  root.querySelector(`.${CSS}-set-help`).hidden = !KINDS.some((k) => config.types[k].source === "svg");

  for (const [f, row] of rows) {
    if (f.type !== "icon") continue;
    const { source } = config.types[f.kind];
    for (const el of row.querySelectorAll("[data-source]")) el.hidden = el.dataset.source !== source;
    // A change to one type leaves the others' pictures as they are; colors and sliders touch all.
    if (changed?.type === "icon" && changed.key !== f.key) continue;
    preview(row, f, config).catch((err) => console.warn("outrider-armed | preview failed", err));
  }
}

export function browseImage(root, kind) {
  const field = root.querySelector(`[name="types.${kind}.image"]`);
  const FilePicker = foundry.applications.apps.FilePicker.implementation;
  new FilePicker({
    type: "image",
    current: field.value,
    callback: (path) => {
      field.value = path;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    },
  }).render(true);
}
