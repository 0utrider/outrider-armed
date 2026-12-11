/**
 * Compile packs/_source/<name>/*.json into the LevelDB packs Foundry loads (packs/<name>/).
 *
 * Usage: node tools/build-packs.mjs [--app <Foundry resources\app folder>] [--id <package id> --dest <folder>]
 *
 * --id and --dest build for another install (the dev build): the packs go under <folder>, and paths
 * into this module in the documents point at <package id>.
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
const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : null;
};
const appDir = arg("--app") ?? "G:\\fvtt\\Foundry Virtual Tabletop\\resources\\app";
const { ClassicLevel } = createRequire(path.join(appDir, "package.json"))("classic-level");

const COLLECTIONS = { Item: "items", Macro: "macros", Actor: "actors", JournalEntry: "journal", RollTable: "tables" };
const manifest = JSON.parse(fs.readFileSync(path.join(repo, "module.json"), "utf8"));

for (const pack of manifest.packs ?? []) {
  const collection = COLLECTIONS[pack.type];
  if (!collection) throw new Error(`${pack.name}: no collection known for type ${pack.type}`);
  const srcDir = path.join(repo, "packs", "_source", pack.name);
  const outDir = path.join(arg("--dest") ?? repo, pack.path);
  fs.mkdirSync(path.dirname(outDir), { recursive: true });
  const tmpDir = `${outDir}.building`;
  fs.rmSync(tmpDir, { recursive: true, force: true });

  const files = fs.existsSync(srcDir) ? fs.readdirSync(srcDir).filter((f) => f.endsWith(".json")).sort() : [];
  const db = new ClassicLevel(tmpDir, { keyEncoding: "utf8", valueEncoding: "utf8" });
  await db.open();
  const batch = db.batch();
  for (const file of files) {
    const doc = JSON.parse(fs.readFileSync(path.join(srcDir, file), "utf8"));
    if (!doc._id) throw new Error(`${pack.name}/${file}: no _id`);
    const text = JSON.stringify(doc);
    const id = arg("--id");
    batch.put(`!${collection}!${doc._id}`, id ? text.replaceAll(`modules/${manifest.id}/`, `modules/${id}/`) : text);
  }
  await batch.write();
  await db.compactRange("\x00", "\xff");
  await db.close();
  for (const junk of ["LOCK", "LOG", "LOG.old"]) fs.rmSync(path.join(tmpDir, junk), { force: true });

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.renameSync(tmpDir, outDir);
  console.log(`${pack.name}: ${files.length} document(s)`);
}
