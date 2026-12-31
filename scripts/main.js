import { CSS, DATA_ID, PACKAGE_ID, prodActive } from "./constants.js";
import { registerSettings } from "./settings.js";
import { declaration } from "./settings-declaration.js";
import { connectOutpost } from "./lib/outpost-bridge.js";
import { adapterFor } from "./detection/index.js";
import { registerSync, resetToAuto } from "./display/sync.js";
import { onHover, patchToken } from "./display/token.js";
import { addHudButton, openQuickSelect } from "./ui/quick-select.js";
import { syncWorldContent } from "./content.js";

// At the top level: it adds its own `init` listener. "settings" is the key of the settings window this module had before.
const openSettings = connectOutpost({
  declaration,
  packageId: PACKAGE_ID,
  name: "Armed & Dangerous",
  icon: `${CSS}-menu-icon`, // the module icon, drawn by styles/main.css
  menuKey: "settings",
});

Hooks.once("init", () => {
  if (prodActive()) return;
  game.modules.get(PACKAGE_ID).api = { openSettings };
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
  await syncWorldContent();
  if (adapterFor(game.system.id)) {
    Object.assign(game.modules.get(PACKAGE_ID).api, { auto: resetToAuto, quickSelect: openQuickSelect });
    Hooks.on("renderTokenHUD", addHudButton);
    Hooks.on("hoverToken", onHover);
    registerSync();
  }
  console.log(`${PACKAGE_ID} | ready`);
});
