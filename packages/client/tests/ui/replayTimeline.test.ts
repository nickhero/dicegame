import { describe, expect, it } from 'vitest';
import type { GameAction, GameRecording } from '@dicewars/shared';
import { playedMatch } from '../../src/dev/screens';
import { Timeline, isRecording } from '../../src/ui/screens/replay/timeline';

const lands = (owners: number[], dice: number[]) =>
  owners.map((owner, id) => ({
    id,
    cells: [{ x: id, y: 0 }],
    center: { x: id, y: 0 },
    neighbors: [id - 1, id + 1].filter((n) => n >= 0 && n < owners.length),
    owner,
    dice: dice[id],
  }));
const recording = (
  owners: number[],
  dice: number[],
  turns: { playerId: number; turnNumber: number; actions: GameAction[] }[],
  winnerId: number | null = null,
): GameRecording => ({
  initialState: {
    territories: lands(owners, dice),
    adjacency: lands(owners, dice).map((t) => [t.id, t.neighbors]),
    powerUpsEnabled: false,
    players: [...new Set(owners)]
      .sort()
      .map((id) => ({ id, name: `P${id}`, isHuman: id === 0, color: 0x112233, personality: null })),
  },
  turns,
  date: '2026-01-01T00:00:00Z',
  winnerId,
  winnerName: 'x',
  turnCount: turns.length,
});
const attack = (from: number, to: number, a: number, d: number, rolls: [number, number], won: boolean): GameAction => ({
  type: 'attack',
  attackerId: from,
  defenderId: to,
  attackerPlayerId: a,
  defenderPlayerId: d,
  result: {
    attackerRolls: Array(rolls[0]).fill(3),
    defenderRolls: Array(rolls[1]).fill(3),
    attackerTotal: 3 * rolls[0],
    defenderTotal: 3 * rolls[1],
    attackerWins: won,
  },
});

describe('Timeline', () => {
  it.each(['seed=42&players=4', 'seed=7&players=6&lands=42&shape=islands'])(
    'stands the dice where the battles of %s prove them to be',
    async (q) => {
      const m = await playedMatch(new URLSearchParams(q)),
        t = new Timeline(m.recording);
      let battles = 0,
        wrong = 0;
      t.steps.forEach((s, i) => {
        if (s.action.type !== 'attack') return;
        const before = t.at(i),
          { attackerId, defenderId, result } = s.action;
        battles++;
        if (
          before.territories[attackerId].dice !== result.attackerRolls.length ||
          before.territories[defenderId].dice !== result.defenderRolls.length
        )
          wrong++;
        expect(before.territories[attackerId].owner).toBe(s.action.attackerPlayerId);
        expect(before.territories[defenderId].owner).toBe(s.action.defenderPlayerId);
      });
      expect(battles).toBe(m.stats.totalBattles);
      expect(wrong).toBe(0);
      const end = t.at(t.length);
      expect(end.winner).toBe(m.winner);
      expect(end.phase).toBe('gameOver');
      expect(t.shares(t.length)[m.winner]).toBe(end.territories.length);
      expect(t.shares(0).reduce((a, b) => a + b)).toBe(end.territories.length);
    },
  );

  it('jumps back to exactly the same board', async () => {
    const t = new Timeline((await playedMatch(new URLSearchParams('seed=3&players=3&lands=15'))).recording),
      look = (i: number) => JSON.stringify(t.at(i).territories.map((x) => [x.owner, x.dice]));
    const middle = Math.floor(t.length / 2),
      before = look(middle);
    look(t.length);
    look(0);
    expect(look(middle)).toBe(before);
  });

  it('counts what is said about an elimination once, whether or not it was recorded', () => {
    const win = attack(0, 1, 0, 1, [4, 2], true),
      told: GameAction = { type: 'elimination', playerId: 1, eliminatedBy: 0 };
    for (const actions of [[win], [win, told]]) {
      const t = new Timeline(recording([0, 1, 2], [4, 2, 2], [{ playerId: 0, turnNumber: 1, actions }]));
      expect(t.steps).toHaveLength(1);
      expect(t.steps[0].out).toBe(1);
      expect(t.steps[0].lines.filter((l) => l.text === 'P1 was eliminated!')).toHaveLength(1);
      expect(t.at(1).players[1].isAlive).toBe(false);
      expect(t.at(1).territories[1]).toMatchObject({ owner: 0, dice: 3 });
    }
  });

  it('works out a surrender nobody wrote down', () => {
    const t = new Timeline(
      recording(
        [0, 1, 2],
        [2, 4, 2],
        [
          { playerId: 0, turnNumber: 1, actions: [{ type: 'endTurn', playerId: 0, bonusDice: 0 }] },
          { playerId: 1, turnNumber: 1, actions: [attack(1, 2, 1, 2, [4, 2], true)] },
        ],
        1,
      ),
    );
    expect(t.steps[0].lines[0].text).toBe('P0 surrendered!');
    expect(t.at(1).territories[0].owner).toBe(1);
    expect(t.at(1).players[0].isAlive).toBe(false);
  });

  it('counts a charge as two extra dice and moves at least one die with Fortify', () => {
    const r = recording(
      [0, 0, 1],
      [3, 2, 3],
      [
        {
          playerId: 0,
          turnNumber: 1,
          actions: [
            { type: 'fortify', fromId: 0, toId: 1, diceCount: 0, playerId: 0 },
            attack(1, 2, 0, 1, [5, 3], true),
          ],
        },
      ],
    );
    r.initialState.territories[0].powerUp = 'fortify';
    r.initialState.territories[1].powerUp = 'charge';
    const t = new Timeline(r);
    expect(t.at(1).territories.map((x) => x.dice)).toEqual([2, 3, 3]);
    expect(t.at(1).territories[0].powerUp).toBeUndefined();
    expect(t.at(2).territories.map((x) => x.dice)).toEqual([2, 1, 2]);
    expect(t.at(2).territories[1].powerUp).toBeUndefined();
  });

  it('hangs broken alliances on the attack and proposals on what came before', () => {
    const t = new Timeline(
      recording(
        [0, 1, 2],
        [4, 2, 2],
        [
          { playerId: 0, turnNumber: 1, actions: [{ type: 'endTurn', playerId: 0, bonusDice: 1 }] },
          {
            playerId: 1,
            turnNumber: 1,
            actions: [
              { type: 'allianceFormed', player1: 1, player2: 2, duration: 5 },
              { type: 'allianceBroken', breakerId: 1, otherId: 2 },
              attack(1, 2, 1, 2, [2, 2], false),
            ],
          },
        ],
      ),
    );
    expect(t.steps).toHaveLength(2);
    expect(t.steps[0].lines.at(-1)!.text).toContain('formed an alliance');
    expect(t.at(1).allianceState!.alliances).toHaveLength(1);
    expect(t.steps[1].lines[0].text).toContain('betrayed');
    expect(t.at(2).allianceState!.alliances).toHaveLength(0);
  });

  it('knows a recording when it sees one', () => {
    expect(isRecording(null)).toBe(false);
    expect(isRecording({ turns: [] })).toBe(false);
    expect(isRecording(recording([0, 1], [1, 1], [{ playerId: 0, turnNumber: 1, actions: [] }]))).toBe(true);
  });
});
