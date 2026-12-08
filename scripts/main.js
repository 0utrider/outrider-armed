import { DATA_ID, PACKAGE_ID, prodActive } from "./constants.js";
import { registerSettings } from "./settings.js";

Hooks.once("init", () => {
  if (prodActive()) return;
  registerSettings();
});

Hooks.once("ready", () => {
  if (prodActive()) {
    ui.notifications.error(
      `${PACKAGE_ID} is not loaded because ${DATA_ID} is active in this world. Disable one of them.`,
      { permanent: true },
    );
    return;
  }
  console.log(`${PACKAGE_ID} | ready`);
});
