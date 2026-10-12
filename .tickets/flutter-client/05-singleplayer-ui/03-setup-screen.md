# Ticket 05.3: Match Setup Screen & Configurator

- **Status**: pending
- **Priority**: 🟡 High
- **Depends on**: `01-app-theme-and-design-system.md`, `../01-core-engine/04-map-shapes-and-generator.md`, `../04-map-rendering/03-layered-map-painter.md`
- **Spec**: [`../DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §2.3, §2.4, §5, §7
- **Target Path**: `packages/client_flutter/lib/ui/screens/setup_screen.dart`, `setup/player_slot_card.dart`, `setup/map_preview_3d.dart`

## Description
Full match customization (2–6 players, AI personalities, grid, size, shape, modifiers) presented as a
**tactile war-room console** with a live, tilted 3D preview of the *actual* map that will be played.

## Layout
- **Landscape / desktop**: left 58% = `MapPreview3D` hero; right 42% = scrollable glass console (Players · Map · Rules) + sticky "Start Match" bar.
- **Portrait**: preview on top (40% height, collapses to 120 dp on scroll via `SliverPersistentHeader`), console below.

## Tasks
### Live 3D map preview
- [ ] Generate the real map from the current config + seed in an isolate (`Isolate.run`) with 150 ms debounce; show the old map until the new one is ready, then cross-fade (`medium`) with a tiles "pop-in" wave (each tile scales 0.85→1 with delay = distance from center × 6 ms, `easeOutBack`).
- [ ] Render via `MapPainter` (static layers only) inside:
  ```dart
  Transform(
    alignment: Alignment.center,
    transform: Matrix4.identity()
      ..setEntry(3, 2, 0.0012)            // perspective
      ..rotateX(-0.62)                    // tilt the table away from the viewer
      ..rotateZ(_spin.value * 0.10 - 0.05), // slow ±3° idle sway, 12 s loop
    child: RepaintBoundary(child: CustomPaint(painter: previewPainter)),
  )
  ```
  plus a soft elliptical floor shadow below it. Drag horizontally to rotate (±25°, springs back with `Springs.gentle`).
- [ ] "Re-roll" button (die glyph) spins 360° (`easeOutBack`) and generates a new seed; seed shown in mono and copyable.
- [ ] Player start positions shown as tinted tiles in each slot's color — changing a slot color updates the preview live.

### Player slots
- [ ] `PlayerSlotCard` (2–6, add/remove with `AnimatedList`, slide+fade): `PlayerSigilAvatar`, name field, Human/AI `SegmentedPill`, AI personality picker.
- [ ] AI personality picker = horizontal chips with a tiny glyph + one-line flavor ("Turtle — hoards dice, rarely attacks first"); not a dropdown.
- [ ] Color swap: tapping the avatar opens a palette popover with the 6 ramps; taken colors show the owner's sigil.

### Map & modifiers
- [ ] Grid: `SegmentedPill` [Square | Hex] with mini glyphs. Size: `SegmentedPill` [S | M | L | XL].
- [ ] Shape picker: horizontally scrolling cards with miniature silhouettes (pre-rendered vector thumbnails); selected card lifts e3 + `accent` rim.
- [ ] Modifiers (Power-Ups, Fog of War, Alliances, Undo) as **switch pills**: track `surfaceRaised`, thumb is a small ceramic die that rolls to the other side (rotation 0→90° + translate, `Springs.bouncy`) and the track fills with the modifier accent. Haptic `selectionClick` on toggle.
- [ ] Any discrete slider (e.g., starting dice, turn timer if added) emits `selectionClick` + soft tick sound per step.

### Start
- [ ] Sticky glass bar: summary line (`4 players · Hex · L · Continent · Fog`) + `TactileButton.primary` "Start Match".
- [ ] On start: preview tilts flat (`rotateX → 0`, `long`, `settle`) and scales to fill the screen as a Hero-like shared-element transition into `GameScreen` — the player literally drops into the previewed map.
- [ ] Persist last config via `shared_preferences`.

## Acceptance Criteria
- [ ] Every option from the TypeScript feature set is configurable.
- [ ] Preview always matches the map actually played (same seed → identical territories; widget test compares territory ids/owners).
- [ ] Map regeneration never blocks the UI thread (> 16 ms frames = fail in profile test for XL maps).
- [ ] Starts match cleanly and passes config to `LocalGameController`.

## ✨ FX References
- [FX #1 Holo-Tilt Glass Card](../FX_COOKBOOK.md#1--holo-tilt-glass-card) for shape cards & AI personality chips.
