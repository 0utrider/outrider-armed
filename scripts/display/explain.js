/**
 * The "why" lines of the quick-select popup: what each icon came from. A pure function returning
 * language keys and their values.
 */
import { heldItems } from "../detection/held.js";

export function explain(data, detection, { readiness, revealed = [], overrides = {} } = {}) {
  const lines = [];
  const items = data.items ?? [];
  for (const source of detection.sources) {
    if (source.from === "weapon") {
      const equipped = items.find((i) => i.type === "weapon" && i.name === source.name)?.system?.equipped;
      const carry = equipped?.carryType;
      if (carry === "held") lines.push({ key: "Held", data: { name: source.name, hands: equipped.handsHeld ?? 0 } });
      else lines.push({ key: carry === "stowed" ? "Stowed" : "Worn", data: { name: source.name } });
    } else if (source.from === "hazard") {
      lines.push({ key: "Hazard", data: { name: source.name } });
    } else {
      const natural = source.class === "natural" || source.class === "touch";
      const weapon = ["weapon", "tech", "improvised"].includes(source.class);
      lines.push({ key: natural ? "NaturalAttack" : weapon ? "WeaponAttack" : "NoIcon", data: { name: source.name } });
    }
  }
  for (const item of heldItems(data)) lines.push({ key: "Item", data: { name: item.name } });
  for (const item of items) {
    if (item.type === "effect" && item.system?.slug?.startsWith("armed-tag-")) {
      lines.push({ key: "Tag", data: { name: item.name } });
    }
  }
  if (readiness === "hidden") lines.push({ key: "Hidden", data: {} });
  if (Object.values(overrides).some((v) => v && v !== "auto")) lines.push({ key: "Set", data: {} });
  if (revealed.length) lines.push({ key: "Revealed", data: {} });
  return lines;
}
