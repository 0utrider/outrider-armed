/**
 * Compile packs/_source/<name>/*.json into the LevelDB packs Foundry loads (packs/<name>/).
 *
 * Usage: node tools/build-packs.mjs [--app <Foundry resources\app folder>]
 *
 * Uses the classic-level copy that ships with Foundry, so nothing needs installing. Each pack is
 * built in a temp folder and then swapped in, so a failed build leaves the old pack alone. A source
 * folder with no JSON gives an empty pack. Every document needs an _id; embedded documents are not
 * handled (effect items and macros have none).
 *
 * Stop Foundry first if it has these packs open (the dev install is a copy, so this repo is safe).
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argApp = process.argv.indexOf("--app");
const appDir = argApp > 0 ? process.argv[argApp + 1] : "G:\\fvtt\\Foundry Virtual Tabletop\\resources\\app";
const { ClassicLevel } = createRequire(path.join(appDir, "package.json"))("classic-level");

const COLLECTIONS = { Item: "items", Macro: "macros", Actor: "actors", JournalEntry: "journal", RollTable: "tables" };
const manifest = JSON.parse(fs.readFileSync(path.join(repo, "module.json"), "utf8"));

for (const pack of manifest.packs ?? []) {
  const collection = COLLECTIONS[pack.type];
  if (!collection) throw new Error(`${pack.name}: no collection known for type ${pack.type}`);
  const srcDir = path.join(repo, "packs", "_source", pack.name);
  const outDir = path.join(repo, pack.path);
  const tmpDir = `${outDir}.building`;
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const files = fs.existsSync(srcDir) ? fs.readdirSync(srcDir).filter((f) => f.endsWith(".json")).sort() : [];
  const db = new ClassicLevel(tmpDir, { keyEncoding: "utf8", valueEncoding: "utf8" });
  await db.open();
  const batch = db.batch();
  for (const file of files) {
    const doc = JSON.parse(fs.readFileSync(path.join(srcDir, file), "utf8"));
    if (!doc._id) throw new Error(`${pack.name}/${file}: no _id`);
    batch.put(`!${collection}!${doc._id}`, JSON.stringify(doc));
  }
  await batch.write();
  await db.compactRange("\x00", "\xff");
  await db.close();
  for (const junk of ["LOCK", "LOG", "LOG.old"]) fs.rmSync(path.join(tmpDir, junk), { force: true });

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.renameSync(tmpDir, outDir);
  console.log(`${pack.name}: ${files.length} document(s)`);
}
