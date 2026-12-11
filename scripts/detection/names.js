/**
 * Classify an attack by its name. Used for NPC and hazard attacks that the system data doesn't
 * settle (no linked weapon item, no weapon item of the same name). No Foundry globals.
 *
 * Word lists come from the bestiary analysis in the workspace (BESTIARY-ANALYSIS.md).
 */
import { WEAPON_WORDS } from "./weapon-words.js";

const words = (text) => text.trim().split(/\s+/);
const matcher = (list) => new RegExp(`\\b(${list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`);

/** Spectral or illusory attacks: the creature itself is the threat. Natural. */
const TOUCH = matcher(words(`ghostly spectral phantom shadow spirit ethereal touch wraith soul`));
const ILLUSORY_WEAPON = /\b(false|illusory|phantom|projected|spectral|ghostly) (weapon|dagger|blade|sword|cutlass|crossbow)\b/;

/** A plain fist and other humanoid unarmed strikes. */
const BASIC = matcher(words(`fist fists punch kick knee elbow headbutt shoulder unarmed grapple shove`));

/** Body parts, plant parts and things a creature produces. Natural. */
const NATURAL = matcher(
  words(`tail tails claw claws jaw jaws fang fangs wing wings hoof hooves bite mandible mandibles stinger stingers sting
  tongue tongues horn horns tendril tendrils leg legs antler antlers pincer pincers tentacle tentacles body beak proboscis
  trunk pseudopod pseudopods talon talons spine spines quill quills limb limbs snout slam mouth maw foot feet tusk tusks
  sucker pinion pinions nails hair braid beard coil coils gore teeth tooth barb barbs stomp trample crush constrict ram
  paw paws flipper fin shell carapace feeler feelers arm arms web spinneret venom spit spittle vomit branch branches vine
  vines root roots thorn thorns thorny leaf leaves petal petals spore spores sap frond fronds ooze slime lash needle
  needles spike spikes bone skull head jet pod fruit seed stalk cilia hand hands finger fingers palm splinter`),
);

/** Blades that are body parts ("chin blade", "bladed limb"): natural even though "blade" is a weapon word. */
const BODY_BLADE = /\b(chin|leg|arm|tail|head|wing|claw|limb|body|back)\s+blades?\b|\bbladed\s+(limb|arm|leg|tail)\b/;

/** Innate magic. No icon (owner, 2026-12-07). */
const INNATE = matcher(
  words(`blast ray beam bolt spark sparks mote orb ball wave gust shock shriek flame flames fire lightning thunderbolt
  electrical pulse mental force void solar cosmic light burst breath psychic frost ice icicle storm wind water acid
  radiance glare gaze scream song sound sonic telekinetic bile blood smoke mist ember embers heat cold star moon sun
  plasma rune glyph curse hex doom fate dream nightmare sigil energy magic eldritch arcane divine holy unholy vitality`),
);

/** Guns are guns on any creature, not only on machines. */
const GUN = matcher(words(`pistol rifle gun carbine shotgun`));

/** Weapons built into machines: can't be put away, so always Readied. */
const TECH = matcher(
  words(`laser cannon gun guns artillery turret rifle pistol blaster launcher thrower drill saw syringe pliers injector
  hammerfist servo drone missile rocket emitter projector taser stunner welder cutter`),
);

/** Thrown and improvised objects. Armed, not Readied: a commoner with a rock is not a red threat. */
const IMPROVISED = matcher(
  words(`rock rocks boulder stone debris hurled thrown toss object door mug bottle hunk meat chair stool plank brick
  furniture pot pan ladle tankard log rubble sack bucket chain chains net rope torch candle lantern card cards`),
);

const WEAPON = matcher(WEAPON_WORDS);

/** A shield used to hit: nothing shows until it does. */
const SHIELD_ATTACK = /^shield$|\bshield (boss|bash|spikes?)\b/;

/** Strip parentheticals, rune prefixes and case: "+1 Striking Longsword (Agile)" -> "longsword". */
export function normalizeName(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/^\+\d\s+/, "")
    .replace(/\b(greater |major |true )?striking\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** SF2e prefixes the grade to a weapon item's name; the NPC attack that uses it usually doesn't. */
const GRADE = /^(commercial|tactical|advanced|superior|elite|ultimate|paragon) /;

/** The name an NPC attack and its weapon item share: "Advanced Laser Pistol" -> "laser pistol". */
export function matchName(name) {
  return normalizeName(name).replace(GRADE, "");
}

/**
 * Classify an attack name.
 * @param {string} name
 * @returns {"touch"|"shield"|"basic"|"natural"|"weapon"|"tech"|"improvised"|"innate"|null} null when nothing matches.
 */
export function classifyName(name) {
  const n = normalizeName(name);
  if (!n) return null;
  if (ILLUSORY_WEAPON.test(n) || TOUCH.test(n)) return "touch";
  if (SHIELD_ATTACK.test(n)) return "shield";
  if (BASIC.test(n)) return "basic";
  if (BODY_BLADE.test(n)) return "natural";
  const weapon = WEAPON.test(n);
  if (NATURAL.test(n) && !weapon) return "natural";
  if (INNATE.test(n) && !weapon) return "innate";
  if (GUN.test(n)) return "weapon";
  if (TECH.test(n)) return "tech";
  if (weapon) return "weapon";
  if (IMPROVISED.test(n)) return "improvised";
  return null;
}
