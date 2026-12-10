// Placeholder icons: a colored disc with a black rim, transparent outside, and a simple glyph.
// Run from the repo root: node tools/gen-placeholder-icons.mjs
import fs from "node:fs";

const COLORS = { ready: "#d62828", armed: "#f2c200", natural: "#f77f00", item: "#ff6fb5", unarmed: "#2e9e44" };
const INK = "#111";
const line = (d, w = 44) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d) => `<path d="${d}" fill="${INK}"/>`;

const GLYPHS = {
  melee: line("M170 342 380 132") + line("M138 286 226 374", 36) + line("M130 382 170 342"),
  ranged: line("M160 110C350 130 400 300 400 350", 36) + line("M160 110 400 350", 16) + line("M120 392 340 172", 30) + shape("M370 140 355 225 285 155Z"),
  polearm: line("M130 390 340 160", 32) + shape("M340 100C420 130 430 230 380 290C390 210 350 180 300 170Z"),
  dual: line("M140 140 372 372") + line("M372 140 140 372") + line("M310 395 395 310", 30) + line("M117 310 202 395", 30),
  brawler: shape("M150 200h50v-45h55v45h12v-55h55v55h40a30 30 0 0 1 30 30v80l-60 80H200l-50-80Z"),
  natural: shape("M120 150h110l-55 230ZM282 150h110l-55 230Z"),
  unarmed: shape("M150 330 120 260 180 160 300 135 390 220 380 335 270 385Z"),
  item: shape("M215 110h82v30h-12v80l90 140a24 24 0 0 1-20 37H157a24 24 0 0 1-20-37l90-140v-80h-12Z"),
};
// A bar across the glyph marks a weapon that is not in hand, so color is not the only cue.
const BAR = line("M120 256H392", 22).replace(INK, "#fff");

const ICONS = [
  ...["melee", "ranged", "polearm", "dual", "brawler"].flatMap((k) => [
    [`${k}-ready`, COLORS.ready, GLYPHS[k]],
    [`${k}-armed`, COLORS.armed, GLYPHS[k] + BAR],
  ]),
  ["natural", COLORS.natural, GLYPHS.natural],
  ["unarmed", COLORS.unarmed, GLYPHS.unarmed],
  ["item", COLORS.item, GLYPHS.item],
];

fs.mkdirSync("icons", { recursive: true });
for (const [name, color, glyph] of ICONS) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 512 512"><circle cx="256" cy="256" r="236" fill="${color}" stroke="#000" stroke-width="36"/>${glyph}</svg>\n`;
  fs.writeFileSync(`icons/${name}.svg`, svg);
}
console.log(`${ICONS.length} icons`);
