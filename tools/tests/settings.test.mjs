import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DEFAULT_MATRIX, fullMatrix } from "../../scripts/display/compose.js";
import { COLORS, fullConfig } from "../../scripts/icons/custom.js";
import { defaultPart, draftConfig, partOf, readPart, writePart } from "../../scripts/settings-parts.js";

test("only known rows are parts of a setting", () => {
  assert.equal(partOf("showIcons"), null);
  assert.equal(partOf("colors.nope"), null);
  assert.equal(partOf("colors.ready.more"), null);
  assert.deepEqual(partOf("types.melee"), { setting: "icons", group: "types", name: "melee" });
  assert.deepEqual(partOf("display.armed"), { setting: "display", group: "display", name: "armed" });
});

test("a row reads its default from an empty setting", () => {
  assert.equal(readPart(partOf("colors.ready"), {}), COLORS.ready);
  assert.deepEqual(readPart(partOf("display.unarmed"), {}), DEFAULT_MATRIX.unarmed);
  for (const key of ["colors.item", "types.dual", "adjust.carried", "display.ready"]) {
    assert.deepEqual(readPart(partOf(key), {}), defaultPart(partOf(key)));
  }
});

test("saving one row keeps the others as 1.0.1 stored them", () => {
  const icons = { colors: { natural: "#00ff00" }, types: { melee: { source: "image", image: "a.webp" } }, adjust: { ready: { hue: 40 } } };
  const next = writePart(partOf("colors.ready"), icons, "#123456");
  assert.deepEqual(next, { ...fullConfig(icons), colors: { ...fullConfig(icons).colors, ready: "#123456" } });
  const display = { ready: { exploration: "none", combat: "token" } };
  const matrix = writePart(partOf("display.item"), display, { exploration: "panel", combat: "none" });
  assert.deepEqual(matrix, { ...fullMatrix(display), item: { exploration: "panel", combat: "none" } });
  assert.deepEqual(DEFAULT_MATRIX.item, { exploration: "token", combat: "panel" });
});

test("changing a default does not change the module's own", () => {
  defaultPart(partOf("display.ready")).combat = "none";
  assert.equal(DEFAULT_MATRIX.ready.combat, "panel");
});

test("the form's rows make one icon config", () => {
  const icons = { colors: { item: "#abcdef" }, types: { item: { source: "image", image: "b.png" } } };
  assert.deepEqual(draftConfig((key) => readPart(partOf(key), icons)), fullConfig(icons));
});

test("every text the settings use exists", () => {
  const lang = JSON.parse(fs.readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8")).ARMED.Settings;
  const has = (path) => typeof path.split(".").reduce((o, k) => o?.[k], lang) === "string";
  const source = ["settings-declaration.js", "ui/settings-controls.js"].map((f) => fs.readFileSync(new URL(`../../scripts/${f}`, import.meta.url), "utf8")).join("\n");
  const keys = [...source.matchAll(/(?:\bt\("|\$\{S\}\.)([\w.]+)["`]/g)].map((m) => m[1]);
  assert.ok(keys.length > 10);
  for (const key of keys) assert.ok(has(key), key);
});
