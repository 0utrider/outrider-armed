/**
 * Per-system detection adapters. Each takes an actor's source data and returns
 * { icons: { kind, state }[], sources: object[] }. No Foundry globals.
 */
import * as pf2e from "./pf2e.js";

/** System id -> adapter. SF2e uses the PF2e data model. */
export const ADAPTERS = { pf2e, sf2e: pf2e };

/** The adapter for a system id, or null when the system isn't supported. */
export const adapterFor = (systemId) => ADAPTERS[systemId] ?? null;
