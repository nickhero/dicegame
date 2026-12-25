import type { GameAction, GameRecording } from '@dicewars/shared';

/** How many dice really stood on both sides of a recorded battle. */
export interface BattleFacts {
  attacker: number;
  defender: number;
  charged: boolean;
}

/** What a recording proves about one territory: at this action it held that many dice (null: it changed, but nobody wrote down to what). */
export interface Fact {
  at: number;
  dice: number | null;
}

/**
 * A recording holds the battles, but not where bonus dice were put. The battles tell: whoever rolled five dice had five.
 * Actions are numbered through the whole match, in the order of `recording.turns`.
 */
export function readFacts(recording: GameRecording): { battles: Map<GameAction, BattleFacts>; perTerritory: Fact[][] } {
  const power = recording.initialState.territories.map((t) => t.powerUp);
  const perTerritory: Fact[][] = power.map(() => []),
    battles = new Map<GameAction, BattleFacts>();
  let at = 0;
  for (const turn of recording.turns)
    for (const a of turn.actions) {
      if (a.type === 'attack') {
        const rolled = a.result.attackerRolls.length,
          charged = (power[a.attackerId] === 'charge' && rolled > 3) || rolled > 8;
        const facts = { attacker: charged ? rolled - 2 : rolled, defender: a.result.defenderRolls.length, charged };
        battles.set(a, facts);
        if (power[a.attackerId] === 'charge') power[a.attackerId] = undefined;
        if (power[a.defenderId] === 'shield') power[a.defenderId] = undefined;
        perTerritory[a.attackerId].push({ at, dice: facts.attacker });
        perTerritory[a.defenderId].push({ at, dice: facts.defender });
      } else if (a.type === 'powerUpSpawn') power[a.territoryId] = a.powerUpType;
      else if (a.type === 'fortify') {
        power[a.fromId] = undefined;
        perTerritory[a.fromId].push({ at, dice: null });
        perTerritory[a.toId].push({ at, dice: null });
      } else if (a.type === 'reinforce') {
        power[a.territoryId] = undefined;
        perTerritory[a.territoryId].push({ at, dice: null });
      }
      at++;
    }
  return { battles, perTerritory };
}

/**
 * Players who gave up without it being written down (the recorder does not note it for the person at this computer).
 * Whoever did not win, yet lost no battle after the last turn of their own, handed over their land then.
 * Action number of that last end of turn -> player.
 */
export function silentSurrenders(recording: GameRecording): Map<number, number> {
  const lastEnd = new Map<number, number>(),
    told = new Set<number>(),
    beaten = new Map<number, number>(),
    out = new Map<number, number>();
  if (recording.winnerId === null) return out;
  let at = 0;
  for (const turn of recording.turns)
    for (const a of turn.actions) {
      if (a.type === 'endTurn') lastEnd.set(a.playerId, at);
      else if (a.type === 'surrender') told.add(a.playerId);
      else if (a.type === 'attack' && a.result.attackerWins) beaten.set(a.defenderPlayerId, at);
      at++;
    }
  for (const [player, end] of lastEnd)
    if (player !== recording.winnerId && !told.has(player) && (beaten.get(player) ?? -1) < end) out.set(end, player);
  return out;
}
