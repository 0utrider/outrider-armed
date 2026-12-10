/**
 * Items in hand that are neither weapons nor shields (torch, wand, scroll, potion): the pink "item"
 * icon. A pure function over an actor's source data, PF2e and SF2e.
 */
const HELD_TYPES = new Set(["ammo", "backpack", "book", "consumable", "equipment", "treasure"]);

export function heldItems(actor) {
  return (actor?.items ?? []).filter(
    (i) =>
      HELD_TYPES.has(i.type) &&
      i.system?.equipped?.carryType === "held" &&
      (i.system.equipped.handsHeld ?? 0) > 0,
  );
}
