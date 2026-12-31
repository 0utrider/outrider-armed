/**
 * The controls this module draws itself in the Outpost Panel: disc colors, image sliders, the art of
 * each icon type with its previews, and the display choices of each state.
 */
import { CSS, I18N_ROOT } from "../constants.js";
import { adjustImage, defaultSvg, shippedPath } from "../display/art.js";
import { COLUMNS, MODES } from "../display/compose.js";
import { SOURCES, planIcon, statesOf } from "../icons/custom.js";
import { cleanSvg } from "../icons/svg.js";
import { draftConfig } from "../settings-parts.js";

const ICONES_URL = "https://icones.js.org/";
const S = `${I18N_ROOT}.Settings`;
const t = (key, data) => (data ? game.i18n.format(`${S}.${key}`, data) : game.i18n.localize(`${S}.${key}`));

/** An element with properties, and text or other elements inside. */
function el(tag, { className, ...props } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  if (className) node.className = className.split(" ").map((c) => `${CSS}-set-${c}`).join(" ");
  node.append(...children);
  return node;
}
const labelled = (label, control) => el("label", { className: "column" }, el("span", {}, label), control);
const choice = (options, value) => el("select", {}, ...options.map(([v, label]) => el("option", { value: v, selected: v === value }, label)));

/** Put the controls in the panel's row, and hand over the value on every change. */
function mount(element, { set, disabled }, read, ...children) {
  const root = el("div", { className: "control" }, ...children);
  root.addEventListener("input", () => set(read()));
  if (disabled) for (const input of root.querySelectorAll("input, select, textarea, button")) input.disabled = true;
  element.replaceChildren(root);
}

// --- previews -------------------------------------------------------------------------------------------

/** Icon rows on screen: element -> function that draws its previews again. */
const shown = new Map();
const waiting = new Set();
let timer = null;

/** Draw the previews of one row again, or of all when a color or slider changed. */
function redraw(element) {
  for (const row of element ? [element] : shown.keys()) waiting.add(row);
  timer ??= setTimeout(() => {
    timer = null;
    for (const row of shown.keys()) if (!row.isConnected) shown.delete(row);
    for (const row of waiting) shown.get(row)?.().catch((err) => console.warn("outrider-armed | preview failed", err));
    waiting.clear();
  }, 30);
}

const dataUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Whether an image's host lets the canvas, and so the token, use it. */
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

/** Why an icon type can't be saved as it is, or null. */
export function iconError(value) {
  if (value.source === "svg" && value.svg.trim()) {
    const clean = cleanSvg(value.svg);
    if (!clean.ok) return t(`Icons.Error.${clean.error}`, { detail: clean.detail ?? "" });
  }
  // Foundry refuses an effect image whose path has no image extension.
  if (value.source === "image" && value.image && !foundry.helpers.media.ImageHelper.hasImageExtension(value.image)) {
    return t("Icons.Error.extension");
  }
  return null;
}

// --- the controls ---------------------------------------------------------------------------------------

export function drawColor(element, field, label) {
  const input = el("input", { type: "color", value: field.value, ariaLabel: label });
  const set = (value) => {
    field.set(value);
    redraw();
  };
  mount(element, { ...field, set }, () => input.value, input);
  redraw(); // also drawn again after a reset
}

export function drawAdjust(element, field) {
  const { tint, hue, brightness } = field.value;
  const inputs = {
    tint: el("input", { type: "color", value: tint }),
    // min, max and step before value, or the browser rounds it to its own steps
    hue: el("input", { type: "range", min: -180, max: 180, step: 5, value: hue }),
    brightness: el("input", { type: "range", min: 0, max: 2, step: 0.05, value: brightness }),
  };
  const read = () => ({ tint: inputs.tint.value, hue: Number(inputs.hue.value), brightness: Number(inputs.brightness.value) });
  const set = (value) => {
    field.set(value);
    redraw();
  };
  mount(element, { ...field, set }, read, ...Object.entries(inputs).map(([name, input]) => labelled(t(`Icons.Adjust.${name}`), input)));
  redraw();
}

export function drawType(element, field, kind, label) {
  const { value, form } = field;
  const source = choice(SOURCES.map((s) => [s, t(`Icons.Source.${s}`)]), value.source);
  source.ariaLabel = label;
  const svg = el("textarea", { rows: 3, spellcheck: false, placeholder: t("Icons.Paste"), value: value.svg });
  const color = el("input", { type: "color", value: value.color });
  const image = el("input", { type: "text", spellcheck: false, placeholder: t("Icons.Url"), value: value.image });
  const browse = el("button", { type: "button", className: "browse", ariaLabel: t("Icons.Browse") }, el("i"));
  browse.firstChild.className = "fa-solid fa-file-image";
  browse.dataset.tooltip = t("Icons.Browse");
  browse.addEventListener("click", () => browseImage(image));

  const previews = el("span", { className: "preview" });
  const line = el("p", { className: "error", hidden: true });
  const link = el("a", { href: ICONES_URL, target: "_blank", rel: "noopener noreferrer" }, "icones.js.org");
  const art = {
    svg: [el("p", { className: "help" }, t("Icons.Help"), " ", link), el("div", { className: "art" }, svg, labelled(t("Icons.Glyph"), color))],
    image: [el("div", { className: "art" }, image, browse)],
  };
  const showArt = () => {
    for (const [name, parts] of Object.entries(art)) for (const part of parts) part.hidden = name !== source.value;
  };

  const read = () => ({ source: source.value, svg: svg.value, color: color.value, image: image.value.trim() });
  const set = (next) => {
    field.set(next);
    showArt();
    redraw(element);
  };
  mount(element, { ...field, set }, read, el("div", { className: "art" }, source, previews), ...art.svg, ...art.image, line);
  element.firstChild.classList.add(`${CSS}-set-type`);
  showArt();

  let turn = 0;
  shown.set(element, async () => {
    const mine = ++turn;
    const config = draftConfig(form.value);
    const type = config.types[kind];
    const sources = await Promise.all(statesOf(kind).map((state) => previewSrc({ kind, state }, config)));
    const blocked = type.source === "image" && type.image && !(await loadable(type.image));
    if (mine !== turn) return; // a newer change is being drawn
    previews.replaceChildren(...sources.map((src) => el("img", { src, alt: "" })));
    const error = iconError(type) ?? (blocked ? t("Icons.Error.blocked") : null);
    line.textContent = error ?? "";
    line.hidden = !error;
  });
  redraw(element);
}

function browseImage(input) {
  const FilePicker = foundry.applications.apps.FilePicker.implementation;
  new FilePicker({
    type: "image",
    current: input.value,
    callback: (path) => {
      input.value = path;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    },
  }).render(true);
}

/** Where a state's icon shows: one choice for exploration and one for combat. `color` is its disc's. */
export function drawDisplay(element, field, color) {
  const selects = Object.fromEntries(COLUMNS.map((c) => [c, choice(MODES.map((m) => [m, t(`Mode.${m}`)]), field.value[c])]));
  const dot = el("span", { className: "dot" });
  dot.style.background = color;
  mount(
    element, field,
    () => Object.fromEntries(COLUMNS.map((c) => [c, selects[c].value])),
    dot, ...COLUMNS.map((c) => labelled(t(`Column.${c}`), selects[c])),
  );
}
