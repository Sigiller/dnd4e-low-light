# D&D 4e Low-Light Vision

Foundry VTT **14** module for **dnd4e**: 4e low-light vision, correct automatic concealment in poor light, light levels that follow the scene darkness, creatures that are known but unseen shown as dark smoke you can target, and sneaking with Stealth checked against each enemy's passive Perception. No system files are changed.

Repository: https://github.com/Sigiller/dnd4e-low-light

## Install

Manifest URL (always use **latest** for updates):

```
https://github.com/Sigiller/dnd4e-low-light/releases/latest/download/module.json
```

Requires the **dnd4e** system 0.9.3 or later. All features are world settings and can be turned off one by one.

## Features

### Concealment for low-light vision and darkvision

With the system's automation on (`dynamicAutomation`), dnd4e gives −2 against targets in dim light and −5 against targets in darkness. It is meant to excuse attackers with low-light vision or darkvision, but it reads those senses from `senses.special`, where the data migration no longer keeps them, so nobody is excused. The module corrects the attack bonuses through the `dnd4e.evaluateCommonAttackBonuses` hook:

| Attacker | Target in dim light | Target in darkness |
| --- | --- | --- |
| Normal vision | −2 | −5 |
| Low-light vision | — | −5 |
| Darkvision | — | — |

Only flags that differ from the system's own result are changed, so statuses (Concealed, Totally Concealed), item macros and close or area attacks keep working as before, and the penalty is never counted twice.

### Low-light vision mode

Tokens of creatures with low-light vision get the **Low-Light Vision (4e)** vision mode instead of the system's darkvision mode: dim light is shown as bright, in full colour (the system's mode greys out the canvas), and darkness stays dark. It is wired through the system's senses sync setting (`senseVisionSync`).

### Light level from scene darkness

The system treats global light as bright light everywhere. With this setting, global light gives a light level that follows the scene darkness at the target, so a night scene can keep global light on to show the map while combat still counts darkness:

| Darkness at the target | Light level |
| --- | --- |
| up to 0.45 | bright |
| above 0.45, below 0.8 | dim |
| 0.8 and above | darkness |

The thresholds are settings. Darkness-level regions are taken into account, global light outside its own darkness range or inside a darkness source does not count, light sources still raise the level, and switched-off light sources are ignored.

### Sensing unseen creatures

A creature knows where other creatures are even when it cannot see them (darkness, blindness, invisibility). Such tokens are shown to it as animated dark smoke: the token art, name, bars, effects and floating status or damage text are hidden, but the token can be hovered and targeted. Attacks against it still take total concealment (−5), also when it stands in bright light behind a wall that blocks sight but not sound.

A creature is not sensed when it is hidden by the GM, has the **Hidden** status (Stealth), is dead or is a hazard. A **deafened** creature senses nothing. Walls that block sound block the sense; it works on the viewer's own level, with a range setting in squares (0 = unlimited). Invisible creatures are sensed, as in 4e invisibility alone does not hide your position.

Known limitation: the target's name is still shown in the system's attack roll dialog and chat card.

### Sneaking

Put the **Sneaking** status on a token and the active GM rolls its Stealth (d20 + Stealth). The result is compared with the passive Perception of every enemy (a PC or NPC token of the opposite disposition, not dead) in the scene's started encounter, or in the whole scene when there is none. Meeting the passive Perception is enough: a total equal to it hides the sneaker (Rules Compendium: an observer must beat the check to notice a creature that keeps still).

For each enemy that fails, the sneaker gets a **Hidden from: <enemy>** effect. That enemy cannot detect the sneaker by any sense except tremorsense and true sight, its attacks against the sneaker take total concealment (−5), and the sneaker gains combat advantage (+2) against it. Delete an effect when that enemy finds the sneaker; removing Sneaking removes them all.

The roll card is whispered to the GM and the sneaker's owners. Its owner or the GM can apply the −5 (moved more than 2 squares) or −10 (ran) penalty afterwards, or reroll; each change re-evaluates every enemy. The lists of who noticed the sneaker, with their passive Perception, are shown to the GM only. Cover and concealment are not checked: the table decides when a creature may sneak.

## Development

- Install the module under `Data/modules/dnd4e-low-light` (or symlink this repo there).

```bash
cd Data/modules/dnd4e-low-light
npm install
npm run build      # outputs dist/main.js
npm run dev        # watch mode
npm test
npm run check      # lint + typecheck + test + build
```

Logic lives in pure functions under `src/` (`concealment.ts`, `light-level.ts`, `presence.ts`, `sneak.ts`, `sneak-card.ts`) with tests in `tests/`; the Foundry adapters (`*-hook.ts`, `*-patch.ts`, `*-canvas.ts`, `vision.ts`) only gather canvas state and apply the results.

## Versioning

The **`version`** field in **`module.json`** is what Foundry reads. Root **`package.json`** mirrors the same semver for tooling. Bump both together before tagging a release.

## Releases

Tag a commit with **`v*.*.*`** (e.g. `v0.1.0`). The tag **must** match `version` in `module.json` (without the leading `v`). The [Release workflow](.github/workflows/release.yml) builds `module.zip` (top-level folder `dnd4e-low-light/`) and uploads **`module.json`** + **`module.zip`** to the GitHub Release, with `manifest` pointing at the latest release and `download` at that tag's zip.
