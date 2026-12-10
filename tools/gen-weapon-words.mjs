/**
 * Build scripts/detection/weapon-words.js: the words that mark an NPC attack name as a
 * manufactured weapon, taken from the base weapon names in the systems' equipment packs.
 *
 * Usage: node tools/gen-weapon-words.mjs --systems <Data/systems folder> [--app <folder with classic-level>]
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const systemsDir = arg("--systems");
if (!systemsDir) throw new Error("--systems <Data/systems folder> is required");
const appDir = arg("--app", "G:\\fvtt\\Foundry Virtual Tabletop\\resources\\app");
const { ClassicLevel } = createRequire(path.join(appDir, "package.json"))("classic-level");

/** Words in weapon names that also name body parts, energy or generic qualities: never weapon evidence on their own. */
const SKIP = new Set(`staff shield claw claws horn jaws fist tail wing fang fangs talon spike spiked boss gauntlet whip
chain bomb tiger rock stone shard throwing light heavy great greater lesser major minor moderate true hand sword
tentacle thorn shock beam spit acid mouth needle lash jet mote ball bolt orb water crash storm fire flame wind sting
scourge snap screech ribbon muzzle solar aurora area pad lance psychic sonic projected phasic crystal ancient seeker
illusory false phantom eye spinning wave ray blast spark force lightning pulse ultrasonic contract binding lion dragon
bone edge sharp fetch elite tactical commercial advanced cold tree sap pen`.split(/\s+/));

/** Generic weapon words that base names don't cover. */
const EXTRA = `sword blade weapon polearm staff shield gauntlet whip knife dagger axe club mace spear bow crossbow hammer
javelin sling flail pick lance pike scythe sickle trident rapier scimitar glaive halberd baton cane stiletto dart shuriken
bayonet maul morningstar cutlass sabre saber katana kukri machete harpoon bolas grenade firearm musket blunderbuss
arquebus bomb minigun dogslicer horsechopper greataxe greatsword longsword shortsword longbow shortbow athame chisel scissors`.split(/\s+/);

const words = new Set(EXTRA);
for (const system of ["pf2e", "sf2e"]) {
  const manifest = JSON.parse(fs.readFileSync(path.join(systemsDir, system, "system.json"), "utf8"));
  const pack = manifest.packs.find((p) => p.type === "Item" && /^equipment(-srd)?$/.test(p.name));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "armed-eq-"));
  const dir = path.join(systemsDir, system, pack.path);
  for (const f of fs.readdirSync(dir)) if (f !== "LOCK") fs.copyFileSync(path.join(dir, f), path.join(tmp, f));
  const db = new ClassicLevel(tmp, { valueEncoding: "json" });
  for await (const [key, item] of db.iterator()) {
    if (!key.startsWith("!items!") || item.type !== "weapon" || item.system?.category === "unarmed") continue;
    const base = item.system?.baseItem ?? item.system?.slug ?? item.name;
    // Only the noun at the end: "black-claw-spear" gives "spear", not "black" or "claw".
    const noun = String(base).toLowerCase().split(/[^a-z]+/).filter(Boolean).at(-1);
    if (noun?.length > 2) words.add(noun);
  }
  await db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
for (const w of SKIP) if (!EXTRA.includes(w)) words.delete(w);
words.delete("staff");
words.delete("shield");
words.delete("gauntlet");
words.add("staff");
words.add("gauntlet");

const sorted = [...words].sort();
const lines = [];
for (let i = 0; i < sorted.length; i += 10) lines.push("  " + sorted.slice(i, i + 10).map((w) => JSON.stringify(w)).join(", ") + ",");
const out = path.join(repo, "scripts", "detection", "weapon-words.js");
fs.writeFileSync(
  out,
  `// Built by tools/gen-weapon-words.mjs from the PF2e and SF2e equipment packs. Do not edit by hand.\n` +
    `/** Words that mark an attack name as a manufactured weapon. */\nexport const WEAPON_WORDS = [\n${lines.join("\n")}\n];\n`,
);
console.log(`${out}: ${sorted.length} words`);
