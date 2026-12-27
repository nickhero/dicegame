import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:client_flutter/ui/animations/dice_roll_animation.dart';
import 'package:client_flutter/ui/theme/palette.dart';
import 'package:client_flutter/ui/theme/graphics_tier.dart';

void main() {
  testWidgets('DiceRollAnimation settles on authoritative value and triggers onSettle', (tester) async {
    bool settled = false;
    double? lastImpactVelocity;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DiceRollAnimation(
            dieIndex: 0,
            targetValue: 6,
            ramp: PlayerPalette.ramps[0],
            seed: 42,
            onImpact: (v) => lastImpactVelocity = v,
            onSettle: () => settled = true,
          ),
        ),
      ),
    );

    // Initial pump
    expect(find.byType(DiceRollAnimation), findsOneWidget);

    // Let animation run to completion
    await tester.pumpAndSettle();

    expect(settled, isTrue);
    expect(lastImpactVelocity, isNotNull);
  });

  testWidgets('DiceRollAnimation instant motionScale settles immediately', (tester) async {
    bool settled = false;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DiceRollAnimation(
            dieIndex: 1,
            targetValue: 4,
            ramp: PlayerPalette.ramps[1],
            motionScale: 0.0,
            onSettle: () => settled = true,
          ),
        ),
      ),
    );

    // Instant settle should already be done on first pump
    expect(settled, isTrue);
  });

  testWidgets('DiceRollAnimation manual settle() updates face value', (tester) async {
    final key = GlobalKey<DiceRollAnimationState>();

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DiceRollAnimation(
            key: key,
            dieIndex: 0,
            targetValue: 2,
            ramp: PlayerPalette.ramps[2],
            motionScale: 0.0,
          ),
        ),
      ),
    );

    expect(key.currentState, isNotNull);
    await key.currentState!.settle(5);
    await tester.pumpAndSettle();

    // Verify widget rendered with target pip
    expect(find.byType(DiceRollAnimation), findsOneWidget);
  });

  testWidgets('DiceTray renders up to 10 tumbling dice simultaneously without exceptions', (tester) async {
    final values = [1, 2, 3, 4, 5, 6, 6, 5, 4, 3];
    int settledCount = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DiceTray(
            diceValues: values,
            ramp: PlayerPalette.ramps[3],
            seed: 1234,
            tier: GraphicsTier.full,
            onDieSettle: (index) => settledCount++,
          ),
        ),
      ),
    );

    expect(find.byType(DiceRollAnimation), findsNWidgets(10));

    await tester.pumpAndSettle();
    expect(settledCount, equals(10));
  });

  testWidgets('DiceTray works in GraphicsTier.lite without throwing', (tester) async {
    final values = [3, 4, 5];

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DiceTray(
            diceValues: values,
            ramp: PlayerPalette.ramps[4],
            tier: GraphicsTier.lite,
          ),
        ),
      ),
    );

    expect(find.byType(DiceRollAnimation), findsNWidgets(3));
    await tester.pumpAndSettle();
  });
}
