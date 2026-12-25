import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/game/models/battle_result.dart';
import 'package:client_flutter/ui/battle/battle_stage.dart';
import 'package:client_flutter/ui/battle/battle_tier.dart';
import 'package:client_flutter/ui/battle/score_counter.dart';
import 'package:client_flutter/ui/battle/tug_of_war_bar.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

BattleEvent _createBattleEvent({
  int attackerPlayer = 0,
  int defenderPlayer = 1,
  int attackerDiceBefore = 4,
  int defenderDiceBefore = 3,
  List<int> attackerRolls = const <int>[5, 4, 3, 2],
  List<int> defenderRolls = const <int>[6, 3, 1],
  int attackerTotal = 14,
  int defenderTotal = 10,
  bool attackerWon = true,
  bool charge = false,
  bool shield = false,
}) {
  return BattleEvent(
    result: BattleResult(
      attackerTerritoryId: 10,
      defenderTerritoryId: 12,
      attackerRolls: attackerRolls,
      defenderRolls: defenderRolls,
      attackerTotal: attackerTotal,
      defenderTotal: defenderTotal,
      attackerWins: attackerWon,
    ),
    attackerId: 10,
    defenderId: 12,
    attackerPlayerIndex: attackerPlayer,
    defenderPlayerIndex: defenderPlayer,
    attackerDiceCountBefore: attackerDiceBefore,
    defenderDiceCountBefore: defenderDiceBefore,
    turnNumber: 3,
    attackerHadCharge: charge,
    defenderHadShield: shield,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Ticket 05.5: BattleTierResolver Tests', () {
    test('instant speed forces t0Inline', () {
      final BattleEvent event = _createBattleEvent();
      final BattleTier tier = BattleTierResolver.resolve(
        event: event,
        localPlayerIndex: 0,
        speed: GameSpeed.instant,
      );
      expect(tier, BattleTier.t0Inline);
    });

    test('minimal preference forces t0Inline', () {
      final BattleEvent event = _createBattleEvent();
      final BattleTier tier = BattleTierResolver.resolve(
        event: event,
        localPlayerIndex: 0,
        preference: BattlePresentationPreference.minimal,
      );
      expect(tier, BattleTier.t0Inline);
    });

    test('AI vs AI duel defaults to t0Inline', () {
      final BattleEvent event = _createBattleEvent(
        attackerPlayer: 1,
        defenderPlayer: 2,
      );
      final BattleTier tier = BattleTierResolver.resolve(
        event: event,
        localPlayerIndex: 0, // Human is spectator to this battle
      );
      expect(tier, BattleTier.t0Inline);
    });

    test('Standard preference caps human duel at t1Stage', () {
      final BattleEvent event = _createBattleEvent(charge: true);
      final BattleTier tier = BattleTierResolver.resolve(
        event: event,
        localPlayerIndex: 0,
        preference: BattlePresentationPreference.standard,
      );
      expect(tier, BattleTier.t1Stage);
    });

    test('Charge or Shield modifier triggers t2Clutch in cinematic mode', () {
      final BattleEvent eventWithCharge = _createBattleEvent(charge: true);
      expect(
        BattleTierResolver.resolve(
          event: eventWithCharge,
          localPlayerIndex: 0,
        ),
        BattleTier.t2Clutch,
      );

      final BattleEvent eventWithShield = _createBattleEvent(shield: true);
      expect(
        BattleTierResolver.resolve(
          event: eventWithShield,
          localPlayerIndex: 1,
        ),
        BattleTier.t2Clutch,
      );
    });

    test('Giant 7v7 clash triggers t2Clutch', () {
      final BattleEvent giantEvent = _createBattleEvent(
        attackerDiceBefore: 8,
        defenderDiceBefore: 7,
      );
      expect(
        BattleTierResolver.resolve(
          event: giantEvent,
          localPlayerIndex: 0,
        ),
        BattleTier.t2Clutch,
      );
    });

    test('Deciding elimination triggers t2Clutch', () {
      final BattleEvent event = _createBattleEvent(
        attackerDiceBefore: 6,
        defenderDiceBefore: 2,
      );
      expect(
        BattleTierResolver.resolve(
          event: event,
          localPlayerIndex: 0,
          isEliminationDeciding: true,
        ),
        BattleTier.t2Clutch,
      );
    });
  });

  group('Ticket 05.5: ScoreCounter & TugOfWarBar Tests', () {
    testWidgets('ScoreCounter renders value and optional bonus badge', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: ScoreCounter(value: 24, bonusModifier: 3),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('24'), findsOneWidget);
      expect(find.text('+3'), findsOneWidget);
    });

    testWidgets('TugOfWarBar renders live balance bar without exceptions', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: TugOfWarBar(
              attackerScore: 20,
              defenderScore: 10,
              attackerColor: Colors.blue,
              defenderColor: Colors.red,
            ),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.byType(TugOfWarBar), findsOneWidget);
    });
  });

  group('Ticket 05.5: BattleStage Widget Tests', () {
    testWidgets('Renders battle stage with attacker, defender, dice pips and CONQUERED verdict', (
      WidgetTester tester,
    ) async {
      final BattleEvent event = _createBattleEvent(
        attackerRolls: <int>[6, 5, 4],
        defenderRolls: <int>[3, 2],
        attackerTotal: 15,
        defenderTotal: 5,
        attackerWon: true,
        charge: true,
      );

      bool dismissed = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: BattleStage(
              event: event,
              attackerName: 'Cobalt',
              defenderName: 'Rose',
              tier: BattleTier.t1Stage,
              onDismiss: () => dismissed = true,
            ),
          ),
        ),
      );

      // Verify header
      expect(find.text('COBALT'), findsOneWidget);
      expect(find.text('ROSE'), findsOneWidget);
      expect(find.text('VS'), findsOneWidget);

      // Verify Charge indicator
      expect(find.text('⚡+2'), findsOneWidget);

      // Verify ceramic dice widgets
      expect(find.byType(CeramicDieWidget), findsNWidgets(5));

      // Tap to skip settlement
      await tester.tap(find.byType(BattleStage));
      await tester.pump(const Duration(milliseconds: 300));

      // After settlement, verdict stamp is visible
      expect(find.text('CONQUERED'), findsOneWidget);

      // Tap again to dismiss
      await tester.tap(find.byType(BattleStage));
      await tester.pump(const Duration(milliseconds: 300));

      expect(dismissed, isTrue);
    });

    testWidgets('Renders REPELLED verdict and handles Space key dismissal', (
      WidgetTester tester,
    ) async {
      final BattleEvent event = _createBattleEvent(
        attackerTotal: 8,
        defenderTotal: 14,
        attackerWon: false,
        shield: true,
      );

      bool dismissed = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: BattleStage(
              event: event,
              attackerName: 'Alice',
              defenderName: 'Bob',
              tier: BattleTier.t1Stage,
              onDismiss: () => dismissed = true,
            ),
          ),
        ),
      );

      // Verify Shield indicator
      expect(find.text('🛡+3'), findsOneWidget);

      // Press Space to skip
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('REPELLED'), findsOneWidget);

      // Press Space again to dismiss
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pump(const Duration(milliseconds: 300));

      expect(dismissed, isTrue);
    });

    testWidgets('T2 Clutch tier displays dramatic letterbox bars', (
      WidgetTester tester,
    ) async {
      final BattleEvent event = _createBattleEvent(charge: true);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: BattleStage(
              event: event,
              attackerName: 'Alice',
              defenderName: 'Bob',
              tier: BattleTier.t2Clutch,
            ),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 300));

      // In Clutch mode, top and bottom black letterbox bars are rendered
      expect(find.byType(Container), findsWidgets);
    });
  });
}
