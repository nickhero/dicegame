import 'package:client_flutter/game/constants.dart';

/// Active non-aggression pact between two players.
class AlliancePact {
  AlliancePact({
    required int playerA,
    required int playerB,
    this.createdTurn = 1,
    this.turnsRemaining = defaultAllianceDuration,
  })  : playerA = playerA < playerB ? playerA : playerB,
        playerB = playerA < playerB ? playerB : playerA;

  final int playerA;
  final int playerB;
  final int createdTurn;
  int turnsRemaining;

  int get player1 => playerA;
  int get player2 => playerB;

  int get duration => turnsRemaining;
  set duration(int value) => turnsRemaining = value;

  bool get isActive => turnsRemaining > 0;

  bool involves(int playerId) => playerA == playerId || playerB == playerId;

  bool isBetween(int p1, int p2) =>
      (playerA == p1 && playerB == p2) || (playerA == p2 && playerB == p1);

  AlliancePact copyWith({
    int? playerA,
    int? playerB,
    int? createdTurn,
    int? turnsRemaining,
  }) {
    return AlliancePact(
      playerA: playerA ?? this.playerA,
      playerB: playerB ?? this.playerB,
      createdTurn: createdTurn ?? this.createdTurn,
      turnsRemaining: turnsRemaining ?? this.turnsRemaining,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AlliancePact &&
        other.playerA == playerA &&
        other.playerB == playerB &&
        other.createdTurn == createdTurn &&
        other.turnsRemaining == turnsRemaining;
  }

  @override
  int get hashCode =>
      Object.hash(playerA, playerB, createdTurn, turnsRemaining);
}

/// Pending alliance proposal between two players.
class AllianceProposal {
  const AllianceProposal({
    this.proposalId,
    required this.fromPlayer,
    required this.toPlayer,
    this.duration = defaultAllianceDuration,
    this.createdTurn,
  });

  final String? proposalId;
  final int fromPlayer;
  final int toPlayer;
  final int duration;
  final int? createdTurn;

  AllianceProposal copyWith({
    String? proposalId,
    int? fromPlayer,
    int? toPlayer,
    int? duration,
    int? createdTurn,
  }) {
    return AllianceProposal(
      proposalId: proposalId ?? this.proposalId,
      fromPlayer: fromPlayer ?? this.fromPlayer,
      toPlayer: toPlayer ?? this.toPlayer,
      duration: duration ?? this.duration,
      createdTurn: createdTurn ?? this.createdTurn,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AllianceProposal &&
        other.proposalId == proposalId &&
        other.fromPlayer == fromPlayer &&
        other.toPlayer == toPlayer &&
        other.duration == duration &&
        other.createdTurn == createdTurn;
  }

  @override
  int get hashCode =>
      Object.hash(proposalId, fromPlayer, toPlayer, duration, createdTurn);
}

/// Holds active alliances, pending proposals, reputation, and betrayal counts.
class AllianceState {
  AllianceState({
    List<AlliancePact>? alliances,
    List<AllianceProposal>? proposals,
    Map<int, int>? reputation,
    Map<String, int>? betrayals,
  })  : alliances = alliances != null
            ? List<AlliancePact>.of(alliances)
            : <AlliancePact>[],
        proposals = proposals != null
            ? List<AllianceProposal>.of(proposals)
            : <AllianceProposal>[],
        reputation =
            reputation != null ? Map<int, int>.of(reputation) : <int, int>{},
        betrayals = betrayals != null
            ? Map<String, int>.of(betrayals)
            : <String, int>{};

  factory AllianceState.initial(int playerCount) {
    return AllianceState(
      reputation: <int, int>{
        for (int i = 0; i < playerCount; i++) i: 50,
      },
    );
  }

  List<AlliancePact> alliances;
  List<AllianceProposal> proposals;
  final Map<int, int> reputation;
  final Map<String, int> betrayals;

  bool areAllied(int p1, int p2) {
    return alliances.any((AlliancePact a) => a.isActive && a.isBetween(p1, p2));
  }

  AllianceState copyWith({
    List<AlliancePact>? alliances,
    List<AllianceProposal>? proposals,
    Map<int, int>? reputation,
    Map<String, int>? betrayals,
  }) {
    return AllianceState(
      alliances: alliances ??
          this.alliances.map((AlliancePact a) => a.copyWith()).toList(),
      proposals: proposals ??
          this.proposals.map((AllianceProposal p) => p.copyWith()).toList(),
      reputation: reputation ?? Map<int, int>.of(this.reputation),
      betrayals: betrayals ?? Map<String, int>.of(this.betrayals),
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is AllianceState &&
        _listEquals(other.alliances, alliances) &&
        _listEquals(other.proposals, proposals) &&
        _mapEquals(other.reputation, reputation) &&
        _mapEquals(other.betrayals, betrayals);
  }

  @override
  int get hashCode => Object.hash(
        Object.hashAll(alliances),
        Object.hashAll(proposals),
        Object.hashAll(reputation.entries),
        Object.hashAll(betrayals.entries),
      );
}

bool _listEquals<T>(List<T> a, List<T> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (int i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}

bool _mapEquals<K, V>(Map<K, V> a, Map<K, V> b) {
  if (identical(a, b)) return true;
  if (a.length != b.length) return false;
  for (final MapEntry<K, V> entry in a.entries) {
    if (!b.containsKey(entry.key) || b[entry.key] != entry.value) {
      return false;
    }
  }
  return true;
}
