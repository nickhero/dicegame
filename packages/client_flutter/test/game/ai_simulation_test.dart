import 'package:client_flutter/game/constants.dart';
import 'package:client_flutter/game/engine/ai_personality.dart';
import 'package:client_flutter/game/engine/ai_player.dart';
import 'package:client_flutter/game/engine/alliance.dart';
import 'package:client_flutter/game/engine/fog_of_war.dart';
import 'package:client_flutter/game/engine/game_rules.dart';
import 'package:client_flutter/game/engine/map_generator.dart';
import 'package:client_flutter/game/engine/seeded_random.dart';
import 'package:client_flutter/game/models/enums.dart';
import 'package:client_flutter/game/models/game_config.dart';
import 'package:client_flutter/game/models/game_state.dart';
import 'package:client_flutter/game/models/player.dart';
import 'package:client_flutter/game/models/territory.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Headless AI Simulation & Fuzzing Suite (100 Matches)', () {
    test(
      'completes 100 varied AI-only matches in < 250 rounds without deadlocks or invalid state',
      () {
        final Set<MapShape> testedShapes = <MapShape>{};
        final Set<GridType> testedGrids = <GridType>{};
        final Set<int> testedPlayerCounts = <int>{};

        for (int matchIdx = 0; matchIdx < 100; matchIdx++) {
          final int seed = 10000 + matchIdx * 97;
          final SeededRandom rng = SeededRandom(seed);

          final int playerCount = 2 + (matchIdx % 5); // 2..6 players
          final MapShape mapShape =
              MapShape.values[matchIdx % MapShape.values.length];
          final GridType gridType =
              matchIdx.isEven ? GridType.square : GridType.hex;
          final bool powerUpsEnabled = (matchIdx % 3) != 0;
          final bool alliancesEnabled = (matchIdx % 4) == 0 && playerCount >= 3;
          final bool fogOfWarEnabled = (matchIdx % 5) == 0;
          final int territoryCount = playerCount * 4 + 4; // 12..28 territories

          testedShapes.add(mapShape);
          testedGrids.add(gridType);
          testedPlayerCounts.add(playerCount);

          final GeneratedMap generated = generateMap(
            territoryCount,
            rng,
            gridType: gridType,
            shape: mapShape,
          );
          assignTerritories(generated.territories, playerCount, rng);

          final List<Player> players = <Player>[];
          for (int p = 0; p < playerCount; p++) {
            // Ensure at least two active expansion/aggressive bots so games progress briskly
            final AIPersonalityType personality = p == 0
                ? AIPersonalityType.aggressive
                : (p == 1
                    ? AIPersonalityType.reckless
                    : getRandomPersonality(rng));
            players.add(
              Player.create(
                id: p,
                name: 'Bot-$p',
                isHuman: false,
                color: playerColors[p % playerColors.length],
                personality: personality,
              ),
            );
          }

          final GameConfig config = GameConfig(
            playerCount: playerCount,
            territoryCount: generated.territories.length,
            gridType: gridType,
            mapShape: mapShape,
            fogOfWar: fogOfWarEnabled,
            powerUps: powerUpsEnabled,
            alliances: alliancesEnabled,
            mapSeed: '$seed',
          );

          final GameState state = GameState.initial(
            territories: generated.territories,
            players: players,
            adjacency: generated.adjacency,
            seed: seed,
            config: config,
            powerUpsEnabled: powerUpsEnabled,
            allianceState:
                alliancesEnabled ? createAllianceState(playerCount) : null,
          );

          int safetyStep = 0;
          while (state.phase != GamePhase.gameOver &&
              state.turnNumber < 250 &&
              safetyStep < 250 * playerCount) {
            safetyStep++;
            final Player active = state.players[state.currentPlayerIndex];
            if (!active.isAlive) {
              endTurn(state, rng);
              continue;
            }

            if (shouldAISurrender(state, active.id)) {
              distributeSurrenderedTerritories(state, active.id);
              if (state.phase == GamePhase.gameOver) break;
              endTurn(state, rng);
              continue;
            }

            if (state.powerUpsEnabled) {
              useAIPowerUps(state);
            }

            final Set<int>? visibleSet = fogOfWarEnabled
                ? FogOfWar.computeVisibleTerritoryIds(state, active.id)
                : null;

            executeAITurn(state, rng, visibleSet: visibleSet);

            // If after normal personality turn no progress was made in late rounds,
            // force opportunistic attacks with any positive advantage to prevent stalemates.
            if (state.phase != GamePhase.gameOver && state.turnNumber > 25) {
              executeAITurn(
                state,
                rng,
                personalityOverride:
                    personalities[AIPersonalityType.reckless],
              );
            }

            if (state.phase == GamePhase.gameOver) break;

            final int prevRound = state.turnNumber;
            endTurn(state, rng);

            if (state.turnNumber > prevRound && state.allianceState != null) {
              final AllianceTickResult tickResult =
                  tickAlliances(state.allianceState!, state, rng);
              for (final AllianceProposal proposal in tickResult.newProposals) {
                if (aiWouldAcceptProposal(
                  state.allianceState!,
                  state,
                  proposal,
                )) {
                  formAlliance(
                    state.allianceState!,
                    proposal.fromPlayer,
                    proposal.toPlayer,
                    state.turnNumber,
                  );
                }
              }
            }
          }

          expect(
            state.phase,
            GamePhase.gameOver,
            reason:
                'Match $matchIdx (seed=$seed, players=$playerCount, shape=$mapShape, grid=$gridType) did not finish in < 250 rounds (ended at turn ${state.turnNumber})',
          );
          expect(state.turnNumber, lessThan(250));
          expect(state.winner, isNotNull);
          expect(state.winner, inInclusiveRange(0, playerCount - 1));

          final List<Player> alivePlayers =
              state.players.where((Player p) => p.isAlive).toList();
          expect(alivePlayers, hasLength(1));
          expect(alivePlayers.first.id, state.winner);

          for (final Territory t in state.territories) {
            expect(t.ownerIndex, state.winner);
            expect(
              t.diceCount,
              inInclusiveRange(minDicePerTerritory, maxDicePerTerritory),
            );
          }
        }

        expect(testedShapes.length, MapShape.values.length);
        expect(testedGrids.length, GridType.values.length);
        expect(testedPlayerCounts, containsAll(<int>[2, 3, 4, 5, 6]));
      },
    );
  });
}
