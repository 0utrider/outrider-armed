/**
 * Cut trimmed test fixtures from the systems' own compendium packs.
 *
 * Usage: node tools/tests/extract-fixtures.mjs --systems <Data/systems folder> [--app <folder with classic-level>]
 *
 * Reads each pack named in FIXTURES below from a temporary copy (never the live pack, which may be
 * locked), keeps only the fields detection reads, and writes tools/tests/fixtures/<system>.json.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const systemsDir = arg("--systems");
if (!systemsDir) throw new Error("--systems <Data/systems folder> is required");
const appDir = arg("--app", "G:\\fvtt\\Foundry Virtual Tabletop\\resources\\app");
const { ClassicLevel } = createRequire(path.join(appDir, "package.json"))("classic-level");

/** system -> pack id -> actor names to keep. */
const FIXTURES = {
  pf2e: {
    iconics: ["Seelah (Level 1)", "Amiri (Level 1)", "Ezren (Level 1)", "Sajan (Level 1)", "Valeros (Level 1)", "Kyra (Level 1)"],
    "pathfinder-monster-core": ["Wolf", "Goblin Warrior", "Werewolf", "Skeleton Guard", "Ghost Commoner", "Will-o'-Wisp", "Living Landslide", "Frost Giant", "Horned Dragon (Young)"],
    "pathfinder-npc-core": ["Guard", "Commoner", "Martial Student", "Mixed Martial Artist"],
    hazards: ["Scythe Blades"],
    vehicles: ["Cart"],
  },
  sf2e: {
    iconics: ["Navasi (Level 1)", "Zemir (Level 1)"],
    "alien-core-bestiary": ["Robotic Advanced War Machine", "Akashic Dragon (Young, Spellcaster)", "Hellknight Signifer"],
  },
};

const KEEP_ITEM_TYPES = new Set(["weapon", "melee", "shield", "effect", "feat", "action", "ancestry", "equipment"]);

const trimItem = (item) => {
  const s = item.system ?? {};
  const strikes = (s.rules ?? []).filter((r) => r.key === "Strike");
  const isAttack = ["weapon", "melee", "shield"].includes(item.type);
  if (!isAttack && !strikes.length && item.type !== "effect") return null;
  const out = { _id: item._id, name: item.name, type: item.type, system: { slug: s.slug ?? null, traits: { value: s.traits?.value ?? [] } } };
  if (item.type === "weapon") {
    Object.assign(out.system, { baseItem: s.baseItem ?? null, category: s.category, group: s.group, range: s.range ?? null, usage: s.usage, equipped: { carryType: s.equipped?.carryType, handsHeld: s.equipped?.handsHeld ?? 0 } });
  }
  if (item.type === "melee") out.system.range = s.range ?? null;
  if (strikes.length) out.system.rules = strikes.map((r) => ({ key: r.key, slug: r.slug, label: r.label, category: r.category, range: r.range, ...(r.predicate?.length ? { predicate: r.predicate } : {}) }));
  const linked = item.flags?.pf2e?.linkedWeapon;
  if (linked) out.flags = { pf2e: { linkedWeapon: linked } };
  return out;
};

const readPack = async (dir) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "armed-pack-"));
  for (const f of fs.readdirSync(dir)) if (f !== "LOCK") fs.copyFileSync(path.join(dir, f), path.join(tmp, f));
  const db = new ClassicLevel(tmp, { valueEncoding: "json" });
  const actors = new Map();
  const items = [];
  for await (const [key, value] of db.iterator()) {
    if (key.startsWith("!actors!")) actors.set(value._id, value);
    else if (key.startsWith("!actors.items!")) items.push([key.split("!")[2].split(".")[0], value]);
  }
  await db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const [actorId, item] of items) {
    const actor = actors.get(actorId);
    if (actor) (actor._items ??= []).push(item);
  }
  return [...actors.values()];
};

for (const [system, packs] of Object.entries(FIXTURES)) {
  const manifest = JSON.parse(fs.readFileSync(path.join(systemsDir, system, "system.json"), "utf8"));
  const result = { system, version: manifest.version, actors: [] };
  for (const [packId, names] of Object.entries(packs)) {
    const pack = manifest.packs.find((p) => p.name === packId);
    if (!pack) throw new Error(`${system}: no pack ${packId}`);
    const actors = await readPack(path.join(systemsDir, system, pack.path));
    for (const name of names) {
      const actor = actors.find((a) => a.name === name);
      if (!actor) {
        console.warn(`${system}/${packId}: no actor named ${name}`);
        continue;
      }
      result.actors.push({
        pack: packId,
        name: actor.name,
        type: actor.type,
        system: { traits: { value: actor.system?.traits?.value ?? [] } },
        items: (actor._items ?? []).filter((i) => KEEP_ITEM_TYPES.has(i.type)).map(trimItem).filter(Boolean),
      });
    }
  }
  const out = path.join(here, "fixtures", `${system}.json`);
  fs.writeFileSync(out, JSON.stringify(result, null, 1) + "\n");
  console.log(`${out}: ${result.actors.length} actors (${system} ${result.version})`);
}
