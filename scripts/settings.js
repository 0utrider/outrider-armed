import { DATA_ID, I18N_ROOT } from "./constants.js";

const L = (key) => `${I18N_ROOT}.Settings.${key}`;

/**
 * Settings, keyed by name. Shown in Foundry's own list for now; they move to a declaration window
 * (the shared Outrider panel schema) once there is more than a handful.
 */
const SETTINGS = {
  playerOverride: { scope: "world", type: Boolean, default: false },
  showIcons: { scope: "client", type: Boolean, default: true },
};

export function registerSettings() {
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
