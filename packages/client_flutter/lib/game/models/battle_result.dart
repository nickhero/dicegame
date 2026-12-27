/// Outcome of a single dice battle between an attacking and defending territory.
class BattleResult {
  BattleResult({
    this.attackerTerritoryId = -1,
    this.defenderTerritoryId = -1,
    required List<int> attackerRolls,
    required List<int> defenderRolls,
    required this.attackerTotal,
    required this.defenderTotal,
    required this.attackerWins,
    int? diceTransferred,
  })  : attackerRolls = List<int>.unmodifiable(attackerRolls),
        defenderRolls = List<int>.unmodifiable(defenderRolls),
        diceTransferred = diceTransferred ??
            (attackerWins ? (attackerRolls.length - 1).clamp(0, 8) : 0);

  final int attackerTerritoryId;
  final int defenderTerritoryId;
  final List<int> attackerRolls;
  final List<int> defenderRolls;
  final int attackerTotal;
  final int defenderTotal;
  final bool attackerWins;
  final int diceTransferred;

  BattleResult copyWith({
    int? attackerTerritoryId,
    int? defenderTerritoryId,
    List<int>? attackerRolls,
    List<int>? defenderRolls,
    int? attackerTotal,
    int? defenderTotal,
    bool? attackerWins,
    int? diceTransferred,
  }) {
    return BattleResult(
      attackerTerritoryId: attackerTerritoryId ?? this.attackerTerritoryId,
      defenderTerritoryId: defenderTerritoryId ?? this.defenderTerritoryId,
      attackerRolls: attackerRolls ?? this.attackerRolls,
      defenderRolls: defenderRolls ?? this.defenderRolls,
      attackerTotal: attackerTotal ?? this.attackerTotal,
      defenderTotal: defenderTotal ?? this.defenderTotal,
      attackerWins: attackerWins ?? this.attackerWins,
      diceTransferred: diceTransferred ?? this.diceTransferred,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is BattleResult &&
        other.attackerTerritoryId == attackerTerritoryId &&
        other.defenderTerritoryId == defenderTerritoryId &&
        _intListEquals(other.attackerRolls, attackerRolls) &&
        _intListEquals(other.defenderRolls, defenderRolls) &&
        other.attackerTotal == attackerTotal &&
        other.defenderTotal == defenderTotal &&
        other.attackerWins == attackerWins &&
        other.diceTransferred == diceTransferred;
  }

  @override
  int get hashCode => Object.hash(
        attackerTerritoryId,
        defenderTerritoryId,
        Object.hashAll(attackerRolls),
        Object.hashAll(defenderRolls),
        attackerTotal,
        defenderTotal,
        attackerWins,
        diceTransferred,
      );

  @override
  String toString() =>
      'BattleResult(atk: $attackerTotal $attackerRolls vs def: $defenderTotal '
      '$defenderRolls, wins: $attackerWins, transferred: $diceTransferred)';
}

bool _intListEquals(List<int> a, List<int> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (int i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}
