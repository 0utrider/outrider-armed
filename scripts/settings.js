import { DATA_ID, I18N_ROOT } from "./constants.js";
import { DEFAULT_MATRIX } from "./display/compose.js";
import { scheduleAll } from "./display/sync.js";
import { redrawTokens } from "./display/token.js";
import { DefaultsWindow } from "./ui/defaults-window.js";

const L = (key) => `${I18N_ROOT}.Settings.${key}`;

/**
 * Settings, keyed by name. Shown in Foundry's own list for now; they move to a declaration window
 * (the shared Outrider panel schema) once there is more than a handful.
 */
const SETTINGS = {
  playerOverride: { scope: "world", type: Boolean, default: false },
  showIcons: { scope: "client", type: Boolean, default: true, onChange: () => redrawTokens() },
  display: { scope: "world", type: Object, default: DEFAULT_MATRIX, config: false, onChange: () => scheduleAll() },
};

export function registerSettings() {
  game.settings.registerMenu(DATA_ID, "defaults", {
    name: L("defaults.Name"),
    label: L("defaults.Label"),
    hint: L("defaults.Hint"),
    icon: "fa-solid fa-shield-halved",
    type: DefaultsWindow,
    restricted: true,
  });
  for (const [key, data] of Object.entries(SETTINGS)) {
    game.settings.register(DATA_ID, key, {
      name: L(`${key}.Name`),
      hint: L(`${key}.Hint`),
      config: true,
      restricted: data.scope === "world",
      ...data,
    });
  }
}

export const getSetting = (key) => game.settings.get(DATA_ID, key);
