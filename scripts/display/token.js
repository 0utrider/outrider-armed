/**
 * Token drawing for the icon effects: no dark square behind them, no floating text when they come
 * and go, and the per-client "show icons" switch.
 */
import { AUTO_TAG_NAME, DATA_ID, I18N_ROOT, PACKAGE_ID } from "../constants.js";

const ours = (src) => String(src).includes(`modules/${PACKAGE_ID}/icons/`);

/** On removal the system passes only the name, so match that as well as the flag. */
const isIconEffect = (item) =>
  !!item?.flags?.[DATA_ID]?.icon ||
  !!item?.flags?.[DATA_ID]?.revealedTag ||
  item?.name === AUTO_TAG_NAME || Object.values(game.i18n.translations[I18N_ROOT]?.Effect ?? {}).includes(item?.name);

export function patchToken() {
  const proto = CONFIG.Token.objectClass.prototype;
  const { _drawEffect, _drawEffects, _refreshEffects, showFloatyText } = proto;

  proto._drawEffect = async function (src, tint) {
    const mine = ours(src);
    if (mine && !game.settings.get(DATA_ID, "showIcons")) return;
    const icon = await _drawEffect.call(this, src, tint);
    if (icon && mine) icon.omArmed = true;
    return icon;
  };

  // Panel-only icons (every state, in combat) show on a token while the pointer is over it. This is
  // how a player checks a creature they can't select.
  proto._drawEffects = async function (...args) {
    const draw = (this.omDraw = (this.omDraw ?? 0) + 1);
    await _drawEffects.apply(this, args);
    if (draw !== this.omDraw || !this.hover || !game.settings.get(DATA_ID, "hoverIcons")) return;
    const hidden = (this.actor?.itemTypes.effect ?? []).filter(
      (e) => e.flags[DATA_ID]?.icon && !e.system.tokenIcon?.show,
    );
    for (const [i, effect] of hidden.entries()) {
      const icon = await this._drawEffect(effect.img, null);
      // The pointer may have left while the image loaded, and the token been drawn again.
      if (draw !== this.omDraw) return icon?.destroy();
      if (icon) icon.zIndex = 100 + i;
    }
    if (!hidden.length) return;
    this.effects.sortChildren();
    this.renderFlags.set({ refreshEffects: true });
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

export function onHover(token) {
  const hasHidden = token.actor?.itemTypes.effect.some((e) => e.flags[DATA_ID]?.icon && !e.system.tokenIcon?.show);
  if (hasHidden) token.renderFlags.set({ redrawEffects: true });
}

export function redrawTokens() {
  for (const token of canvas.tokens?.placeables ?? []) token.renderFlags.set({ redrawEffects: true });
}
