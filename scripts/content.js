/**
 * World content: the module's compendiums sit in the shared "Outrider's Mods" folder, and its macros
 * are also copied into world macros in its own subfolder there (scripts/lib/outrider-mods.js, the same file in every
 * Outrider module). Only the active GM syncs, once per module version, and again whenever a pack or
 * macro is found out of place.
 */
import { DATA_ID, MACRO_FOLDER, PACKAGE_ID } from "./constants.js";
import { macrosNeedSync, packsNeedPlacement, supported, syncModuleMacros, syncModulePacks } from "./lib/outrider-mods.js";

/** The scopes a synced macro's source id can sit under: a prod install and a dev install. */
const SCOPES = [DATA_ID, `${DATA_ID}-dev`];

/**
 * The helper marks a synced macro with `flags[<installed id>].syncedFrom` and finds it again by that
 * alone, so a world that moves between the dev and prod builds would get a second set. Every synced
 * macro carries its source id under both. Read raw and written with update(): getFlag and setFlag
 * refuse the scope of a module that is not active.
 */
async function alignFlags() {
  for (const macro of game.macros) {
    const source = SCOPES.map((scope) => macro.flags?.[scope]?.syncedFrom).find(Boolean);
    if (!source) continue;
    const update = {};
    for (const scope of SCOPES) {
      if (macro.flags?.[scope]?.syncedFrom !== source) update[`flags.${scope}.syncedFrom`] = source;
    }
    if (Object.keys(update).length) await macro.update(update);
  }
}

export async function syncWorldContent() {
  if (!supported() || !game.user.isActiveGM) return;
  try {
    await alignFlags(); // before the helper looks for the macros it made
    const version = game.modules.get(PACKAGE_ID).version;
    const updated = game.settings.get(DATA_ID, "syncedVersion") !== version;
    if (!updated && !packsNeedPlacement(PACKAGE_ID) && !macrosNeedSync(PACKAGE_ID, { folder: MACRO_FOLDER })) return;
    await syncModulePacks(PACKAGE_ID, { folderNames: [] });
    await syncModuleMacros(PACKAGE_ID, { folder: MACRO_FOLDER });
    await alignFlags();
    await game.settings.set(DATA_ID, "syncedVersion", version);
  } catch (err) {
    console.error(`${PACKAGE_ID} | world content sync failed`, err);
  }
}
