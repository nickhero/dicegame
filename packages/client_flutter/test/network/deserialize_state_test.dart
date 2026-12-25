import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/point.dart';
import 'package:client_flutter/network/wire_deserializer.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Ticket 07.3: WireDeserializer & State Parity', () {
    final Map<String, dynamic> mockWireState = <String, dynamic>{
      'territories': <dynamic>[
        <String, dynamic>{
          'id': 0,
          'cells': <dynamic>[
            <dynamic>[0, 0],
            <dynamic>[0, 1],
          ],
          'center': <dynamic>[0.5, 0.5],
          'neighborIds': <dynamic>[1],
          'owner': 0,
          'dice': 3,
          'powerUp': <String, dynamic>{'type': 'reinforce'},
        },
        <String, dynamic>{
          'id': 1,
          'cells': <dynamic>[
            <dynamic>[1, 0],
            <dynamic>[1, 1],
          ],
          'center': <dynamic>[1.5, 0.5],
          'neighborIds': <dynamic>[0],
          'owner': 1,
          'dice': 2,
        },
      ],
      'players': <dynamic>[
        <String, dynamic>{
          'index': 0,
          'name': 'Alice',
          'color': 0x4488ff,
          'alive': true,
          'isAI': false,
          'reserveDice': 2,
        },
        <String, dynamic>{
          'index': 1,
          'name': 'Bob AI',
          'color': 0xff4444,
          'alive': true,
          'isAI': true,
          'personality': 'aggressive',
          'reserveDice': 0,
        },
      ],
      'currentPlayerIndex': 0,
      'turnNumber': 1,
      'phase': 'selectingAttacker',
      'alliances': <dynamic>[
        <String, dynamic>{'player1Index': 0, 'player2Index': 1, 'formedOnTurn': 1},
      ],
      'alliancesEnabled': true,
      'powerUpLocations': <dynamic>[
        <String, dynamic>{'territoryId': 0, 'type': 'reinforce'},
      ],
      'gameOver': false,
      'winner': null,
      'turnTimerRemaining': 25,
      'localPlayerIndex': 0,
    };

    test('deserializes territories correctly with coordinates, neighbors, and power-ups', () {
      final GameState state = WireDeserializer.deserializeWireState(mockWireState);

      expect(state.territories.length, 2);
      expect(state.territories[0].id, 0);
      expect(state.territories[0].cells, <Point>[const Point(0, 0), const Point(0, 1)]);
      expect(state.territories[0].center, const Point(0.5, 0.5));
      expect(state.territories[0].neighbors, <int>{1});
      expect(state.territories[0].owner, 0);
      expect(state.territories[0].dice, 3);
      expect(state.territories[0].powerUp, PowerUpType.reinforce);
    });

    test('builds adjacency map correctly', () {
      final GameState state = WireDeserializer.deserializeWireState(mockWireState);

      expect(state.adjacency[0]?.contains(1), isTrue);
      expect(state.adjacency[1]?.contains(0), isTrue);
    });

    test('deserializes players correctly including human/AI flags and personality', () {
      final GameState state = WireDeserializer.deserializeWireState(mockWireState);

      expect(state.players.length, 2);
      expect(state.players[0].name, 'Alice');
      expect(state.players[0].isHuman, isTrue);
      expect(state.players[0].reserveDice, 2);

      expect(state.players[1].name, 'Bob AI');
      expect(state.players[1].isHuman, isFalse);
      expect(state.players[1].personality, AIPersonalityType.aggressive);
    });

    test('deserializes active alliances when present', () {
      final GameState state = WireDeserializer.deserializeWireState(mockWireState);

      expect(state.allianceState, isNotNull);
      expect(state.allianceState!.alliances.length, 1);
      expect(state.allianceState!.alliances[0].player1, 0);
      expect(state.allianceState!.alliances[0].player2, 1);
      expect(state.allianceState!.alliances[0].createdTurn, 1);
    });

    test('maps gameOver boolean to GamePhase.gameOver', () {
      final Map<String, dynamic> gameOverWire = Map<String, dynamic>.from(mockWireState)
        ..['gameOver'] = true
        ..['winner'] = 0;

      final GameState state = WireDeserializer.deserializeWireState(gameOverWire);

      expect(state.phase, GamePhase.gameOver);
      expect(state.winner, 0);
    });

    test('initializes allianceState when alliancesEnabled is true even if alliances list is empty', () {
      final Map<String, dynamic> wireNoPacts = Map<String, dynamic>.from(mockWireState)
        ..['alliances'] = <dynamic>[];

      final GameState state = WireDeserializer.deserializeWireState(wireNoPacts);

      expect(state.allianceState, isNotNull);
      expect(state.allianceState!.alliances, isEmpty);
      expect(state.allianceState!.reputation[0], 50);
      expect(state.allianceState!.reputation[1], 50);
    });
  });
}
