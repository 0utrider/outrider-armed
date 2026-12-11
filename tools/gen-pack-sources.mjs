// Writes packs/_source: the tag effects (both systems) and the macros. Then run build-packs.mjs.
// Run from the repo root: node tools/gen-pack-sources.mjs
import fs from "node:fs";

const TAGS = [
  ["armedTagMartArt1", "armed-tag-martial-artist", "Martial Artist (tag)", "icons/svg/combat.svg", "Shows this creature as a brawler."],
  ["armedTagReady001", "armed-tag-always-ready", "Always Ready (tag)", "icons/svg/sword.svg", "Every weapon it carries counts as Readied."],
  ["armedTagHidden01", "armed-tag-hidden-weapon", "Hidden Weapon (tag)", "icons/svg/mystery-man.svg", "No weapon icon until it attacks."],
];
const macro = (call) => `const ids = ["outrider-armed", "outrider-armed-dev"];
const api = ids.map((id) => game.modules.get(id)).find((m) => m?.active && m.api)?.api;
await api?.${call}();`;

const write = (pack, name, doc) => {
  fs.mkdirSync(`packs/_source/${pack}`, { recursive: true });
  fs.writeFileSync(`packs/_source/${pack}/${name}.json`, `${JSON.stringify(doc, null, 2)}\n`);
};

for (const pack of ["outrider-armed-effects", "outrider-armed-effects-sf2e"]) {
  for (const [_id, slug, name, img, text] of TAGS) {
    write(pack, slug, {
      _id, name, type: "effect", img,
      system: { slug, description: { value: `<p>${text}</p>` }, tokenIcon: { show: false }, duration: { value: -1, unit: "unlimited" } },
    });
  }
}
write("outrider-armed-macros", "armed-auto", {
  _id: "armedMacroAuto01", name: "Armed: Auto (selected)", type: "script", img: "modules/outrider-armed/assets/header.webp",
  scope: "global", command: macro("auto"),
});
write("outrider-armed-macros", "armed-quick-select", {
  _id: "armedMacroQuick1", name: "Armed: Quick select", type: "script", img: "modules/outrider-armed/assets/quick-select.svg",
  scope: "global", command: macro("quickSelect"),
});
