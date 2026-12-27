import { eq } from 'drizzle-orm';
import { gamePlayers } from '../db/schema';
import type { Namespace, Socket } from 'socket.io';
import { GameErrorCode } from '@dicewars/shared';
import { GameStats } from '@dicewars/shared';
import { GameEngine, GameEngineError } from '../services/GameEngine';
import type { ActiveGame } from '../services/GameEngine';
import { serializeGameState } from './serializeState';
import { filterStateForPlayer } from '../services/FogFilter';
import type { AITurnRunner } from '../services/AITurnRunner';
import type { TurnTimer } from '../services/TurnTimer';
import type { TurnTimerDuration } from '../services/TurnTimer';
import type { AppDatabase } from '../db/connection';
import { handleGameEnd } from '../services/handleGameEnd';

const GAME_CLEANUP_DELAY_MS = 5 * 60 * 1000;

const SPECTATOR_ERROR = { code: 'SPECTATOR_CANNOT_ACT' as GameErrorCode, message: 'Spectators cannot perform game actions' };

function computeWireStats(game: ActiveGame): Record<string, unknown> {
  try {
    game.recorder.endCurrentTurn();
    const recording = game.recorder.getRecording(
      game.state.winner,
      game.state.players[game.state.winner ?? -1]?.name ?? 'Unknown',
    );
    const summary = GameStats.computeFromRecording(recording);
    return GameStats.serializeStats(summary);
  } catch {
    return {};
  }
}

export function setupGameActionHandlers(
  socket: Socket,
  gameNamespace: Namespace,
  gameEngine: GameEngine,
  db?: AppDatabase,
  aiTurnRunner?: AITurnRunner,
  turnTimer?: TurnTimer,
): void {
  // Per-socket action rate limiting: max 10 actions per second
  const ACTION_RATE_LIMIT = 10;
  const ACTION_RATE_WINDOW_MS = 1000;
  let actionTimestamps: number[] = [];

  function isRateLimited(): boolean {
    const now = Date.now();
    actionTimestamps = actionTimestamps.filter(t => now - t < ACTION_RATE_WINDOW_MS);
    if (actionTimestamps.length >= ACTION_RATE_LIMIT) return true;
    actionTimestamps.push(now);
    return false;
  }

  const RATE_LIMITED_ERROR = { code: 'RATE_LIMITED' as GameErrorCode, message: 'Too many actions, slow down' };

  function getTurnDuration(gameId: string): TurnTimerDuration {
    const game = gameEngine.getGame(gameId);
    return (game?.config.turnTimerDuration ?? 0) as TurnTimerDuration;
  }

  function extractAck(arg1: unknown, arg2?: unknown): (res: unknown) => void {
    if (typeof arg2 === 'function') return arg2 as (res: unknown) => void;
    if (typeof arg1 === 'function') return arg1 as (res: unknown) => void;
    return () => {};
  }

  function emitStateUpdate(gameId: string, game: ActiveGame) {
    for (const [, sock] of gameNamespace.sockets) {
      if (sock.rooms.has(`game:${gameId}`) && sock.data.userId) {
        const playerIndex = game.playerMap.get(sock.data.userId as string) ?? -1;
        const state = game.config.fogOfWar
          ? filterStateForPlayer(game, playerIndex)
          : serializeGameState(game);
        if (turnTimer) {
          state.turnTimerRemaining = turnTimer.getRemainingSeconds(gameId);
        }
        state.localPlayerIndex = playerIndex;
        sock.emit('game:stateUpdate', state);
      }
    }
  }

  // game:attack — Player attacks a territory
  socket.on('game:attack', ({ fromTerritoryId, toTerritoryId }, ack) => {
    if (isRateLimited()) {
      return ack({ success: false, error: RATE_LIMITED_ERROR });
    }
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: "CONNECTION_NOT_IN_GAME" as GameErrorCode, message: "Not in a game" } });
    }
    const userId = socket.data.userId;
    if (!userId) {
      return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
    }

    try {
      // Capture player indices before attack mutates ownership
      const game = gameEngine.getGame(gameId);
      const attackerPlayerIndex = game?.state.territories[fromTerritoryId]?.owner ?? -1;
      const defenderPlayerIndex = game?.state.territories[toTerritoryId]?.owner ?? -1;

      const result = gameEngine.executeAttack(gameId, socket.data.userId, fromTerritoryId, toTerritoryId);

      // Broadcast battle result to all players in the room
      gameNamespace.to(`game:${gameId}`).emit('game:battleResult', {
        attackerTerritoryId: fromTerritoryId,
        defenderTerritoryId: toTerritoryId,
        attackerDice: result.result.attackerRolls,
        defenderDice: result.result.defenderRolls,
        attackerTotal: result.result.attackerTotal,
        defenderTotal: result.result.defenderTotal,
        attackerWins: result.result.attackerWins,
        attackerPlayerIndex,
        defenderPlayerIndex,
      });

      // Broadcast updated state
      const updatedGame = gameEngine.getGame(gameId)!;
      emitStateUpdate(gameId, updatedGame);

      // Check game over
      if (result.gameOver) {
        if (turnTimer) turnTimer.destroyGame(gameId);
        gameNamespace.to(`game:${gameId}`).emit('game:gameOver', {
          winnerIndex: result.gameOver.winnerIndex,
          stats: computeWireStats(updatedGame),
        });
        handleGameEnd(gameId, updatedGame, db);
        setTimeout(() => gameEngine.destroyGame(gameId), GAME_CLEANUP_DELAY_MS);
      }

      ack({ success: true, data: result });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // game:endTurn — End current turn
  socket.on('game:endTurn', (arg1?: unknown, arg2?: unknown) => {
    const ack = extractAck(arg1, arg2);
    if (isRateLimited()) {
      return ack({ success: false, error: RATE_LIMITED_ERROR });
    }
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: 'CONNECTION_NOT_IN_GAME' as GameErrorCode, message: 'Not in a game' } });
    }

    try {
      const userId = socket.data.userId;
    if (!userId) {
      return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
    }

      // Clear timer for the current player's manual turn end
      if (turnTimer) turnTimer.clearTimer(gameId);

      const result = gameEngine.endTurn(gameId, userId);

      const game = gameEngine.getGame(gameId)!;
      const playerIndex = game.playerMap.get(socket.data.userId)!;

      // Broadcast turn change (playerIndex is the previous player since endTurn mutated state)
      gameNamespace.to(`game:${gameId}`).emit('game:turnChanged', {
        previousPlayerIndex: playerIndex,
        currentPlayerIndex: result.nextPlayerIndex,
        turnNumber: game.state.turnNumber,
        bonusDice: result.bonusDice,
        powerUpSpawns: result.powerUpSpawns?.map((s) => ({
          territoryId: s.territoryId,
          type: s.type,
        })),
      });

      // Start timer for the next human player's turn
      if (turnTimer && !game.aiPlayerIndices.has(result.nextPlayerIndex)) {
        turnTimer.startTimer(gameId, getTurnDuration(gameId));
      }

      // Broadcast updated state
      emitStateUpdate(gameId, game);

      // Trigger AI turns if next player is AI
      if (aiTurnRunner && game.aiPlayerIndices.has(result.nextPlayerIndex)) {
        aiTurnRunner.runAITurns(gameId).catch((err) => {
          console.error(`[AI] runAITurns failed for ${gameId}:`, err);
        });
      }

      ack({ success: true, data: result });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // game:usePowerUp — Use a power-up
  socket.on('game:usePowerUp', ({ type, targetTerritoryId, sourceTerritoryId }, ack) => {
    if (isRateLimited()) {
      return ack({ success: false, error: RATE_LIMITED_ERROR });
    }
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: 'CONNECTION_NOT_IN_GAME' as GameErrorCode, message: 'Not in a game' } });
    }

    const userId = socket.data.userId;
    if (!userId) {
      return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
    }

    try {
      gameEngine.usePowerUp(gameId, userId, type, targetTerritoryId, sourceTerritoryId);

      const game = gameEngine.getGame(gameId)!;
      emitStateUpdate(gameId, game);

      ack({ success: true });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // game:surrender — not rate-limited (one-time critical action)
  socket.on('game:surrender', (arg1?: unknown, arg2?: unknown) => {
    const ack = extractAck(arg1, arg2);
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: 'CONNECTION_NOT_IN_GAME' as GameErrorCode, message: 'Not in a game' } });
    }

    const userId = socket.data.userId;
    if (!userId) {
      return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
    }

    try {
      const result = gameEngine.surrender(gameId, userId);

      const game = gameEngine.getGame(gameId)!;
      emitStateUpdate(gameId, game);

      if (result.gameOver) {
        if (turnTimer) turnTimer.destroyGame(gameId);
        gameNamespace.to(`game:${gameId}`).emit('game:gameOver', {
          winnerIndex: result.gameOver.winnerIndex,
          stats: computeWireStats(game),
        });
        handleGameEnd(gameId, game, db);
        setTimeout(() => gameEngine.destroyGame(gameId), GAME_CLEANUP_DELAY_MS);
      }

      ack({ success: true });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // game:undo
  socket.on('game:undo', (arg1?: unknown, arg2?: unknown) => {
    const ack = extractAck(arg1, arg2);
    if (isRateLimited()) {
      return ack({ success: false, error: RATE_LIMITED_ERROR });
    }
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: 'CONNECTION_NOT_IN_GAME' as GameErrorCode, message: 'Not in a game' } });
    }

    const userId = socket.data.userId;
    if (!userId) {
      return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
    }

    try {
      gameEngine.undo(gameId, userId);

      const game = gameEngine.getGame(gameId)!;
      const state = serializeGameState(game);
      if (turnTimer) {
        state.turnTimerRemaining = turnTimer.getRemainingSeconds(gameId);
      }
      gameNamespace.to(`game:${gameId}`).emit('game:stateUpdate', state);

      ack({ success: true, data: state });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // game:proposeAlliance
  socket.on('game:proposeAlliance', ({ targetPlayerIndex }, ack) => {
    if (isRateLimited()) {
      return ack({ success: false, error: RATE_LIMITED_ERROR });
    }
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: 'CONNECTION_NOT_IN_GAME' as GameErrorCode, message: 'Not in a game' } });
    }

    const userId = socket.data.userId;
    if (!userId) {
      return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
    }

    try {
      const result = gameEngine.proposeAlliance(gameId, userId, targetPlayerIndex);
      const game = gameEngine.getGame(gameId)!;

      if (result.targetIsAI) {
        if (result.aiAccepted) {
          emitStateUpdate(gameId, game);
          return ack({ success: true });
        } else {
          const targetName = game.state.players[targetPlayerIndex]?.name ?? "AI";
          return ack({
            success: false,
            error: {
              code: "GAME_ALLIANCE_INVALID_TARGET" as GameErrorCode,
              message: `${targetName} declined your alliance proposal`,
            },
          });
        }
      }

      // Target is human
      if (result.formed) {
        emitStateUpdate(gameId, game);
      } else {
        // Emit proposal notification to the recipient socket
        for (const [, s] of gameNamespace.sockets) {
          if (s.rooms.has(`game:${gameId}`) && s.data.userId) {
            const playerIndex = game.playerMap.get(s.data.userId as string);
            if (playerIndex === targetPlayerIndex) {
              const proposalId = `${result.fromPlayer}-${result.toPlayer}-${game.state.turnNumber}`;
              s.emit("game:allianceProposal", {
                proposalId,
                fromPlayerIndex: result.fromPlayer,
                toPlayerIndex: result.toPlayer,
                duration: result.duration,
              });
            }
          }
        }
        emitStateUpdate(gameId, game);
      }

      ack({ success: true });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // game:respondAlliance
  socket.on('game:respondAlliance', ({ proposalId, accept }, ack) => {
    if (isRateLimited()) {
      return ack({ success: false, error: RATE_LIMITED_ERROR });
    }
    if (socket.data.isSpectator) {
      return ack({ success: false, error: SPECTATOR_ERROR });
    }
    const gameId = socket.data.gameId;
    if (!gameId) {
      return ack({ success: false, error: { code: 'CONNECTION_NOT_IN_GAME' as GameErrorCode, message: 'Not in a game' } });
    }

    try {
      const parts = proposalId.split("-");
      const proposerIndex = parseInt(parts[0], 10);
      if (isNaN(proposerIndex)) {
        return ack({ success: false, error: { code: GameErrorCode.GAME_ALLIANCE_PROPOSAL_NOT_FOUND, message: 'Invalid proposal ID' } });
      }

      const userId = socket.data.userId;
      if (!userId) {
        return ack({ success: false, error: { code: GameErrorCode.AUTH_REQUIRED, message: "Authentication required" } });
      }
      gameEngine.respondAlliance(gameId, userId, proposerIndex, accept);

      const game = gameEngine.getGame(gameId)!;
      emitStateUpdate(gameId, game);

      ack({ success: true });
    } catch (err) {
      ack({ success: false, error: toGameError(err) });
    }
  });

  // Rate limiting for chat: max 2 messages per second
  const CHAT_RATE_LIMIT = 2;
  const CHAT_RATE_WINDOW_MS = 1000;
  let chatTimestamps: number[] = [];

  socket.on("game:chat", (data: { message?: string }) => {
    const gameId = socket.data.gameId;
    if (!gameId) return;

    const now = Date.now();
    chatTimestamps = chatTimestamps.filter((t) => now - t < CHAT_RATE_WINDOW_MS);
    if (chatTimestamps.length >= CHAT_RATE_LIMIT) return;
    chatTimestamps.push(now);

    const rawMessage = data?.message;
    if (typeof rawMessage !== "string") return;
    const cleanMessage = rawMessage.trim().slice(0, 140);
    if (cleanMessage.length === 0) return;

    // Sanitize string against script injection / html
    const sanitized = cleanMessage
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    const game = gameEngine.getGame(gameId);
    let playerIndex = -1;
    let senderName = socket.data.userName ?? "Player";

    if (game && socket.data.userId) {
      const idx = game.playerMap.get(socket.data.userId);
      if (idx !== undefined) {
        playerIndex = idx;
        senderName = game.state.players[playerIndex]?.name ?? senderName;
      }
    } else if (socket.data.userId && db) {
      const playerRows = db
        .select()
        .from(gamePlayers)
        .where(eq(gamePlayers.gameId, gameId))
        .all();
      const mySlot = playerRows.find((p) => p.userId === socket.data.userId);
      if (mySlot) {
        playerIndex = mySlot.slotIndex;
      }
    }

    gameNamespace.to(`game:${gameId}`).emit("game:chat", {
      playerIndex,
      senderName,
      message: sanitized,
      timestamp: new Date().toISOString(),
    });
  });
}

function toGameError(err: unknown): { code: GameErrorCode; message: string } {
  if (err instanceof GameEngineError) {
    return { code: err.code, message: err.message };
  }
  return { code: 'INTERNAL_ERROR' as GameErrorCode, message: 'An unexpected error occurred' };
}
