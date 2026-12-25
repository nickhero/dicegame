# The web client: design and rules

The client shows DiceWars as a living war diorama: an archipelago in a luminous sea, carved dice as towers, banners and
roofs in the colours of their rulers, weather and time of day that move with the match. It is real 3D drawn as pixel art.
The server and `packages/shared` know nothing about any of this.

## Layers

| Layer | Folder | Knows |
| --- | --- | --- |
| Rules and state | `@dicewars/shared` | nothing of the client |
| Controllers | `src/controllers` | state, AI turns, server events; no pictures |
| Network | `src/network` | HTTP and Socket.IO |
| App | `src/app` | the open screen, settings, session; owns the world and the sound |
| Interface | `src/ui` | DOM only: `kit` (parts), `screens` (pages), `hud` (match) |
| World | `src/world` | three.js only: everything on the canvas `#world` |
| Sound | `src/audio` | WebAudio only |

- `world/contract.ts` is the border between interface, world and sound. Screens talk to `BoardView` and `Audio` only.
- The interface never touches three.js, the world never touches the DOM (except its canvas).
- **Fog keeps its secrets.** Every picture of a board, from its first frame, gets the lands that are in sight (`open` and `sync` take them); chronicle, land card and previews too.
- Everything on the board can be played with the arrow keys and Enter (`ui/screens/game/pointer.ts`), and is said in words for screen readers.
- Text comes into the page as text, never as HTML: names and chat come from other people.

## How the picture is made (`world/core`)

`Stage` draws a picture of about 440 lines and shows it with whole-numbered scaling: shadow map → lamps seen from above →
reflection → solid world (colour, normal, group) → outlines → glow → bloom → overlay → grading.

- **Ramps, not colours.** A surface picks a row of `ramps.ts`; light picks one of 8 steps. New colours are new ramps.
- **Solid things** use `rampMaterial`, usually with geometry from `Sculpt` and copies from `scatter`. Never put a stock three.js material into `stage.solid`: it has no second output.
- **Light and magic** use `glowMaterial` in `stage.glow`; sparks use `stage.particles`; icons and digits go to `stage.overlay`.
- **Lamps** are pushed to `stage.lamps` every frame and light everything around them.
- **Territory state** (owner, conquest wave, selection, target, hover, fog, pulse) lives in `TerritoryField`. Land, houses, banners and effects read the same numbers, so a conquest runs over everything as one wave.
- **Where is what?** Only `WorldLayout` knows whose ground a point is and where the seats are.
- Every part is a `WorldPart`: `update(tick)` and `dispose()`. Time comes from the tick, never from `Date` or `setTimeout`, so slow motion works.
- `stage.options.calm` (reduced motion): no shake, no flashes, no slow motion.

## Look

- Luminous, saturated, storybook-heroic; deep blue-violet shade, warm light. Never muddy, never grey.
- **Who owns what must be clear at a glance** in every mood, at every size, and also without telling colours apart (every player has a sign, `ui/kit/sigils.ts`).
- Dice values must be countable from the overview. Decoration never hides dice, borders or a target.
- **Big.** The land fills the free window, dice are the largest things on it, a few large shapes beat many small ones. Text is never smaller than 12 `--px` (24 px in a window of 1080 lines), buttons at least 24 `--px` high. Nothing sits lost in a corner.
- Pixels are whole. No blur, no soft gradients, no rounded CSS corners, no system fonts, no emoji: `icon()` and `rich()` instead.
- Type: Jacquard 24 for titles, Pixelify Sans for labels, Jersey 15 for text. One pixel of the interface is one pixel of the world: `var(--px)`.
- Motion has weight: anticipation, impact, settle. Quick actions stay quick; nothing makes a player wait who does not want to.

## Budget

60 frames per second at 1920x1080 on an Apple M2 with everything running; under 250 draw calls; no garbage per frame in hot loops.
Parts free everything they made in `dispose()`.

## Test bench (development only)

- `/?dev=world&…` the world without interface, options in `src/dev/harness.ts`
- `/?dev=screen&screen=<name>&…` any screen, options in `src/dev/screens.ts`
- `/?dev=kit` every part of the interface in every state
- `/?dev=sound` every theme, mood and cue

`VITE_SERVER_URL` points the client at another server than `http://localhost:3001`.

## Origin of everything

All pictures and sounds are made by code in this repository. Fonts: Jacquard 24, Jersey 15, Pixelify Sans (SIL OFL 1.1, via Fontsource).
