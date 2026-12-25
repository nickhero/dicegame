# The web client: design and rules

The client shows DiceWars as a game of tiles in a luminous sea: every land is one piece in the colour of its ruler, with
free space around it. The same board can be seen in two looks, and both are drawn as pixel art:

- **Map** (default): straight from above, flat, quiet. One number per land.
- **World**: low tables of land in a moving sea, with small towers of dice, weather and a day that passes.

`V`, the button in the rail and the settings switch between them at any time, also in a running match.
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
- **Territory state** (owner, conquest wave, selection, target, hover, fog, pulse) lives in `TerritoryField`. Land, trees, clouds and effects read the same numbers, so a conquest runs over everything as one wave.
- **Where is what?** Only `WorldLayout` knows whose ground a point is and where the seats are. Both looks use the same one.
- **How lands get their shape.** Cells of the rules → `relax.ts` gives every land about the same room → `settle.ts` lets the borders pull themselves short like soap bubbles → corners are rounded. Who is whose neighbour never changes on the way: lands touch on the screen exactly where the rules let them fight (`tests/world/layout.test.ts`).
- **Tiles.** `flat/tileShape.ts` draws the lands apart (`tileMask`) and finds the place of the dice (`tileSeats`); `flat/tiles.ts` paints the map, `terrain/ground.ts` the tables of the world look, both with `flat/paint.ts`.
- **Dice on the map.** `flat/tokenArt.ts` paints stacks and digits pixel by pixel (what a pixel is made of, and its step on that ramp); `flat/tokens.ts` colours and moves them. They are the enamelled dice of a fight: the ruler's colour, an ivory number in a dark hollow, one visible side for each die. Gold and a crown mean eight, nothing else. A new number rolls in and the rim lights up, the digit itself never does.
- **Look.** `World.setLook` closes the open board and builds it anew from what it was last told. Whatever a board has to remember belongs into that record (`World.last`).
- Every part is a `WorldPart`: `update(tick)` and `dispose()`. Time comes from the tick, never from `Date` or `setTimeout`, so slow motion works.
- `stage.options.calm` (reduced motion): no shake, no flashes, no slow motion.

## Design language: a tile can be touched

| Sign | Means | Never |
| --- | --- | --- |
| **Tile**: flat face, light upper edge, dark side | can be clicked: lands, buttons, dice | a panel that looks like a button |
| **Slab**: one dark, quiet surface | holds things: rail, windows, cards | wood, parchment, ribbons, frames in frames |
| **Ivory** | a value or a text to be read | decoration |
| **Gold** | you can act here, now | a title, a border for beauty |
| **Colour of a ruler** | whose it is | anything else |

- **Space comes first.** A match shows only a part of the map: every field four times as large as with the whole map in the picture (`nearZoom`), with small dice in the middle of much open ground. When something is too close, make the things on the lands smaller or the lands larger; never put more into the picture.
- **The view belongs to the player.** Pull it with any mouse button or a finger, come nearer with wheel, pinch, `+` and `-`, see everything with `0`. A press counts as a click only when it did not pull. The camera moves by itself only to where the player is needed: to their lands when a match or their turn begins and none of them can be seen, and just as far as needed to show their own fight or the land the arrow keys point at. It never zooms by itself, and never follows the fights of others: those light up on the small map.
- **The small map** in the lower right corner tells where one is and leads elsewhere. It goes away while the whole map is shown. Spectators, replays and the preview begin with the whole map.
- Lands of different rulers are parted by a dark channel, lands of one ruler lie on a common plate in a deep shade of their colour.
- **At most one small grove per land** (world look), away from dice and borders. No houses, roads, banners, scattered flowers. What moves and shines is around the board: sea, ships, whales, gulls, light of the day.
- **One rail** holds all of the interface in a match, top to bottom: whose turn, the rulers, what has happened, what can be done, the small things. The land under the pointer is described there, too: it may take the place of the log, never that of a ruler, and says less when there is less room. On the board lies only what must be compared there: the chances of the targets and the dice of a fight.
- **Choosing**: the chosen land has a full ivory line, its targets a dashed one that runs; the rest steps back. A short gold arrow crosses the border to the target under the pointer and keeps clear of the dice.
- A fight of the player rolls in a dark tray beside both lands, in both looks: attacker left, defender right, never over the two lands or the small map as long as there is room (`battle/tray.ts`). Quick fights of others roll over the border and are told in the rail.
- **No die is ever inside another one**, from the first moment a tower or a token gets up to the last die that comes home. Dice are thrown as cubes that hit each other as cubes (`battle/cubes.ts`, `battle/tumble.ts`): the uppermost leaves first and flies farthest (`battle/throws.ts`), each grows on its own way and not in the stack, and the rim of the tray holds them. What only looks close passes in layers of its own, one die in front of the other (`near`). `tests/world/battleStage.test.ts` looks at every picture of a fight, in both looks.

## Look

- Luminous, saturated; deep blue-violet shade, warm light. Fog of war is slate grey: nothing to see, nobody's colour.
- **Who owns what must be clear at a glance** in every mood, at every size, and also without telling colours apart (every player has a sign, `ui/kit/sigils.ts`).
- The number of dice must be readable also with the whole map in the picture. Decoration never hides dice, borders or a target.
- The land fills the free window. A few clear shapes beat many small ones. Text is never smaller than 12 `--px` (24 px in a window of 1080 lines), buttons at least 24 `--px` high.
- Pixels are whole. No blur, no soft gradients, no rounded CSS corners, no system fonts, no emoji: `icon()` and `rich()` instead.
- Type: Pixelify Sans for titles and labels, Jersey 15 for text and numbers, Jacquard 24 only for the name of the game and for victory and defeat. One pixel of the interface is one pixel of the world: `var(--px)`.
- Motion has weight: anticipation, impact, settle. Quick actions stay quick; nothing makes a player wait who does not want to.

## Budget

60 frames per second at 1920x1080 on an Apple M2 with everything running; under 250 draw calls; no garbage per frame in hot loops.
Parts free everything they made in `dispose()`.

## Test bench (development only)

- `/?dev=world&look=map|diorama&…` the board without interface, options in `src/dev/harness.ts`
- `/?dev=screen&screen=<name>&…` any screen, options in `src/dev/screens.ts`
- `/?dev=kit` every part of the interface in every state
- `/?dev=sound` every theme, mood and cue

`VITE_SERVER_URL` points the client at another server than `http://localhost:3001`.

## Origin of everything

All pictures and sounds are made by code in this repository. Fonts: Jacquard 24, Jersey 15, Pixelify Sans (SIL OFL 1.1, via Fontsource).
