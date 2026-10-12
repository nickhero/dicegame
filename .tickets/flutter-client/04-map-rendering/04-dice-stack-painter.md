# Ticket 04.4: Ceramic Dice Stack & Power-Up Painter

- **Status**: pending
- **Priority**: 🔴 Critical
- **Depends on**: `03-layered-map-painter.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §2.3, §2.4, §6
- **Target Path**: `packages/client_flutter/lib/ui/game/painters/dice_stack_painter.dart`, `dice_sprite_atlas.dart`

## Description
Dice are **glossy ceramic cubes in a subtle isometric view**, stacked to show army strength. Instead of drawing
paths per die per frame, we **bake a sprite atlas once** and blit every die with a single `canvas.drawAtlas` call.

## Visual Spec — single die
- Isometric cube, 30° projection, edge length 14 dp at zoom 1 (scales with viewport, min 9 dp).
- **Top face**: player `light` → `base` linear gradient (TL→BR), corner radius 22% of edge (rounded cube).
- **Left face**: `base` darkened 18%; **right face**: `deep`. Faces separated by a 0.6 dp highlight seam (`light`@40%).
- **Specular**: soft elliptical highlight on top face at TL, `#FFFFFF@35%`, blur 1.5 → ceramic gloss.
- **Pips**: rounded, slightly recessed: `ink`@85% fill + 0.5 dp bottom-right highlight (`light`@50%) = engraved look. Only the top face shows pips (value = 1..6 cosmetic, seeded per territory id so it never flickers).
- Top-most die of the stack carries the player **sigil** engraved instead of pips (colorblind support, DS §2.4).
- **Contact shadow** under the stack: ellipse `#000@45%` blur 3.

## Stack Layout
Classic DiceWars readability: **two columns × four rows**.
- Dice 1–4: back column, vertical offset −0.62 × edge per level.
- Dice 5–8: front column, offset (+0.45 edge, +0.30 edge) — so 5+ dice visibly "double up".
- Count badge (DS §2.3 rules): dark glass chip, `AppType.diceCount`, 1.5 dp player ring, positioned bottom-right of the stack; **always visible on mobile**, desktop setting "Show dice counts" (default on).
- At 8 dice (max) the badge ring turns `warning` and gets a tiny "MAX" tick — signals reinforcements will go to reserve.

## Sprite Atlas
```dart
class DiceSpriteAtlas {
  late final ui.Image image;                 // baked at startup and on DPR change
  late final Map<(int player, int face), Rect> rects;

  static Future<DiceSpriteAtlas> bake(double dpr) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    // 9 ramps (8 players + neutral) × 7 faces (1–6 + sigil) laid out on a grid
    // each cell = paintCeramicDie(canvas, ramp, face, cellRect)
    final picture = recorder.endRecording();
    final img = picture.toImageSync(width, height);   // GPU-resident, no async decode
    ...
  }
}

// Painting all dice on the board in ONE draw call:
canvas.drawAtlas(atlas.image, transforms /* List<RSTransform> */, rects, null, null, null,
    Paint()..filterQuality = FilterQuality.medium);
```
Dynamic per-die offsets (lift on selection, hop during conquest — Ticket 06.3, reinforcement rain — Ticket 06.3) just mutate the `RSTransform` list.

## Power-Up Badges
- Replace emoji with vector glyphs (DS §6): Shield, Charge, Fortify, Reinforce, each in its accent color.
- Badge = 18 dp glass hex-token floating at the stack's top-left, with a slow 3 s idle bob (±1.5 dp, `Curves.easeInOutSine`) and a 6% accent glow.
- Manual power-ups (Fortify, Reinforce) owned by the current human get an extra "ready" ring that pulses once per turn start.

## Tasks
- [ ] Implement `paintCeramicDie()` (pure function, golden-testable).
- [ ] Implement `DiceSpriteAtlas.bake()` + rebake on `devicePixelRatio` change.
- [ ] Implement `DiceStackPainter` using `drawAtlas`, 2×4 layout, count badges, max indicator.
- [ ] Implement power-up glyph tokens with idle bob (single shared `Ticker`, phase offset by territory id).
- [ ] Expose `stackAnchorFor(territoryId)` for animation overlays (conquest hop, battle zoom).
- [ ] `GraphicsTier.lite`: no specular, no contact-shadow blur.

## Acceptance Criteria
- [ ] Dice counts 1–8 distinguishable at a glance at 360 dp width (usability check with 5 testers or screenshot review).
- [ ] Board with 60 territories × 8 dice renders all dice in ≤ 2 draw calls (verified via `--trace-skia` / Impeller trace).
- [ ] Golden tests: each stack height 1–8 for 2 players, sigil top, max indicator, power-up tokens.
- [ ] Power-up tokens never overlap the count badge.
