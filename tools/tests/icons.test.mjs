import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cleanSvg, MAX_LENGTH } from "../../scripts/icons/svg.js";
import { COLORS, KINDS, colorOf, fullConfig, imageSlots, planIcon, recolor } from "../../scripts/icons/custom.js";

const icons = new URL("../../icons/", import.meta.url);
const art = (name) => fs.readFileSync(new URL(`${name}.svg`, icons), "utf8");

const ICONES =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"><path fill="currentColor" d="M3 3l18 18Z"/></svg>';
const STROKED =
  '<?xml version="1.0"?><svg viewBox="0 0 24 24"><title>x</title><g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></g></svg>';
const wrap = (inner, attrs = "") => `<svg viewBox="0 0 24 24"${attrs}>${inner}</svg>`;
const SHAPE = '<path d="M0 0h4"/>';

test("keeps an Icones paste", () => {
  const out = cleanSvg(ICONES);
  assert.equal(out.ok, true);
  assert.equal(out.viewBox, "0 0 24 24");
  assert.equal(out.body, '<path fill="currentColor" d="M3 3l18 18Z"/>');
  assert.equal(cleanSvg(STROKED).ok, true);
});

test("takes the view box from the size when there is none", () => {
  assert.equal(cleanSvg(`<svg width="16" height="16">${SHAPE}</svg>`).viewBox, "0 0 16 16");
});

test("ignores an outer size in other units when there is a view box", () => {
  assert.equal(cleanSvg(wrap(SHAPE, ' width="1em" height="1em"')).ok, true);
});

test("drops handlers, styles, links and ids", () => {
  const out = cleanSvg(wrap('<path onclick="x()" style="a:b" id="i" href="http://a" d="M0 0h4"/>', ' onload="x()"'));
  assert.equal(out.body, '<path d="M0 0h4"/>');
  assert.deepEqual(out.root, {});
});

test("refuses elements that run or load things", () => {
  for (const tag of ["script", "image", "use", "style", "foreignObject", "a", "animate", "mask", "iframe", "svg"]) {
    const out = cleanSvg(wrap(`${SHAPE}<${tag}></${tag}>`));
    assert.deepEqual([out.ok, out.error, out.detail], [false, "element", tag]);
  }
});

test("refuses values outside the allow list", () => {
  for (const bad of ['fill="url(http://a/x)"', 'fill="&#106;"', 'd="javascript:x"', 'transform="url(a)"']) {
    assert.equal(cleanSvg(wrap(`<path ${bad}/>`)).error, "value", bad);
  }
});

test("refuses broken or foreign markup", () => {
  const bad = [
    "", "hello", "<div></div>", wrap(""), "<svg viewBox='0 0 1 1'><path d='M0 0'/>", `${ICONES}<script>x</script>`,
    `${ICONES}${ICONES}`, wrap(`${SHAPE}<![CDATA[x]]>`), wrap(`<g>${SHAPE}`), wrap('<path d=M0 />'),
    wrap('<path d="M0"onload="x"/>'), `<!DOCTYPE svg [<!ENTITY a "b">]>${ICONES}`,
  ];
  for (const text of bad) assert.equal(cleanSvg(text).ok, false, text);
  assert.equal(cleanSvg(wrap(SHAPE.repeat(MAX_LENGTH / 4))).error, "tooLong");
});

test("every shipped disc matches a named color", () => {
  for (const file of fs.readdirSync(icons)) {
    if (file === "hud.svg") continue;
    const [kind, state] = file.replace(/(-sf2e)?\.svg$/, "").split("-");
    const slot = colorOf({ kind, state });
    assert.ok(art(file.replace(".svg", "")).includes(`fill="${COLORS[slot]}"`), file);
  }
});

test("fills in and limits a stored config", () => {
  const config = fullConfig({
    colors: { ready: "#0000FF", carried: "red" },
    types: { melee: { source: "nope" } },
    adjust: { ready: { hue: 999, brightness: "x" } },
  });
  assert.equal(config.colors.ready, "#0000ff");
  assert.equal(config.colors.carried, COLORS.carried);
  assert.equal(config.types.melee.source, "default");
  assert.deepEqual(Object.keys(config.types), KINDS);
  assert.deepEqual(config.adjust.ready, { tint: "#ffffff", hue: 180, brightness: 1 });
  assert.deepEqual(config.adjust.carried, { tint: "#ffffff", hue: 0, brightness: 1 });
});

test("uses the shipped file until something changes", () => {
  const icon = { kind: "melee", state: "ready" };
  assert.deepEqual(planIcon(icon, fullConfig(), art("melee-ready")), { use: "shipped" });

  const blue = planIcon(icon, fullConfig({ colors: { ready: "#0000ff" } }), art("melee-ready"));
  assert.equal(blue.use, "generated");
  assert.match(blue.name, /^melee-ready-[0-9a-f]{8}\.svg$/);
  assert.equal(blue.svg, recolor(art("melee-ready"), "#0000ff"));
  assert.ok(blue.svg.includes('fill="#0000ff"') && blue.svg.includes('fill="#111"'));
});

test("puts a custom glyph on the state disc in the chosen color", () => {
  const config = fullConfig({ types: { natural: { source: "svg", svg: STROKED, color: "#ffffff" } } });
  const out = planIcon({ kind: "natural", state: null }, config);
  assert.equal(out.use, "generated");
  assert.ok(out.svg.includes(`fill="${COLORS.natural}"`));
  assert.ok(out.svg.includes('fill="none" stroke="#ffffff"'));
  assert.ok(!out.svg.includes("currentColor"));
});

test("falls back to the shipped art when the paste or image is missing", () => {
  const icon = { kind: "item", state: null };
  for (const type of [{ source: "svg", svg: "<svg" }, { source: "image", image: " " }]) {
    assert.deepEqual(planIcon(icon, fullConfig({ types: { item: type } })), { use: "shipped" });
  }
});

test("uses one custom image for ready and carried, each with its own color's adjustments", () => {
  const types = { ranged: { source: "image", image: "worlds/w/gun.webp" } };
  const plain = fullConfig({ types, colors: { ready: "#0000ff" } });
  for (const state of ["ready", "armed"]) {
    assert.deepEqual(planIcon({ kind: "ranged", state }, plain), { use: "image", src: "worlds/w/gun.webp" });
  }
  const config = fullConfig({ types, adjust: { ready: { hue: 90 }, carried: { hue: -90 } } });
  const ready = planIcon({ kind: "ranged", state: "ready" }, config);
  const armed = planIcon({ kind: "ranged", state: "armed" }, config);
  assert.deepEqual([ready.use, ready.adjust.hue, armed.use, armed.adjust.hue], ["adjusted", 90, "adjusted", -90]);
  assert.match(ready.name, /^ranged-ready-[0-9a-f]{8}\.webp$/);
});

test("asks for image sliders only on the colors a custom image is shown in", () => {
  const slots = (types) => [...imageSlots(fullConfig({ types }))];
  assert.deepEqual(slots({}), []);
  assert.deepEqual(slots({ melee: { source: "image" } }), ["ready", "carried"]);
  assert.deepEqual(slots({ natural: { source: "image" }, item: { source: "image" } }), ["natural", "item"]);
});
