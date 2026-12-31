/** The prod package id. Use it for settings and flags, so a dev build works on the world's real data. */
export const DATA_ID = "outrider-armed";

/**
 * The id this copy is installed under, read from the module's own folder: "outrider-armed" for
 * prod, "outrider-armed-dev" for a dev build. Use it for file paths, the socket channel and log
 * prefixes.
 */
export const PACKAGE_ID = new URL(import.meta.url).pathname.match(/\/modules\/([^/]+)\//)?.[1] ?? DATA_ID;

/** True when this is a dev build and the prod module is also active in the world; the dev build then stays idle. */
export const prodActive = () => PACKAGE_ID !== DATA_ID && !!game.modules.get(DATA_ID)?.active;

/** The module's subfolder of "Outrider's Mods" in the Macros sidebar. A fixed 16-character id. */
export const MACRO_FOLDER = { id: "oadModsMacroFldr", name: "Armed & Dangerous" };

/** Name of the tag an unarmed strike adds. */
export const AUTO_TAG_NAME = "Martial Artist (tag)";

export const I18N_ROOT = "ARMED";

/** CSS class prefix. A literal, never built from the id: the dev build rewrites ids in scripts, not styles. */
export const CSS = "om-armed";
