import { DATA_ID, PACKAGE_ID, prodActive } from "./constants.js";
import { registerSettings } from "./settings.js";
import { packsNeedPlacement, supported, syncModulePacks } from "./lib/outrider-mods.js";

Hooks.once("init", () => {
  if (prodActive()) return;
  registerSettings();
});

Hooks.once("ready", async () => {
  if (prodActive()) {
    ui.notifications.error(
      `${PACKAGE_ID} is not loaded because ${DATA_ID} is active in this world. Disable one of them.`,
      { permanent: true },
    );
    return;
  }
  if (game.user.isActiveGM && supported() && packsNeedPlacement(PACKAGE_ID)) {
    try {
      await syncModulePacks(PACKAGE_ID, { folderNames: [] });
    } catch (err) {
      console.error(`${PACKAGE_ID} | pack placement failed`, err);
    }
  }
  console.log(`${PACKAGE_ID} | ready`);
});
