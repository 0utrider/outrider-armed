# Outrider's Armed & Dangerous

<div align="center">

[![Part of Outrider's Outpost](https://img.shields.io/badge/Part%20of-Outrider%27s%20Outpost-7000d6?style=for-the-badge)](https://0utrider.github.io/outpost/)
[![Available on Foundry Package Browser](https://img.shields.io/badge/Foundry-Package%20Page-7000d6?style=for-the-badge)](https://foundryvtt.com/packages/outrider-armed)

<img src="media/tokens.webp" alt="Tokens on a map with colored icons for readied, stowed and natural weapons and held items" width="720">

</div>

Token icons that show who has a weapon out, who is only carrying one, and who has claws or jaws. The module
reads each actor's equipment and attacks, and the icons change when a weapon is drawn, sheathed or dropped.

**Needs Foundry VTT v14**, with Pathfinder Second Edition or Starfinder Second Edition. On v13, stay on
[1.0.1](https://github.com/0utrider/outrider-armed/releases/tag/v1.0.1).

## Install

Paste this manifest URL into **Add-on Modules > Install Module**:

```
https://github.com/0utrider/outrider-armed/releases/latest/download/module.json
```

To change its settings, also install [Outrider's Outpost](https://github.com/0utrider/outpost). See [Settings](#settings).

## What the icons mean

| Color | State | Meaning |
|---|---|---|
| Red | Readied | A weapon in hand, ready to attack or defend |
| Yellow | Armed | Has a weapon, but sheathed, stowed or not in a usable grip |
| Orange | Natural | Jaws, claws, horns, a stinger or a ghostly touch |
| Pink | Held item | Something in hand that is not a weapon or shield |
| Green | Unarmed | No weapon and no natural attack |

The shape says what kind of weapon it is: melee, ranged, polearm or staff, or brawler. Two weapons of the same
kind show as crossed swords. A greatsword, polearm or staff held in one hand is Armed, and Readied in two.

## A clear board in combat

While exploring, the icons are on the tokens. In combat they move to the effects panel, and anyone can point at a
token to see its icons. The GM can choose where each state shows, separately for exploration and combat.

## Attacks give a weapon away

<p align="center"><img src="media/reveal.gif" alt="An orc with a sheathed axe attacks a shadow wolf, and its icon turns from yellow to red" width="554"></p>

When a creature attacks with a weapon that was sheathed, stowed or hidden, its icon turns red. Monks and other
unarmed fighters look unarmed until their first strike, then show the brawler icon.

## Quick select

<p align="center"><img src="media/quick-select.webp" alt="The quick select window open beside a token" width="520"></p>

A button on the token menu lets the GM set what a creature appears to hold, hide its weapons, or go back to
automatic. It explains why each icon is there, and works on several selected tokens at once.

There are macros for Quick select and Auto in **Outrider's Mods / Armed & Dangerous** in the Macros sidebar.
The **Armed & Dangerous - Effects** pack has tags to drag onto an actor: **Martial Artist** shows the brawler
icon, **Always Ready** counts every carried weapon as Readied, and **Hidden Weapon** shows no weapon until it attacks.

## Settings

The settings are in the panel of [Outrider's Outpost](https://github.com/0utrider/outpost), a free module with one
settings window for every Outrider module. Turn both on, then choose
**Configure Settings > Outrider's Armed & Dangerous > Open Settings Panel**.

Without Outpost the icons keep working with the settings the world has, but the settings cannot be changed. The GM
gets a reminder with the link when the world loads. A later update will require Outpost.

<p align="center"><img src="media/settings.webp" alt="The Outpost Panel at the Armed &amp; Dangerous Icons page, with the readied color changed to purple and a custom sword icon for melee weapons" width="640"></p>

- Each player can turn the icons off on their own screen.
- The GM can let players use Quick select on their own tokens.
- The GM can change the disc colors and replace the art of any icon with a pasted SVG or an image. An image from
  the web works only if its host lets other sites use it, and the panel says so when it does not.

## Credits

Icons from [game-icons.net](https://game-icons.net), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/),
by Lorc, Delapouite, John Redman and Skoll. Discs, colors and rims added. See [CREDITS.md](CREDITS.md).

## License

Code: GPL-3.0-or-later. Icons: see Credits.
