import 'package:client_flutter/game/models/models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Ticket 01.2 — Core Domain Models & Constants', () {
    test('constants match expected game limits and palettes', () {
      expect(minPlayers, equals(2));
      expect(maxPlayers, equals(6));
      expect(minDicePerTerritory, equals(1));
      expect(maxDicePerTerritory, equals(8));
      expect(maxReserveDice, equals(32));
      expect(defaultTerritoryCount, equals(28));
      expect(defaultPlayerCount, equals(4));
      expect(playerColors.sublist(0, 6), equals(<int>[
        0x2196F3,
        0xF44336,
        0x4CAF50,
        0xFF9800,
        0x9C27B0,
        0x00BCD4,
      ]));
    });

    test('Point supports equality, hashCode, and copyWith', () {
      const Point p1 = Point(10.5, 20.0);
      const Point p2 = Point(10.5, 20.0);
      final Point p3 = p1.copyWith(y: 30.0);

      expect(p1, equals(p2));
      expect(p1.hashCode, equals(p2.hashCode));
      expect(p3, equals(const Point(10.5, 30.0)));
      expect(p1, isNot(equals(p3)));
    });

    test('Cell supports equality, hashCode, and copyWith', () {
      const Cell c1 = Cell(q: 2, r: 3, x: 64.0, y: 96.0, territoryId: 5);
      const Cell c2 = Cell(q: 2, r: 3, x: 64.0, y: 96.0, territoryId: 5);
      final Cell c3 = c1.copyWith(territoryId: 6);

      expect(c1, equals(c2));
      expect(c1.hashCode, equals(c2.hashCode));
      expect(c1.col, equals(2));
      expect(c1.row, equals(3));
      expect(c3.territoryId, equals(6));
      expect(c1, isNot(equals(c3)));
    });

    test('Player supports equality, copyWith, and powerUps isolation', () {
      final Player p1 = Player(
        id: 0,
        name: 'Player 1',
        color: playerColors[0],
        isAI: false,
        powerUps: <PowerUpType>[PowerUpType.shield],
      );
      final Player p2 = p1.copyWith();
      final Player p3 = p1.copyWith(
        isAI: true,
        personality: AIPersonalityType.aggressive,
        reserveDice: 4,
      );

      expect(p1, equals(p2));
      expect(p1.hashCode, equals(p2.hashCode));
      expect(p1.isHuman, isTrue);
      expect(p3.isHuman, isFalse);
      expect(p3.personality, equals(AIPersonalityType.aggressive));
      expect(p3.reserveDice, equals(4));
      expect(p1, isNot(equals(p3)));
    });

    test('Territory supports hasNeighbor, copyWith, and equality', () {
      final Territory t1 = Territory(
        id: 0,
        ownerIndex: 1,
        diceCount: 4,
        cells: const <Point>[Point(1, 1), Point(1, 2)],
        neighbors: <int>{1, 2},
        center: const Point(48, 64),
        powerUp: PowerUpType.charge,
      );
      final Territory t2 = t1.copyWith();
      final Territory t3 = t1.copyWith(
        ownerIndex: 2,
        diceCount: 3,
        powerUp: null,
      );

      expect(t1, equals(t2));
      expect(t1.hashCode, equals(t2.hashCode));
      expect(t1.hasNeighbor(1), isTrue);
      expect(t1.hasNeighbor(3), isFalse);
      expect(t3.owner, equals(2));
      expect(t3.dice, equals(3));
      expect(t3.powerUp, isNull);
    });

    test('BattleResult supports equality and copyWith', () {
      final BattleResult b1 = BattleResult(
        attackerTerritoryId: 0,
        defenderTerritoryId: 1,
        attackerRolls: <int>[6, 5, 4],
        defenderRolls: <int>[3, 2],
        attackerTotal: 15,
        defenderTotal: 5,
        attackerWins: true,
        diceTransferred: 2,
      );
      final BattleResult b2 = b1.copyWith();
      final BattleResult b3 = b1.copyWith(
        attackerWins: false,
        diceTransferred: 0,
      );

      expect(b1, equals(b2));
      expect(b1.hashCode, equals(b2.hashCode));
      expect(b1, isNot(equals(b3)));
    });

    test('GameState supports activePlayer, deep copyWith, and equality', () {
      final List<Territory> territories = <Territory>[
        Territory(id: 0, ownerIndex: 0, diceCount: 3, neighbors: <int>{1}),
        Territory(id: 1, ownerIndex: 1, diceCount: 2, neighbors: <int>{0}),
      ];
      final List<Player> players = <Player>[
        Player(id: 0, name: 'Human', color: playerColors[0], isAI: false),
        Player(
          id: 1,
          name: 'Bot',
          color: playerColors[1],
          isAI: true,
          personality: AIPersonalityType.balanced,
        ),
      ];
      final GameState s1 = GameState.initial(
        territories: territories,
        players: players,
        seed: 42,
      );
      final GameState s2 = s1.copyWith();
      final GameState s3 = s1.copyWith(currentPlayerIndex: 1, turnNumber: 2);

      expect(s1, equals(s2));
      expect(s1.hashCode, equals(s2.hashCode));
      expect(s1.activePlayer.name, equals('Human'));
      expect(s3.activePlayer.name, equals('Bot'));
      expect(s3.turnNumber, equals(2));

      // Mutating copy does not mutate original
      s2.territories[0].diceCount = 8;
      expect(s1.territories[0].diceCount, equals(3));
    });
  });
}
