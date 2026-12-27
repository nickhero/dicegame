# DiceWars Flutter — FX Cookbook ("Signature Moments")

> The 12 showpiece animations / UI effects that make the game feel premium. Each recipe lists **where** it is used,
> **choreography** (ms @ normal speed, scale with `MotionScale`), and a **drop-in Flutter code concept**.
> Tokens (`Palette`, `Springs`, `AppCurves`, …) come from [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md).
> All recipes must honor `GameTheme.reduceMotion` (fallback noted per recipe).

## Mockups (concept art, not pixel specs)

| In-Game HUD | Battle Stage (Clutch) | Game Over |
|---|---|---|
| ![In-game HUD](./mockups/ingame-hud.jpg) | ![Battle stage](./mockups/battle-stage-clutch.jpg) | ![Game over](./mockups/game-over-victory.jpg) |

> [!NOTE]
> These are AI-generated mood images. Spec wins over image wherever they differ (e.g. dice badge sits bottom-right
> of the stack, the HUD ribbon shows territory counts, dice stacks are 2×4).

| # | Effect | Used in | Wow factor |
|---|---|---|---|
| 1 | Holo-Tilt Glass Card | Menu, Setup, Medals | ★★★★ |
| 2 | Light-Sweep Ring | Selection, active player, End-Turn timer | ★★★ |
| 3 | Odometer Counter | Battle totals, HUD stats, Game Over | ★★★ |
| 4 | Liquid Tug-of-War Bar | Battle Stage | ★★★★ |
| 5 | Border Ink Wipe | Conquest | ★★★★★ |
| 6 | Squash & Stretch Dice Hop | Post-conquest dice move, reinforcement rain | ★★★★ |
| 7 | Clutch Slow-Mo + Heartbeat Vignette | Battle T2 | ★★★★★ |
| 8 | Chromatic Stamp + Hit-Stop | "CONQUERED" / "REPELLED" | ★★★★★ |
| 9 | Turn Hand-off Color Wash | Turn change | ★★★★ |
| 10 | Gold Shimmer Title | Menu title, VICTORY | ★★★ |
| 11 | Graph Draw-In with Comet Head | Game Over | ★★★★ |
| 12 | Medal Flip with Specular | Game Over | ★★★★ |

---

## 1 · Holo-Tilt Glass Card
**What:** Cards tilt toward the pointer (desktop) or the device gyroscope (optional) in 3D, and a soft specular hotspot follows the light → feels like a physical acrylic plate.
**Where:** Main menu buttons, setup shape cards, AI personality chips, medals.
**Choreography:** tilt max ±7°, follows with `Springs.gentle`; on press: flatten to 0° + push 2 dp (`Springs.snappy`).
**Reduce motion:** no tilt, static specular at top-left.

```dart
class HoloTiltCard extends StatefulWidget {
  const HoloTiltCard({super.key, required this.child, this.maxTilt = 0.12});
  final Widget child;
  final double maxTilt; // radians (~7°)
  @override State<HoloTiltCard> createState() => _HoloTiltCardState();
}

class _HoloTiltCardState extends State<HoloTiltCard> with TickerProviderStateMixin {
  late final _x = AnimationController.unbounded(vsync: this);   // -1..1
  late final _y = AnimationController.unbounded(vsync: this);

  void _spring(AnimationController c, double to) =>
      c.animateWith(SpringSimulation(Springs.gentle, c.value, to, c.velocity));

  void _onHover(PointerEvent e, Size size) {
    _spring(_x, (e.localPosition.dx / size.width) * 2 - 1);
    _spring(_y, (e.localPosition.dy / size.height) * 2 - 1);
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        final size = c.biggest;
        return MouseRegion(
          onHover: (e) => _onHover(e, size),
          onExit: (_) { _spring(_x, 0); _spring(_y, 0); },
          child: AnimatedBuilder(
            animation: Listenable.merge([_x, _y]),
            builder: (context, child) {
              final x = _x.value.clamp(-1.0, 1.0), y = _y.value.clamp(-1.0, 1.0);
              return Transform(
                alignment: Alignment.center,
                transform: Matrix4.identity()
                  ..setEntry(3, 2, 0.0015)
                  ..rotateX(-y * widget.maxTilt)
                  ..rotateY(x * widget.maxTilt),
                child: Stack(children: [
                  child!,
                  // Specular hotspot that follows the pointer.
                  Positioned.fill(
                    child: IgnorePointer(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(Radii.l),
                          gradient: RadialGradient(
                            center: Alignment(x, y),
                            radius: 0.9,
                            colors: [Colors.white.withValues(alpha: .16), Colors.transparent],
                          ),
                        ),
                      ),
                    ),
                  ),
                ]),
              );
            },
            child: widget.child,
          ),
        );
      });
}
```

---

## 2 · Light-Sweep Ring
**What:** A bright comet of light orbits a border (selected territory, active player avatar, End-Turn timer ring).
**Choreography:** one orbit / 2.4 s, linear; comet length 18% of the perimeter.
**Reduce motion:** static ring, no orbit.

```dart
/// Paints a glowing stroke along [path] with a rotating SweepGradient "comet".
void paintLightSweep(Canvas canvas, Path path, double t, Color color) {
  final b = path.getBounds();
  final shader = SweepGradient(
    center: Alignment.center,
    colors: [color.withValues(alpha: 0), color, Colors.white, color.withValues(alpha: 0)],
    stops: const [0.0, 0.13, 0.17, 0.18],
    transform: GradientRotation(t * 2 * math.pi),
  ).createShader(b);

  // Glow underlay, then crisp core.
  canvas.drawPath(path, Paint()
    ..style = PaintingStyle.stroke ..strokeWidth = 8 ..shader = shader
    ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6));
  canvas.drawPath(path, Paint()
    ..style = PaintingStyle.stroke ..strokeWidth = 2 ..shader = shader);
  // Constant base ring so the outline never disappears.
  canvas.drawPath(path, Paint()
    ..style = PaintingStyle.stroke ..strokeWidth = 1.5 ..color = color.withValues(alpha: .45));
}
```
Driven by a single shared `Ticker` → `ValueNotifier<double> sweepT` passed as `repaint:` to the painter.

---

## 3 · Odometer Counter
**What:** Digits roll vertically like a mechanical counter instead of jumping. Each digit column overshoots slightly.
**Where:** Battle totals (`displayL`), HUD stats, reinforcement badge, Game Over stats.
**Choreography:** `settle` curve, 380 ms per change; digits to the right settle 30 ms later (cascade).

```dart
class OdometerText extends StatelessWidget {
  const OdometerText(this.value, {super.key, required this.style});
  final int value;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    final digits = value.toString().split('');
    final h = (style.fontSize ?? 14) * (style.height ?? 1.0);
    return Row(mainAxisSize: MainAxisSize.min, children: [
      for (var i = 0; i < digits.length; i++)
        TweenAnimationBuilder<double>(
          key: ValueKey('d${digits.length - i}'),      // keyed by place value
          tween: Tween(end: double.parse(digits[i])),
          duration: Durations.long + Duration(milliseconds: 30 * i),
          curve: AppCurves.settle,
          builder: (context, v, _) => SizedBox(
            height: h,
            child: ClipRect(
              child: OverflowBox(
                alignment: Alignment.topCenter,
                maxHeight: h * 10,
                child: Transform.translate(
                  offset: Offset(0, -v * h),
                  child: Column(children: [
                    for (var d = 0; d <= 9; d++)
                      SizedBox(height: h, child: Text('$d', style: style)),
                  ]),
                ),
              ),
            ),
          ),
        ),
    ]);
  }
}
```
Use `FontFeature.tabularFigures()` in `style` so columns never jitter.

---

## 4 · Liquid Tug-of-War Bar
**What:** The bar between attacker and defender works like a liquid. The split point springs with overshoot as the running totals change, a glowing seam sits at the split, and a small "wave" wobbles the seam.
**Choreography:** split target = `atk / (atk + def)`; `Springs.bouncy`; seam wobble = damped sine 6 Hz after each update.

```dart
class TugBarPainter extends CustomPainter {
  TugBarPainter({required this.split, required this.wobble, required this.atk, required this.def})
      : super(repaint: Listenable.merge([split, wobble]));
  final ValueListenable<double> split;   // 0..1 (spring-driven)
  final ValueListenable<double> wobble;  // decaying -1..1
  final PlayerRamp atk, def;

  @override
  void paint(Canvas canvas, Size s) {
    final r = RRect.fromRectAndRadius(Offset.zero & s, Radius.circular(s.height / 2));
    canvas.save();
    canvas.clipRRect(r);
    final x = s.width * split.value;

    // Liquid seam: a bezier with a wobble bulge.
    final bulge = wobble.value * s.height * 0.6;
    final seam = Path()
      ..moveTo(0, 0)
      ..lineTo(x, 0)
      ..cubicTo(x + bulge, s.height * .33, x - bulge, s.height * .66, x, s.height)
      ..lineTo(0, s.height)
      ..close();

    canvas.drawRect(Offset.zero & s, Paint()
      ..shader = LinearGradient(colors: [def.base, def.deep]).createShader(Offset.zero & s));
    canvas.drawPath(seam, Paint()
      ..shader = LinearGradient(colors: [atk.deep, atk.base]).createShader(Offset.zero & s));

    // Glowing seam line.
    final seamLine = Path()
      ..moveTo(x, 0)
      ..cubicTo(x + bulge, s.height * .33, x - bulge, s.height * .66, x, s.height);
    canvas.drawPath(seamLine, Paint()
      ..style = PaintingStyle.stroke ..strokeWidth = 6
      ..color = Colors.white.withValues(alpha: .5)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4));
    canvas.drawPath(seamLine, Paint()
      ..style = PaintingStyle.stroke ..strokeWidth = 1.5 ..color = Colors.white);

    // Glass gloss on top half.
    canvas.drawRect(Rect.fromLTWH(0, 0, s.width, s.height * .45),
        Paint()..color = Colors.white.withValues(alpha: .10));
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant TugBarPainter old) => false; // repaint via listenables
}
```

---

## 5 · Border Ink Wipe (Conquest)
**What:** The conqueror's color does not just swap in; it **floods in from the shared border** like spilled ink, with a bright leading edge. The tile lifts during the wipe and lands with a dust ring.
**Choreography:**
| ms | Beat |
|---|---|
| 0 | tile lifts h 1→3, scale 1.06 (`Springs.snappy`) |
| 40–460 | ink radius 0 → farthest vertex (`easeOutCubic`); leading edge 3 dp `light` ring with noise wobble |
| 460 | tile lands (`easeOutBack`), dust ring + 14 sparks, `victoryChime` + `mediumImpact` (06.6) |

**Reduce motion:** 160 ms cross-fade, no lift.

```dart
void paintInkWipe(Canvas canvas, Path tile, Offset origin, double t, PlayerRamp from, PlayerRamp to) {
  final b = tile.getBounds();
  final maxR = [b.topLeft, b.topRight, b.bottomLeft, b.bottomRight]
      .map((c) => (c - origin).distance).reduce(math.max);
  final r = maxR * Curves.easeOutCubic.transform(t);

  canvas.save();
  canvas.clipPath(tile);
  paintTileTop(canvas, tile, from);                       // old owner underneath

  // Organic ink blob: circle with low-frequency radial noise.
  final blob = Path();
  const n = 48;
  for (var i = 0; i <= n; i++) {
    final a = i / n * 2 * math.pi;
    final wobble = 1 + 0.06 * math.sin(a * 5 + t * 9) + 0.04 * math.sin(a * 9 - t * 13);
    final p = origin + Offset(math.cos(a), math.sin(a)) * r * wobble;
    i == 0 ? blob.moveTo(p.dx, p.dy) : blob.lineTo(p.dx, p.dy);
  }
  canvas.save();
  canvas.clipPath(blob);
  paintTileTop(canvas, tile, to);                         // new owner inside the blob
  canvas.restore();

  // Leading edge highlight.
  canvas.drawPath(blob, Paint()
    ..style = PaintingStyle.stroke ..strokeWidth = 3
    ..color = to.light.withValues(alpha: (1 - t) * .9)
    ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2));
  canvas.restore();
}
```
`origin` = midpoint of `TerritoryPathBuilder.sharedBorder(source, target)` (04.1).

---

## 6 · Squash & Stretch Dice Hop
**What:** After a conquest, the moved dice jump one by one across the border on parabolic arcs. They stretch while flying, squash on landing and pop back. Each landing tick rises in pitch → a satisfying "ta-ta-ta-ting".
**Choreography:** per die 320 ms, stagger 45 ms, arc height 26 dp; landing squash (sx 1.18, sy 0.78) recovers with `Springs.bouncy`; pitch +1 semitone per die.

```dart
/// t in 0..1 for one die. Returns position + scale for the RSTransform/atlas.
({Offset pos, double sx, double sy, double rot}) hopFrame(Offset from, Offset to, double t) {
  const arc = 26.0;
  final e = Curves.easeInOutSine.transform(t);
  final pos = Offset.lerp(from, to, e)! - Offset(0, arc * 4 * e * (1 - e)); // parabola
  // Stretch along velocity mid-flight, squash at landing (t > .85), settle after.
  double sx = 1, sy = 1;
  if (t < .85) {
    final v = (1 - (2 * e - 1).abs());   // 0 at ends, 1 mid-air
    sx = 1 - .10 * v; sy = 1 + .14 * v;
  } else {
    final k = (t - .85) / .15;           // 0..1 landing phase
    final squash = math.sin(k * math.pi); // in and out
    sx = 1 + .18 * squash; sy = 1 - .22 * squash;
  }
  final rot = (1 - e) * 0.6;             // slight spin that unwinds
  return (pos: pos, sx: sx, sy: sy, rot: rot);
}
```
Non-uniform scale is not possible with `RSTransform` → draw hopping dice (max 7) with `canvas.save/translate/rotate/scale/drawImageRect`; static dice stay in the atlas batch.

---

## 7 · Clutch Slow-Mo + Heartbeat Vignette
**What:** In tight battles (T2), time slows right before the deciding die lands: dice crawl, a red/blue vignette pulses with the heartbeat, music is muffled, the camera creeps in.
**Choreography:** trigger when `|runA − runD| ≤ 3` before the last die. `timeScale` 1 → 0.3 over 120 ms (`easeOutCubic`), hold until the last die lands, then back to 1 over 80 ms right at the impact. Heartbeat vignette 72 bpm (≈ 833 ms period), double-thump shape. Zoom 1.18 → 1.24.
**Reduce motion:** no slow-mo, no vignette; just a 200 ms pause before the last die.

```dart
class ClutchVignette extends StatelessWidget {
  const ClutchVignette({super.key, required this.beat, required this.intensity, required this.tint});
  final Animation<double> beat;      // repeating 0..1 controller, period 833 ms
  final double intensity;            // 0..1, faded in with slow-mo
  final Color tint;                  // leading side's color

  // Double-thump "lub-dub" envelope.
  double _pulse(double t) =>
      math.exp(-math.pow((t - .10) / .05, 2)) + .6 * math.exp(-math.pow((t - .32) / .06, 2));

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: AnimatedBuilder(
          animation: beat,
          builder: (context, _) {
            final p = _pulse(beat.value) * intensity;
            return DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  radius: 1.05 - .08 * p,
                  colors: [Colors.transparent, tint.withValues(alpha: .10 + .22 * p), Palette.board.withValues(alpha: .85)],
                  stops: const [.55, .85, 1],
                ),
              ),
            );
          },
        ),
      );
}

// Time dilation inside BattleTimeline (06.6): timeline time advances with a scale.
void _onTick(Duration elapsed) {
  final dt = (elapsed - _last).inMicroseconds / 1000.0;
  _last = elapsed;
  _tau += dt * _timeScale.value * motionScale;
  _dispatchDueCues(_tau);
}
```
Sound: `heartbeat` sample on each thump (synced via choreographer); music bus low-pass 800 Hz (if supported by the audio backend).

---

## 8 · Chromatic Stamp + Hit-Stop
**What:** "CONQUERED" slams onto the stage like a rubber stamp. For a moment the frame freezes (hit-stop), the text splits into RGB ghosts (chromatic aberration) that snap together, and the stage shakes once.
**Choreography:**
| ms | Beat |
|---|---|
| −60 | hit-stop: timeline `timeScale = 0` for 60 ms (T2 only) |
| 0 | stamp scale 2.4 → 1.0, rotation −8° → −4°, opacity 0 → 1 (`ElasticOutCurve(.55)`, 520 ms) |
| 0–180 | RGB ghosts offset ±6 dp → 0 (`easeOutCubic`) |
| 0 | trauma +0.55 (06.3), `victoryChime` +8 ms, `mediumImpact` |
| 120 | ink-splatter particles (12) in player `light` |

**Reduce motion:** fade + scale 1.1 → 1.0, no ghosts, no shake.

```dart
class ChromaticStamp extends StatelessWidget {
  const ChromaticStamp({super.key, required this.t, required this.text, required this.color});
  final double t;        // 0..1 over 520 ms
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final scale = 2.4 - 1.4 * const ElasticOutCurve(.55).transform(t);
    final split = 6 * (1 - Curves.easeOutCubic.transform((t / .35).clamp(0, 1)));
    final style = AppType.displayHero.copyWith(color: color, letterSpacing: 2);

    Widget ghost(Color c, Offset o) => Transform.translate(
          offset: o,
          child: Text(text, style: style.copyWith(color: c.withValues(alpha: .7))),
        );

    return Opacity(
      opacity: (t * 4).clamp(0, 1),
      child: Transform.rotate(
        angle: (-8 + 4 * t) * math.pi / 180,
        child: Transform.scale(
          scale: scale,
          child: Stack(alignment: Alignment.center, children: [
            if (split > .2) ...[
              ghost(const Color(0xFFFF3B6B), Offset(-split, 0)),
              ghost(const Color(0xFF3BE8FF), Offset(split, 0)),
            ],
            // Stamp body with rough "ink" edge via a noise texture mask.
            ShaderMask(
              blendMode: BlendMode.dstIn,
              shaderCallback: (r) => NoiseTexture.shader(scale: 3, threshold: .12), // helper around the global noise ImageShader (DS §5.3)
              child: Text(text, style: style),
            ),
          ]),
        ),
      ),
    );
  }
}
```

---

## 9 · Turn Hand-off Color Wash
**What:** When a turn ends, a circular wave in the **next player's color** expands from the End-Turn orb across the whole screen (on top of the map, 12% opacity). The active ring travels in the HUD ribbon. Each new turn feels like a clear "hand-over".
**Choreography:** 0 ms press → orb compresses; 60 ms wave radius 0 → screen diagonal (520 ms, `easeOutQuart`), alpha 0.18 → 0; 120 ms ribbon ring travels (05.4); 300 ms `turnBell`.
**Reduce motion:** 200 ms fade of the ribbon tint only.

```dart
class ColorWash extends StatelessWidget {
  const ColorWash({super.key, required this.t, required this.origin, required this.color});
  final double t; final Offset origin; final Color color;

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: CustomPaint(
          size: Size.infinite,
          painter: _WashPainter(t, origin, color),
        ),
      );
}

class _WashPainter extends CustomPainter {
  _WashPainter(this.t, this.origin, this.color);
  final double t; final Offset origin; final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final maxR = (size.bottomRight(Offset.zero) - Offset.zero).distance;
    final e = Curves.easeOutQuart.transform(t);
    final r = maxR * e;
    final ringW = 120.0 * (1 - e) + 24;
    canvas.drawCircle(origin, r, Paint()
      ..shader = RadialGradient(
        colors: [color.withValues(alpha: 0), color.withValues(alpha: .18 * (1 - t)), color.withValues(alpha: 0)],
        stops: [((r - ringW) / r).clamp(0, 1), ((r - ringW / 3) / r).clamp(0, 1), 1],
      ).createShader(Rect.fromCircle(center: origin, radius: r))
      ..blendMode = BlendMode.plus);
  }

  @override
  bool shouldRepaint(_WashPainter o) => o.t != t;
}
```

---

## 10 · Gold Shimmer Title
**What:** A metallic light band moves diagonally across "DICE WARS" / "VICTORY"; the letters also have a subtle bevel (top light, bottom shadow).
**Choreography:** sweep 1.1 s every 8 s (`easeInOutSine`); on Victory the base gradient blends gold → winner color.

```dart
class ShimmerTitle extends StatelessWidget {
  const ShimmerTitle({super.key, required this.text, required this.sweep, this.tint = const Color(0xFFFFC247)});
  final String text; final Animation<double> sweep; final Color tint;

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: sweep,
        builder: (context, _) => ShaderMask(
          blendMode: BlendMode.srcIn,
          shaderCallback: (rect) {
            final x = -1.5 + 3.0 * sweep.value;            // band travels -1.5 → 1.5
            return LinearGradient(
              begin: Alignment(x - .6, -1), end: Alignment(x + .6, 1),
              colors: [tint, Color.lerp(tint, Colors.white, .85)!, tint],
              stops: const [.35, .5, .65],
            ).createShader(rect);
          },
          child: Text(text, style: AppType.displayHero.copyWith(
            shadows: const [
              Shadow(offset: Offset(0, -1), color: Color(0x66FFFFFF)),   // top bevel light
              Shadow(offset: Offset(0, 3), blurRadius: 6, color: Color(0xAA000000)),
            ],
          )),
        ),
      );
}
```

---

## 11 · Graph Draw-In with Comet Head
**What:** On the Game Over screen, the territory graph lines draw from left to right. Each line has a glowing "comet head" dot, and markers pop when the head passes key moments (elimination ✕, biggest swing ★).
**Choreography:** 1.4 s, `AppCurves.settle`, lines staggered 80 ms; marker pop `easeOutBack` 220 ms when `t` passes its x.

```dart
void paintGraphLine(Canvas canvas, Path line, double t, PlayerRamp ramp) {
  final metric = line.computeMetrics().first;
  final len = metric.length * t;
  final visible = metric.extractPath(0, len);

  canvas.drawPath(visible, Paint()                 // underglow
    ..style = PaintingStyle.stroke ..strokeWidth = 7 ..strokeCap = StrokeCap.round
    ..color = ramp.glow ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5));
  canvas.drawPath(visible, Paint()
    ..style = PaintingStyle.stroke ..strokeWidth = 2.5 ..strokeCap = StrokeCap.round
    ..color = ramp.base);

  if (t > 0 && t < 1) {
    final head = metric.getTangentForOffset(len)!.position;
    canvas.drawCircle(head, 9, Paint()..color = ramp.glow..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6));
    canvas.drawCircle(head, 3.5, Paint()..color = Colors.white);
  }
}

/// Smooth series via Catmull-Rom → cubic Bézier.
Path catmullRom(List<Offset> p) {
  final path = Path()..moveTo(p.first.dx, p.first.dy);
  for (var i = 0; i < p.length - 1; i++) {
    final p0 = p[math.max(i - 1, 0)], p1 = p[i], p2 = p[i + 1], p3 = p[math.min(i + 2, p.length - 1)];
    final c1 = p1 + (p2 - p0) / 6, c2 = p2 - (p3 - p1) / 6;
    path.cubicTo(c1.dx, c1.dy, c2.dx, c2.dy, p2.dx, p2.dy);
  }
  return path;
}
```

---

## 12 · Medal Flip with Specular
**What:** Medals fly in face-down, flip 180° around the Y axis and land with an elastic wobble; a specular band slides across the ceramic surface.
**Choreography:** stagger 250 ms; flip 600 ms (`ElasticOutCurve(.6)` on the angle); front/back swap at 90°; specular sweep starts at 450 ms (500 ms); `medalChime` + `lightImpact` at the 90° crossing.

```dart
Widget medalFlip(double t, Widget front, Widget back) {
  final angle = math.pi * (1 - const ElasticOutCurve(.6).transform(t)); // π → 0
  final showFront = angle < math.pi / 2;
  return Transform(
    alignment: Alignment.center,
    transform: Matrix4.identity()
      ..setEntry(3, 2, 0.0018)
      ..rotateY(angle)
      ..scale(0.6 + 0.4 * Curves.easeOutBack.transform(t.clamp(0, 1))),
    child: showFront
        ? Stack(children: [
            front,
            Positioned.fill(child: _SpecularBand(t: ((t - .45) / .5).clamp(0, 1))),
          ])
        : Transform(alignment: Alignment.center, transform: Matrix4.rotationY(math.pi), child: back),
  );
}

class _SpecularBand extends StatelessWidget {
  const _SpecularBand({required this.t});
  final double t;
  @override
  Widget build(BuildContext context) => ClipOval(
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment(-2 + 4 * t, -1), end: Alignment(-1 + 4 * t, 1),
              colors: [Colors.transparent, Colors.white.withValues(alpha: .45), Colors.transparent],
            ),
          ),
        ),
      );
}
```

---

## Bonus Micro-Interactions (quick wins, < 1 h each)
| Interaction | Recipe |
|---|---|
| **Magnetic End-Turn orb** | Within 60 dp of the pointer the orb is pulled up to 4 dp toward it (`Springs.snappy`). |
| **Dice count bump** | When a territory's dice change, the badge scales 1 → 1.35 → 1 (`easeOutBack`, 260 ms) and flashes `light`. |
| **Invalid tap "nope"** | Tap on a non-attackable tile: horizontal shake 3 cycles, 6 dp, 240 ms, + `defeatThud` at −18 dB. Never a dialog. |
| **Power-up pickup** | Glyph rises 20 dp out of the tile, spins once on the Y axis, then flies along a Bézier into the HUD inspector. |
| **Alliance handshake** | Two seams draw toward each other along the shared border and "lock" with a ring-glyph pop + soft chord. |
| **Elimination crack** | Player pill: crack path drawn with `PathMetrics` in 300 ms, then pill desaturates and slides to the end of the ribbon. |
| **Hover pre-lift** | Hovered tile's dice stack lifts 2 dp *before* the tile lifts (40 ms lead) → reads as "anticipation". |
| **Toast swipe-away** | Toasts follow the finger horizontally, fling-dismiss with velocity, others close the gap with `Springs.gentle`. |
