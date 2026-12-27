import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:client_flutter/ui/animations/screen_impact.dart';
import 'package:client_flutter/ui/animations/conquest_wipe.dart';
import 'package:client_flutter/ui/animations/dice_hop.dart';
import 'package:client_flutter/ui/animations/particles.dart';
import 'package:client_flutter/ui/animations/board_juice_director.dart';
import 'package:client_flutter/ui/theme/graphics_tier.dart';
import 'package:client_flutter/ui/theme/palette.dart';

void main() {
  group('ScreenImpact & TraumaController', () {
    test('TraumaController accumulates, clamps to 1.0, and computes quadratic shake', () {
      final controller = TraumaController(decayRate: 1.0);
      expect(controller.trauma, equals(0.0));
      expect(controller.shake, equals(0.0));

      controller.onConquest();
      expect(controller.trauma, closeTo(0.25, 0.001));
      expect(controller.shake, closeTo(0.0625, 0.001));

      controller.onElimination(); // +0.80 -> 1.05 clamped to 1.0
      expect(controller.trauma, equals(1.0));
      expect(controller.shake, equals(1.0));

      // Update 0.5s with decayRate 1.0 -> trauma drops to 0.5
      controller.update(0.5);
      expect(controller.trauma, closeTo(0.5, 0.001));
      expect(controller.shake, closeTo(0.25, 0.001));

      // Trauma offsets and angles are bounded
      expect(controller.currentOffset.dx.abs(), lessThanOrEqualTo(6.0));
      expect(controller.currentOffset.dy.abs(), lessThanOrEqualTo(6.0));
      expect(controller.currentAngleRadians.abs(), lessThanOrEqualTo(0.6 * 3.14159 / 180.0));
    });

    testWidgets('ScreenImpact disables shake under reduceMotion', (tester) async {
      final controller = TraumaController();
      controller.addTrauma(1.0);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ScreenImpact(
              controller: controller,
              reduceMotion: true,
              child: const SizedBox(width: 100, height: 100, key: Key('child')),
            ),
          ),
        ),
      );

      final transformFinder = find.descendant(
        of: find.byType(ScreenImpact),
        matching: find.byType(Transform),
      );
      expect(transformFinder, findsNothing);
      expect(find.byKey(const Key('child')), findsOneWidget);
    });
  });

  group('Conquest Ink Wipe', () {
    test('paintInkWipe paints without throwing in normal and reduceMotion modes', () {
      final recorder = PictureRecorder();
      final canvas = Canvas(recorder);
      final tile = Path()
        ..moveTo(0, 0)
        ..lineTo(40, 0)
        ..lineTo(40, 40)
        ..lineTo(0, 40)
        ..close();

      // Normal wipe
      paintInkWipe(
        canvas,
        tile,
        const Offset(20, 0),
        0.5,
        PlayerPalette.ramps[0],
        PlayerPalette.ramps[1],
        reduceMotion: false,
      );

      // Reduce motion fallback
      paintInkWipe(
        canvas,
        tile,
        const Offset(20, 0),
        0.5,
        PlayerPalette.ramps[0],
        PlayerPalette.ramps[1],
        reduceMotion: true,
      );

      final picture = recorder.endRecording();
      expect(picture, isNotNull);
    });
  });

  group('Dice Hop Parabolic Trajectory', () {
    test('hopFrame computes parabolic flight with mid-air stretch and landing squash', () {
      const from = Offset(10, 10);
      const to = Offset(50, 10);

      final start = hopFrame(from, to, 0.0);
      expect(start.pos, equals(from));
      expect(start.sx, equals(1.0));
      expect(start.sy, equals(1.0));

      final mid = hopFrame(from, to, 0.5);
      // Mid-flight should lift by arcHeight (26 dp)
      expect(mid.pos.dy, closeTo(10.0 - 26.0, 1.0));
      // Stretched along velocity
      expect(mid.sx, lessThan(1.0));
      expect(mid.sy, greaterThan(1.0));

      final land = hopFrame(from, to, 0.92);
      // Squashed at landing
      expect(land.sx, greaterThan(1.0));
      expect(land.sy, lessThan(1.0));

      final end = hopFrame(from, to, 1.0);
      expect(end.pos, equals(to));
    });
  });

  group('ParticleSystem', () {
    test('respects tier and reduceMotion particle capacities', () {
      final fullSystem = ParticleSystem(tier: GraphicsTier.full, reduceMotion: false);
      expect(fullSystem.maxParticles, equals(240));

      final liteSystem = ParticleSystem(tier: GraphicsTier.lite, reduceMotion: false);
      expect(liteSystem.maxParticles, equals(60));

      final reducedSystem = ParticleSystem(tier: GraphicsTier.full, reduceMotion: true);
      expect(reducedSystem.maxParticles, equals(24));
    });

    test('spawns particles and advances physics over time', () {
      final system = ParticleSystem();
      expect(system.activeCount, equals(0));

      system.spawn(
        origin: const Offset(50, 50),
        preset: ParticlePreset.sparks,
        color: Colors.cyan,
        count: 16,
      );
      expect(system.activeCount, equals(16));

      // Advance physics
      system.update(0.1);
      expect(system.activeCount, equals(16));

      // Advance past maximum lifetime (0.6s)
      system.update(1.0);
      expect(system.activeCount, equals(0));
    });
  });

  group('BoardJuiceDirector', () {
    test('maps engine events to active overlays, trauma, and particles', () {
      final director = BoardJuiceDirector();

      final tile = Path()..addRect(const Rect.fromLTWH(0, 0, 50, 50));
      director.onBattleConquest(
        territoryId: 1,
        tilePath: tile,
        sharedBorderMidpoint: const Offset(25, 0),
        fromRamp: PlayerPalette.ramps[0],
        toRamp: PlayerPalette.ramps[1],
        attackerCentroid: const Offset(25, -25),
        defenderCentroid: const Offset(25, 25),
        movingDice: 3,
        isClutch: true,
      );

      expect(director.trauma.trauma, closeTo(0.55, 0.001));
      expect(director.currentConquestWipe, isNotNull);
      expect(director.currentDiceHop, isNotNull);
      expect(director.particles.activeCount, greaterThan(0));

      // Advance director timeline
      director.update(0.5);
      expect(director.currentConquestWipe!.isCompleted, isTrue);

      // Repelled event
      director.onBattleRepelled(
        defenderCentroid: const Offset(25, 25),
        defenderRamp: PlayerPalette.ramps[1],
        hadShield: true,
      );
      expect(director.trauma.trauma, greaterThan(0.0));

      // Elimination event
      director.onPlayerEliminated(
        centroid: const Offset(25, 25),
        ramp: PlayerPalette.ramps[0],
      );
      expect(director.trauma.trauma, closeTo(0.95, 0.001));

      // Reinforcement event
      director.onReinforcementsDistributed(
        territoryTargets: [const Offset(10, 10), const Offset(20, 20)],
        ramp: PlayerPalette.ramps[1],
      );
      expect(director.currentReinforcementRain, isNotNull);
    });
  });
}
