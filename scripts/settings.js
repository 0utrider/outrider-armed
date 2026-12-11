import { DATA_ID, I18N_ROOT, PACKAGE_ID } from "./constants.js";
import { DEFAULT_MATRIX } from "./display/compose.js";
import { scheduleAll } from "./display/sync.js";
import { redrawTokens } from "./display/token.js";
import { SettingsWindow } from "./ui/settings-window.js";

const L = (key) => `${I18N_ROOT}.Settings.${key}`;

/** Settings, keyed by name. None is listed by Foundry itself: the settings window shows them all. */
const SETTINGS = {
  countFists: { scope: "world", type: Boolean, default: false, onChange: () => scheduleAll() },
  hideConcealable: { scope: "world", type: Boolean, default: false, onChange: () => scheduleAll() },
  playerOverride: { scope: "world", type: Boolean, default: false },
  hoverIcons: { scope: "world", type: Boolean, default: true, onChange: () => redrawTokens() },
  showIcons: { scope: "client", type: Boolean, default: true, onChange: () => redrawTokens() },
  // Module version whose packs and macros were last placed in the world.
  syncedVersion: { scope: "world", type: String, default: "" },
  icons: { scope: "world", type: Object, default: {}, onChange: () => { redrawTokens(); scheduleAll(); } },
  display: { scope: "world", type: Object, default: DEFAULT_MATRIX, onChange: () => scheduleAll() },
};

export function registerSettings() {
  for (const [key, data] of Object.entries(SETTINGS)) game.settings.register(DATA_ID, key, { ...data, config: false });
  // The menu goes under the installed id, so Foundry lists it under the module's name in a dev build too.
  game.settings.registerMenu(PACKAGE_ID, "settings", {
    name: L("Menu.Name"),
    label: L("Menu.Label"),
    hint: L("Menu.Hint"),
    icon: "fa-solid fa-shield-halved",
    type: SettingsWindow,
    restricted: false,
  });
}

export const getSetting = (key) => game.settings.get(DATA_ID, key);
