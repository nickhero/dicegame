import 'package:flutter/material.dart';
import '../theme/graphics_tier.dart';
import '../theme/palette.dart';
import 'conquest_wipe.dart';
import 'dice_hop.dart';
import 'particles.dart';
import 'reinforcement_rain.dart';
import 'screen_impact.dart';

/// Central coordinator mapping game rules events to board juice animations (Ticket 06.3).
class BoardJuiceDirector with ChangeNotifier {
  BoardJuiceDirector({
    TraumaController? traumaController,
    ParticleSystem? particleSystem,
    this.tier = GraphicsTier.full,
    this.reduceMotion = false,
  })  : trauma = traumaController ?? TraumaController(),
        particles = particleSystem ??
            ParticleSystem(tier: tier, reduceMotion: reduceMotion);

  final TraumaController trauma;
  final ParticleSystem particles;
  final GraphicsTier tier;
  final bool reduceMotion;

  ActiveConquestWipe? currentConquestWipe;
  ActiveDiceHop? currentDiceHop;
  ActiveReinforcementRain? currentReinforcementRain;

  /// Triggered when an attack succeeds and conquers the target territory.
  void onBattleConquest({
    required int territoryId,
    required Path tilePath,
    required Offset sharedBorderMidpoint,
    required PlayerRamp fromRamp,
    required PlayerRamp toRamp,
    required Offset attackerCentroid,
    required Offset defenderCentroid,
    required int movingDice,
    bool isClutch = false,
  }) {
    if (isClutch) {
      trauma.onClutchWin();
    } else {
      trauma.onConquest();
    }

    currentConquestWipe = ActiveConquestWipe(
      territoryId: territoryId,
      tilePath: tilePath,
      origin: sharedBorderMidpoint,
      fromRamp: fromRamp,
      toRamp: toRamp,
    );

    if (movingDice > 0 && !reduceMotion) {
      currentDiceHop = ActiveDiceHop(
        from: attackerCentroid,
        to: defenderCentroid,
        diceCount: movingDice,
        ramp: toRamp,
      );
    }

    particles.spawn(
      origin: sharedBorderMidpoint,
      preset: ParticlePreset.sparks,
      color: toRamp.light,
      count: 16,
    );
    notifyListeners();
  }

  /// Triggered when an attack is repelled by defender dice.
  void onBattleRepelled({
    required Offset defenderCentroid,
    required PlayerRamp defenderRamp,
    bool hadShield = false,
  }) {
    trauma.onRepelled();
    if (hadShield) {
      particles.spawn(
        origin: defenderCentroid,
        preset: ParticlePreset.shieldShards,
        color: const Color(0xFF1FE0CF),
        count: 14,
      );
    } else {
      particles.spawn(
        origin: defenderCentroid,
        preset: ParticlePreset.dust,
        color: defenderRamp.light,
        count: 10,
      );
    }
    notifyListeners();
  }

  /// Triggered on player elimination.
  void onPlayerEliminated({
    required Offset centroid,
    required PlayerRamp ramp,
  }) {
    trauma.onElimination();
    particles.spawn(
      origin: centroid,
      preset: ParticlePreset.sparks,
      color: ramp.deep,
      count: 24,
    );
    notifyListeners();
  }

  /// Triggered on turn end reinforcement distribution.
  void onReinforcementsDistributed({
    required List<Offset> territoryTargets,
    required PlayerRamp ramp,
  }) {
    if (reduceMotion || territoryTargets.isEmpty) return;
    currentReinforcementRain = ActiveReinforcementRain(
      territoryTargets: territoryTargets,
      ramp: ramp,
    );
    notifyListeners();
  }

  /// Triggered on match victory.
  void onVictoryConfetti(Offset center) {
    for (int i = 0; i < 4; i++) {
      final offset = center +
          Offset((i % 2 == 0 ? -60.0 : 60.0), (i > 1 ? -40.0 : 40.0));
      particles.spawn(
        origin: offset,
        preset: ParticlePreset.confetti,
        color: PlayerPalette.ramps[i % PlayerPalette.ramps.length].base,
        count: 20,
      );
    }
    notifyListeners();
  }

  /// Advances animation states and physics across all active board effects.
  void update(double deltaSeconds) {
    final deltaMs = deltaSeconds * 1000.0;
    trauma.update(deltaSeconds);
    particles.update(deltaSeconds);

    if (currentConquestWipe != null) {
      currentConquestWipe!.progress +=
          deltaMs / currentConquestWipe!.duration.inMilliseconds;
      if (currentConquestWipe!.progress >= 1.0) {
        currentConquestWipe!.progress = 1.0;
        currentConquestWipe!.isCompleted = true;
      }
    }

    if (currentDiceHop != null) {
      currentDiceHop!.update(deltaMs);
      if (currentDiceHop!.isCompleted) {
        currentDiceHop = null;
      }
    }

    if (currentReinforcementRain != null) {
      currentReinforcementRain!.update(deltaMs);
      if (currentReinforcementRain!.isCompleted) {
        currentReinforcementRain = null;
      }
    }

    notifyListeners();
  }

  /// Paints all overlays on top of the map layer.
  void paintOverlays(Canvas canvas) {
    if (currentConquestWipe != null && !currentConquestWipe!.isCompleted) {
      paintInkWipe(
        canvas,
        currentConquestWipe!.tilePath,
        currentConquestWipe!.origin,
        currentConquestWipe!.progress,
        currentConquestWipe!.fromRamp,
        currentConquestWipe!.toRamp,
        reduceMotion: reduceMotion,
      );
    }

    currentDiceHop?.paint(canvas);
    currentReinforcementRain?.paint(canvas);
    particles.paint(canvas);
  }
}
