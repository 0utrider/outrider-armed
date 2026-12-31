/**
 * Which file each icon effect points at. Shipped art and the GM's own images are used where they are;
 * recolored art, pasted glyphs and adjusted images are made once and uploaded to the world's folder,
 * so every client sees the same files.
 */
import { DATA_ID, PACKAGE_ID } from "../constants.js";
import { fullConfig, planIcon } from "../icons/custom.js";
import { iconKey } from "./compose.js";

/** Icons with their own SF2e art. */
const SF2E_ART = new Set(["melee-ready", "ranged-ready", "ranged-armed"]);
/** Longest side of an adjusted image. Token icons are small. */
const SIZE = 256;

export const iconConfig = () => fullConfig(game.settings.get(DATA_ID, "icons"));

export const shippedPath = (icon) => {
  const key = iconKey(icon);
  const suffix = game.system.id === "sf2e" && SF2E_ART.has(key) ? "-sf2e" : "";
  return `modules/${PACKAGE_ID}/icons/${key}${suffix}.svg`;
};

/** Filed under the prod id: a dev build and prod share the setting, so they share the files too. */
const folder = () => `worlds/${game.world.id}/${DATA_ID}-icons`;

/** True for any image this module may have put on a token. An image that is set but not in use is not ours. */
export function isOurIcon(src) {
  const path = String(src);
  if (path.includes(`modules/${PACKAGE_ID}/icons/`) || path.includes(`/${DATA_ID}-icons/`)) return true;
  return Object.values(iconConfig().types).some((type) => type.source === "image" && type.image === path);
}

const shippedText = new Map();
export async function defaultSvg(icon) {
  const path = shippedPath(icon);
  if (!shippedText.has(path)) {
    const response = await fetch(foundry.utils.getRoute(path));
    shippedText.set(path, response.ok ? await response.text() : "");
  }
  return shippedText.get(path);
}

/** Draw an image with the GM's sliders: hue and brightness, then a multiply tint. */
export async function adjustImage(src, { tint, hue, brightness }) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = /^(https?:|data:)/i.test(src) ? src : foundry.utils.getRoute(src);
  await image.decode();
  const scale = SIZE / Math.max(image.naturalWidth || SIZE, image.naturalHeight || SIZE);
  const width = Math.max(1, Math.round((image.naturalWidth || SIZE) * scale));
  const height = Math.max(1, Math.round((image.naturalHeight || SIZE) * scale));
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  context.filter = `hue-rotate(${hue}deg) brightness(${brightness})`;
  context.drawImage(image, 0, 0, width, height);
  context.filter = "none";
  context.globalCompositeOperation = "multiply";
  context.fillStyle = tint;
  context.fillRect(0, 0, width, height);
  // Multiply paints the clear parts too: cut back to the image's own outline.
  context.globalCompositeOperation = "destination-in";
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

let listing = null;
/** Names already in the folder, making it first if need be. */
function existing() {
  listing ??= (async () => {
    const FilePicker = foundry.applications.apps.FilePicker.implementation;
    try {
      const { files } = await FilePicker.browse("data", folder());
      return new Set(files.map((f) => decodeURIComponent(f.split("/").pop())));
    } catch {
      await FilePicker.createDirectory("data", folder());
      return new Set();
    }
  })();
  listing.catch(() => (listing = null));
  return listing;
}

const uploads = new Map();
/** Upload once, however many actors ask at the same time. */
function upload(name, blob) {
  if (!uploads.has(name)) {
    const work = (async () => {
      const names = await existing();
      if (!names.has(name)) {
        const FilePicker = foundry.applications.apps.FilePicker.implementation;
        const file = new File([await blob()], name, { type: name.endsWith(".svg") ? "image/svg+xml" : "image/webp" });
        const result = await FilePicker.upload("data", folder(), file, {}, { notify: false });
        if (!result?.path) throw new Error(`upload of ${name} was refused`);
        names.add(name);
      }
      return `${folder()}/${name}`;
    })();
    uploads.set(name, work);
    work.catch(() => uploads.delete(name));
  }
  return uploads.get(name);
}

/**
 * The path an icon's effect should use. Only the GM calls this with `write`; other clients are given
 * the path the file has or will have. Falls back to the nearest unchanged art if making it fails.
 */
export async function iconSrc(icon, { write = game.user.isGM } = {}) {
  const config = iconConfig();
  const plan = planIcon(icon, config, await defaultSvg(icon));
  if (plan.use === "shipped") return shippedPath(icon);
  if (plan.use === "image") return plan.src;
  if (!write) return `${folder()}/${plan.name}`;
  try {
    return await upload(plan.name, async () => {
      if (plan.use === "generated") return new Blob([plan.svg]);
      const canvas = await adjustImage(plan.src, plan.adjust);
      return new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/webp", 0.95),
      );
    });
  } catch (err) {
    console.warn(`${PACKAGE_ID} | could not make ${plan.name}`, err);
    return plan.use === "adjusted" ? plan.src : shippedPath(icon);
  }
}
