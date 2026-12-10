import { DATA_ID, PACKAGE_ID, prodActive } from "./constants.js";
import { registerSettings } from "./settings.js";
import { adapterFor } from "./detection/index.js";
import { registerSync, resetToAuto } from "./display/sync.js";
import { onHover, patchToken } from "./display/token.js";
import { addHudButton, openQuickSelect } from "./ui/quick-select.js";
import { packsNeedPlacement, supported, syncModulePacks } from "./lib/outrider-mods.js";

Hooks.once("init", () => {
  if (prodActive()) return;
  registerSettings();
});

Hooks.once("setup", () => {
  if (prodActive() || !adapterFor(game.system.id)) return;
  patchToken();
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
  if (adapterFor(game.system.id)) {
    game.modules.get(PACKAGE_ID).api = { auto: resetToAuto, quickSelect: openQuickSelect };
    Hooks.on("renderTokenHUD", addHudButton);
    Hooks.on("hoverToken", onHover);
    registerSync();
  }
  console.log(`${PACKAGE_ID} | ready`);
});
