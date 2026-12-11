/**
 * The GM's icon choices and what each icon file should be made from. Pure, no Foundry globals: the
 * caller reads default art, uploads generated files and loads images.
 */
import { cleanSvg, serialize } from "./svg.js";

/** Disc colors of the shipped art, by what they mean. */
export const COLORS = {
  ready: "#d62828",
  carried: "#f2c200",
  natural: "#f77f00",
  unarmed: "#2e9e44",
  item: "#ff6fb5",
};
export const GLYPH_COLOR = "#111111";

export const KINDS = ["melee", "ranged", "polearm", "dual", "brawler", "natural", "unarmed", "item"];
export const SOURCES = ["default", "svg", "image"];

export const NO_ADJUST = { tint: "#ffffff", hue: 0, brightness: 1 };

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value, fallback) => (HEX.test(value ?? "") ? value.toLowerCase() : fallback);
const within = (value, min, max, fallback) => {
  const number = Number(value ?? fallback);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

/** A stored setting with anything missing or unknown filled from the defaults. */
export function fullConfig(stored) {
  const colors = {};
  for (const [name, color] of Object.entries(COLORS)) colors[name] = hex(stored?.colors?.[name], color);
  const types = {};
  for (const kind of KINDS) {
    const type = stored?.types?.[kind] ?? {};
    types[kind] = {
      source: SOURCES.includes(type.source) ? type.source : "default",
      svg: typeof type.svg === "string" ? type.svg : "",
      color: hex(type.color, GLYPH_COLOR),
      image: typeof type.image === "string" ? type.image.trim() : "",
    };
  }
  const adjust = {};
  for (const name of Object.keys(COLORS)) {
    const own = stored?.adjust?.[name];
    adjust[name] = {
      tint: hex(own?.tint, NO_ADJUST.tint),
      hue: within(own?.hue, -180, 180, NO_ADJUST.hue),
      brightness: within(own?.brightness, 0, 2, NO_ADJUST.brightness),
    };
  }
  return { colors, types, adjust };
}

const WEAPON_KINDS = new Set(["melee", "ranged", "polearm", "dual", "brawler"]);

/** The states an icon type can be in: weapons are readied or carried, the rest have none. */
export const statesOf = (kind) => (WEAPON_KINDS.has(kind) ? ["ready", "armed"] : [null]);

/** The colors that custom images are shown as, so each can have its own image sliders. */
export const imageSlots = (config) =>
  new Set(
    KINDS.filter((kind) => config.types[kind].source === "image").flatMap((kind) =>
      statesOf(kind).map((state) => colorOf({ kind, state })),
    ),
  );

export const isAdjusted = ({ tint, hue, brightness }) =>
  tint !== NO_ADJUST.tint || hue !== NO_ADJUST.hue || brightness !== NO_ADJUST.brightness;

/** Which disc color an icon takes. */
export const colorOf = ({ kind, state }) => (state === "ready" ? "ready" : state === "armed" ? "carried" : kind);

const DISC = /(<circle\b[^>]*?\bfill=")#[0-9a-fA-F]+(")/;

/** Shipped art with another disc color. */
export const recolor = (svg, color) => svg.replace(DISC, `$1${color}$2`);

/** A cleaned glyph in one color on our disc, laid out like the shipped art. */
export function badge(clean, disc, glyph) {
  const paint = (value) => (value === "none" ? value : glyph);
  const root = { ...clean.root, fill: paint(clean.root.fill) };
  if (root.stroke) root.stroke = paint(root.stroke);
  const body = clean.body.replace(/ (fill|stroke)="([^"]*)"/g, (_, key, value) => ` ${key}="${paint(value)}"`);
  // Centre the glyph's view box on the disc at the size of the shipped art, 66% of the canvas.
  const [x, y, width, height] = clean.viewBox.split(/[\s,]+/).map(Number);
  const scale = 338 / (Math.max(width, height) || 1);
  const place = `translate(256 256) scale(${+scale.toFixed(4)}) translate(${-(x + width / 2)} ${-(y + height / 2)})`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512">` +
    `<circle cx="256" cy="256" r="236" fill="${disc}" stroke="#000" stroke-width="36"/>` +
    `<g transform="${place}"><g${serialize(root)}>${body}</g></g></svg>`
  );
}

/** Short hash for file names, so a changed icon is never served from cache. */
export function hashOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * What one icon is made from.
 *
 * @param {{kind: string, state: ?string}} icon
 * @param {object} config  From fullConfig().
 * @param {string} [defaultSvg]  Text of the shipped file, needed to recolor it.
 * @returns {{use: "shipped"}  The module's own file.
 *   |{use: "generated", name: string, svg: string}  Upload `svg` as `name` and point the effect at it.
 *   |{use: "image", src: string}  Point the effect at the GM's image.
 *   |{use: "adjusted", src: string, adjust: object, name: string}}  Draw `src` with the sliders and
 *   upload the result as `name`.
 */
export function planIcon(icon, config, defaultSvg) {
  const type = config.types[icon.kind];
  const key = icon.state ? `${icon.kind}-${icon.state}` : icon.kind;

  const slot = colorOf(icon);
  // One image serves every state; each state's color has its own sliders to tell them apart.
  if (type.source === "image" && type.image) {
    const adjust = config.adjust[slot];
    if (!isAdjusted(adjust)) return { use: "image", src: type.image };
    const name = `${key}-${hashOf(JSON.stringify([type.image, adjust]))}.webp`;
    return { use: "adjusted", src: type.image, adjust, name };
  }

  const disc = config.colors[slot];
  let svg = null;
  if (type.source === "svg") {
    const clean = cleanSvg(type.svg);
    if (clean.ok) svg = badge(clean, disc, type.color);
  }
  if (!svg) {
    if (disc === COLORS[slot] || !defaultSvg) return { use: "shipped" };
    svg = recolor(defaultSvg, disc);
  }
  return { use: "generated", name: `${key}-${hashOf(svg)}.svg`, svg };
}
