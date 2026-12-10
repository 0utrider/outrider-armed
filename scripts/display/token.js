/**
 * Token drawing for the icon effects: no dark square behind them, no floating text when they come
 * and go, and the per-client "show icons" switch.
 */
import { DATA_ID, I18N_ROOT, PACKAGE_ID } from "../constants.js";

const ours = (src) => String(src).includes(`modules/${PACKAGE_ID}/icons/`);

/** On removal the system passes only the name, so match that as well as the flag. */
const isIconEffect = (item) =>
  !!item?.flags?.[DATA_ID]?.icon || Object.values(game.i18n.translations[I18N_ROOT]?.Effect ?? {}).includes(item?.name);

export function patchToken() {
  const proto = CONFIG.Token.objectClass.prototype;
  const { _drawEffect, _refreshEffects, showFloatyText } = proto;

  proto._drawEffect = async function (src, tint) {
    const mine = ours(src);
    if (mine && !game.settings.get(DATA_ID, "showIcons")) return;
    const icon = await _drawEffect.call(this, src, tint);
    if (icon && mine) icon.omArmed = true;
    return icon;
  };

  // Foundry draws a square behind every effect icon. Redraw it without ours, which are round.
  proto._refreshEffects = function (...args) {
    _refreshEffects.apply(this, args);
    const bg = this.effects?.bg;
    if (!bg || !this.effects.children.some((c) => c.omArmed)) return;
    const s = canvas.dimensions.uiScale;
    bg.clear().beginFill(0x000000, 0.4).lineStyle(s, 0x000000);
    for (const e of this.effects.children) {
      if (e === bg || e === this.effects.overlay || e.omArmed) continue;
      bg.drawRoundedRect(e.x + s, e.y + s, e.width - 2 * s, e.height - 2 * s, 2 * s);
    }
  };

  if (showFloatyText) {
    proto.showFloatyText = function (change, ...rest) {
      const item = change?.create ?? change?.delete ?? change?.update;
      if (isIconEffect(item)) return;
      return showFloatyText.call(this, change, ...rest);
    };
  }
}

export function redrawTokens() {
  for (const token of canvas.tokens?.placeables ?? []) token.renderFlags.set({ redrawEffects: true });
}
