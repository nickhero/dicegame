# Ticket 06.3: Screen Impact, Conquest & Board Juice

- **Status**: pending
- **Priority**: 🟢 Normal
- **Depends on**: `../04-map-rendering/03-layered-map-painter.md`, `../04-map-rendering/04-dice-stack-painter.md`, `06-juice-choreographer.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §7
- **Target Path**: `packages/client_flutter/lib/ui/animations/` (`screen_impact.dart`, `conquest_wipe.dart`, `dice_hop.dart`, `reinforcement_rain.dart`, `particles.dart`)

## Description
All "board-level" juice: impact shake, conquest color wipe with tile flip, dice hopping across borders,
reinforcement rain and a lightweight particle system. Every effect is a painter overlay — no widget rebuilds.

## Effects
### Screen Impact (replaces simple shake)
- Trauma model (Squirrel Eiserloh): `trauma ∈ [0,1]`, shake = `trauma²`; offset = `maxOffset · shake · noise(t·freq)` using smooth 1D Perlin noise (not random jitter), plus rotation `±0.6° · shake`. Decay 1.6 /s.
- Trauma by event: conquest 0.25 · clutch win 0.55 · elimination 0.8 · repelled 0.15. `maxOffset` = 6 dp desktop, 4 dp mobile.
- Applied only to the board layer (HUD stays stable — key against motion sickness). Disabled with reduceMotion.
- Optional 1-frame **hit-stop**: on T2 verdicts the battle timeline freezes 60 ms before the stamp.

### Conquest Wipe & Tile Flip
1. Captured tile lifts (h 1 → 3, scale 1.06 around centroid, `Springs.snappy`).
2. New owner's color **wipes in from the shared border** (04.1 `sharedBorder`): `canvas.clipPath(tile)` then draw a circle of the new top-face gradient with radius growing from the border midpoint to the tile's farthest vertex (`long`, `easeOutCubic`), leading edge = 3 dp `light` ring.
3. Tile lands (`easeOutBack`), emits a dust ring (expanding ellipse stroke, `light`@30% → 0) and 12–18 sparks in the conqueror's `light` color.

### Dice Hop
- After conquest, the moved dice (attacker dice − 1) hop from the source stack to the target along parabolic arcs (height 26 dp), staggered 45 ms, each landing with `pop` scale + micro tick (pitch rising per die: semitone steps).

### Reinforcement Rain (turn end)
- Reinforcement dice drop from 60 dp above onto their territories in the engine's distribution order, 55 ms apart (capped at 1.6 s total — compress interval if more), `GravitySimulation` + one bounce, rising-pitch ticks, light camera nothing. Reserve overflow dice fly into the player's ribbon pill instead.

### Particles
- Pooled particle system (`Float32List` SoA: x, y, vx, vy, life, size, color index), rendered with `canvas.drawRawAtlas` / `drawAtlas` of a soft dot + spark sprite. Budgets: 240 full / 60 lite / 24 reduceMotion.
- Presets: `sparks`, `dust`, `confetti` (rectangles with 2D flip via scaleX = cos(t)), `shieldShards`.

## Tasks
- [ ] `ScreenImpact` (trauma controller + `Transform` on board layer).
- [ ] `ConquestWipePainter`, `DiceHopPainter`, `ReinforcementRainPainter` as overlays on `MapWidget`, driven by the choreographer.
- [ ] `ParticleSystem` with pooling and presets.
- [ ] Map engine events → effects in `BoardJuiceDirector` (pure mapping, unit-tested).

## Acceptance Criteria
- [ ] Impact feels punchy but HUD never moves; disabled under reduceMotion.
- [ ] Conquest clearly reads as "color flowing across the border" in a 3-frame screenshot sequence.
- [ ] 240 particles + conquest wipe stay within 4 ms raster on mid-range mobile.

## ✨ FX References
- [FX #5 Border Ink Wipe](../FX_COOKBOOK.md#5--border-ink-wipe-conquest) · [FX #6 Squash & Stretch Dice Hop](../FX_COOKBOOK.md#6--squash--stretch-dice-hop) · Bonus: dice count bump, power-up pickup, alliance handshake.
