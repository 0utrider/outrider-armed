# Outrider's Armed & Dangerous

<div align="center">

[![Part of Outrider's Outpost](https://img.shields.io/badge/Part%20of-Outrider%27s%20Outpost-7000d6?style=for-the-badge)](https://0utrider.github.io/outpost/)

</div>

Token icons that show at a glance whether a creature is armed, what is in its hands, and whether it
has natural attacks.

Foundry VTT v13 or later (verified on v14). Pathfinder Second Edition and Starfinder Second Edition.

<p align="center"><img src="docs/screenshots/tokens.webp" alt="Tokens on a map with colored icons for readied, stowed and natural weapons and held items" width="720"></p>

## Install

Paste this manifest URL into **Add-on Modules > Install Module**:

```
https://github.com/0utrider/outrider-armed/releases/latest/download/module.json
```

## What the icons mean

| Color | State | Meaning |
|---|---|---|
| Red | Readied | A weapon in hand, ready to attack or defend |
| Yellow | Armed | Has a weapon, but sheathed, stowed or not in a usable grip |
| Orange | Natural | Jaws, claws, horns, a stinger or a ghostly touch |
| Pink | Held item | Something in hand that is not a weapon or shield |
| Green | Unarmed | No weapon and no natural attack |

Each shape says what kind of weapon it is: melee, ranged, polearm or staff, or brawler. Starfinder
uses a combat knife and a rifle for melee and ranged.

- **Two hands.** A second weapon of the same kind shows as crossed swords. A different kind shows its
  own icon.
- **Grip.** Polearms, staves and two-handed melee weapons are Armed in one hand and Readied in two.
  Ranged weapons are Readied while held.
- **Natural attacks** have their own icon and show beside any weapons.
- **Shields** show nothing until a shield boss, bash or spikes are used to attack.

Icons are worked out from the actor's equipment and attacks, and follow changes as they happen. They
are effects on the actor, so they also appear in the effects panel.

## On the board

Out of combat, icons show on tokens. Green Unarmed icons do not. In combat the icons leave the tokens
to keep the board clear: they stay in the effects panel, and show on a token while the pointer is over
it, for players too.

Each state can be set to **Token**, **Panel** or **None**, separately for exploration and combat.

## Reveal on attack

An attack with a weapon that was sheathed, stowed or hidden turns its icon red. An unarmed strike by
a humanoid adds the Martial Artist tag and shows the brawler icon. Monks and other unarmed fighters
look unarmed until then. A revealed weapon stays Readied until the GM sets the actor back to Auto.

## Quick select

The GM has a button on the token menu that sets the primary hand, offhand and natural weapons, hides
weapons, or returns to Auto. It shows why each icon is there, and works on several selected tokens at
once.

<p align="center"><img src="docs/screenshots/quick-select.webp" alt="The quick select window open beside a token" width="520"></p>

Macros for Quick select and Auto are added to the **Outrider's Mods** folder in the Macros tab, and are
also in the **Armed & Dangerous - Macros** pack.

## Tags

Drag these from the Effects pack onto an actor:

- **Martial Artist:** shows the brawler icon.
- **Always Ready:** every weapon it carries counts as Readied.
- **Hidden Weapon:** no weapon icon until it attacks.

## Settings

<p align="center"><img src="docs/screenshots/settings.webp" alt="The Armed &amp; Dangerous settings window" width="640"></p>

| Setting | Default |
|---|---|
| Show icons (each player's own screen) | On |
| Fists count as natural weapons | Off |
| Hide concealable weapons | Off |
| Show hidden icons on hover | On |
| Players can override (their own tokens) | Off |

### Icons

The GM's **Icons** tab changes how the icons look for everyone in the world:

- **Colors** for the five discs.
- **Art** for each type: the default, a pasted SVG on the colored disc (for example from
  [Icones](https://icones.js.org/); check the license of the set you use), or your own image, shown
  without a disc. An image serves Readied and Armed alike.
- **Tint, hue and brightness** for custom images, set separately for each color. The sliders appear
  under a color once a custom image is shown in it.

A web image only works if its host allows other sites to use it; the window warns you when it does
not. Recolored and adjusted icons are saved in the world's `outrider-armed-icons` folder.

## Credits

Icons from [game-icons.net](https://game-icons.net), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/),
by Lorc, Delapouite, John Redman and Skoll. Discs, colors and rims added. See [CREDITS.md](CREDITS.md).

## License

Code: GPL-3.0-or-later. Icons: see Credits.
