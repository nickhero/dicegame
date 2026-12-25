import 'package:client_flutter/controllers/controller_events.dart';
import 'package:client_flutter/game/engine/dice_battle.dart';

/// Presentation tiers for dice duels (Ticket 05.5, DS §3).
enum BattleTier {
  /// AI vs AI or minimal mode: inline mini dice pop, no blocking stage.
  t0Inline,

  /// Standard human duel: sliding bottom glass stage with animated rolls.
  t1Stage,

  /// High-stakes clutch duel: full-screen dramatic letterboxing and slow-mo.
  t2Clutch,
}

/// User preference capping the maximum duel presentation tier.
enum BattlePresentationPreference {
  /// Allows T2 Clutch duels when tension conditions are met.
  cinematic,

  /// Caps all human duels at T1 Stage (no letterbox/slow-mo).
  standard,

  /// Minimal presentation: all duels use T0 Inline.
  minimal,
}

/// Pure resolver determining the appropriate [BattleTier] for a given [BattleEvent].
class BattleTierResolver {
  const BattleTierResolver._();

  /// Resolves the presentation tier based on participants, odds, power-ups, and user settings.
  static BattleTier resolve({
    required BattleEvent event,
    required int? localPlayerIndex,
    GameSpeed speed = GameSpeed.normal,
    BattlePresentationPreference preference = BattlePresentationPreference.cinematic,
    bool isEliminationDeciding = false,
  }) {
    // 1. Instant speed or minimal preference forces T0 Inline.
    if (speed == GameSpeed.instant || preference == BattlePresentationPreference.minimal) {
      return BattleTier.t0Inline;
    }

    // 2. AI vs AI (local human not involved) defaults to T0 Inline.
    final bool involvesHuman = localPlayerIndex != null &&
        (event.attackerPlayerIndex == localPlayerIndex ||
         event.defenderPlayerIndex == localPlayerIndex);

    if (!involvesHuman) {
      return BattleTier.t0Inline;
    }

    // 3. If preference is standard, cap at T1 Stage.
    if (preference == BattlePresentationPreference.standard) {
      return BattleTier.t1Stage;
    }

    // 4. Evaluate T2 Clutch conditions:
    // a. Tight odds: |winOdds - 0.5| <= 0.15 (45% - 65% odds)
    final double odds = estimateWinProbability(
      event.attackerDiceCountBefore,
      event.defenderDiceCountBefore,
    );
    final bool isTightOdds = (odds - 0.5).abs() <= 0.15;

    // b. Large battle: both sides have 7 or 8 dice
    final bool isTitanClash = event.attackerDiceCountBefore >= 7 &&
        event.defenderDiceCountBefore >= 7;

    // c. Tactical power-up modifiers involved (Charge / Shield)
    final bool hasModifiers = event.attackerHadCharge || event.defenderHadShield;

    // d. Deciding elimination of defender
    if (isTightOdds || isTitanClash || hasModifiers || isEliminationDeciding) {
      return BattleTier.t2Clutch;
    }

    return BattleTier.t1Stage;
  }
}
