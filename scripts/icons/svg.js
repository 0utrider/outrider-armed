/**
 * Turn pasted SVG text into a safe copy. Nothing from the input is passed through: it is parsed and
 * written out again from an allow list. Pure, no DOM.
 */
export const MAX_LENGTH = 30000;

const SHAPES = ["path", "circle", "ellipse", "rect", "line", "polyline", "polygon"];
const ELEMENTS = new Set(["svg", "g", ...SHAPES]);
/** Carry nothing visible, so they are dropped with their contents. */
const SKIPPED = new Set(["title", "desc", "metadata"]);

const NUMBERS = /^[\d\s.,+\-eE%]*$/;
const PAINT = /^(none|currentColor|#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|rgba?\([\d\s.,%/]+\))$/;
const WORD = /^[a-z-]{1,20}$/;

const ATTRIBUTES = {
  viewBox: NUMBERS,
  d: /^[MmZzLlHhVvCcSsQqTtAaEe\d\s.,+\-]*$/,
  points: NUMBERS,
  cx: NUMBERS, cy: NUMBERS, r: NUMBERS, rx: NUMBERS, ry: NUMBERS,
  x: NUMBERS, y: NUMBERS, x1: NUMBERS, y1: NUMBERS, x2: NUMBERS, y2: NUMBERS,
  width: NUMBERS, height: NUMBERS,
  transform: /^((matrix|translate|scale|rotate|skewX|skewY)\([\d\s.,+\-eE]*\)[\s,]*)*$/,
  fill: PAINT, stroke: PAINT,
  "fill-rule": WORD, "clip-rule": WORD, "stroke-linecap": WORD, "stroke-linejoin": WORD,
  "stroke-width": NUMBERS, "stroke-miterlimit": NUMBERS, "stroke-dasharray": NUMBERS, "stroke-dashoffset": NUMBERS,
  opacity: NUMBERS, "fill-opacity": NUMBERS, "stroke-opacity": NUMBERS,
};

const TOKEN =
  /\s*<(\/?)([A-Za-z][\w:-]*)((?:\s+[^\s"'<>/=]+\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*(\/?)>/y;
const ATTRIBUTE = /([^\s"'<>/=]+)\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')/g;

const fail = (error, detail) => ({ ok: false, error, ...(detail ? { detail } : {}) });

/**
 * @param {string} input  Text as pasted, e.g. from the "SVG" copy button on Icones.
 * @returns {{ok: true, viewBox: string, root: Object, body: string}|{ok: false, error: string, detail?: string}}
 *   `root` holds the paint attributes of the outer svg tag, `body` is the inner markup.
 *   Errors: "empty", "tooLong", "notSvg", "element" (detail: tag name), "value" (detail: attribute).
 */
export function cleanSvg(input) {
  let text = String(input ?? "").trim();
  if (!text) return fail("empty");
  if (text.length > MAX_LENGTH) return fail("tooLong");
  text = text.replace(/<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*>/gi, "").trim();

  const stack = [];
  const out = [];
  let root = null;
  let viewBox = null;
  let skipping = 0;
  let shapes = 0;
  TOKEN.lastIndex = 0;

  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) {
      // Text is only allowed inside the skipped elements.
      const next = text.indexOf("<", at);
      if (skipping && next > at) {
        TOKEN.lastIndex = next;
        continue;
      }
      return fail("notSvg");
    }
    const [, closing, name, rawAttributes, selfClosing] = match;

    if (closing) {
      if (stack.pop() !== name) return fail("notSvg");
      if (SKIPPED.has(name)) skipping--;
      else if (!skipping && name !== "svg") out.push(`</${name}>`);
      if (!stack.length && TOKEN.lastIndex < text.length) return fail("notSvg");
      continue;
    }
    if (!stack.length && (name !== "svg" || root)) return fail("notSvg");
    if (SKIPPED.has(name) || skipping) {
      if (!selfClosing) {
        stack.push(name);
        if (SKIPPED.has(name)) skipping++;
      }
      continue;
    }
    if (!ELEMENTS.has(name) || (name === "svg" && root)) return fail("element", name);

    const attributes = {};
    for (const [, key, double, single] of rawAttributes.matchAll(ATTRIBUTE)) {
      // Anything not listed (ids, classes, styles, handlers, links) is left behind.
      if (!Object.hasOwn(ATTRIBUTES, key)) continue;
      const value = (double ?? single).trim();
      if (!ATTRIBUTES[key].test(value)) {
        // The outer size is thrown away, and is often "1em": only the view box matters.
        if (name === "svg" && (key === "width" || key === "height")) continue;
        return fail("value", key);
      }
      attributes[key] = value;
    }

    if (name === "svg") {
      const { viewBox: box, width, height, x, y, ...paint } = attributes;
      viewBox = box ?? (parseFloat(width) && parseFloat(height) ? `0 0 ${parseFloat(width)} ${parseFloat(height)}` : null);
      root = paint;
    } else {
      if (SHAPES.includes(name)) shapes++;
      out.push(`<${name}${serialize(attributes)}${selfClosing ? "/" : ""}>`);
    }
    if (!selfClosing) stack.push(name);
  }

  if (!root || stack.length || !shapes) return fail("notSvg");
  if (!viewBox || viewBox.split(/[\s,]+/).length !== 4) return fail("value", "viewBox");
  return { ok: true, viewBox, root, body: out.join("") };
}

/** Values have passed the allow list, so none can hold a quote or a bracket. */
export const serialize = (attributes) =>
  Object.entries(attributes)
    .map(([key, value]) => ` ${key}="${value}"`)
    .join("");
