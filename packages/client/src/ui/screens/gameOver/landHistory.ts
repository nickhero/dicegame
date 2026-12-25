import type { GameRecording, GameStatsSummary } from '@dicewars/shared';
import { Timeline, isRecording } from '../replay/timeline';

/** How much land everybody had, moment by moment. */
export interface LandHistory {
  /** `counts[moment][player]` */
  counts: number[][];
  /** The round of every moment; null where only the statistics are left and nobody wrote it down. */
  rounds: number[] | null;
}

/** From the recording if there is one, otherwise from the statistics. Null: too little to draw. */
export function landHistory(
  recording: GameRecording | undefined,
  stats: GameStatsSummary | undefined,
): LandHistory | null {
  return fromRecording(recording) ?? fromStats(stats);
}

function fromRecording(recording: GameRecording | undefined): LandHistory | null {
  if (!isRecording(recording)) return null;
  try {
    const line = new Timeline(recording),
      counts = [line.shares(0)],
      rounds = [line.rounds[0].turnNumber];
    line.steps.forEach((s, i) => {
      if (s.action.type === 'endTurn' || s.action.type === 'surrender' || i === line.length - 1) {
        counts.push(line.shares(i + 1));
        rounds.push(s.turnNumber);
      }
    });
    return counts.length > 2 ? { counts, rounds } : null;
  } catch {
    return null;
  }
}

function fromStats(stats: GameStatsSummary | undefined): LandHistory | null {
  const by = stats?.territoriesOverTime;
  if (!by?.size) return null;
  const players = Math.max(...by.keys()) + 1,
    moments = Math.max(...[...by.values()].map((v) => v.length));
  if (moments < 3) return null;
  return {
    counts: Array.from({ length: moments }, (_, i) =>
      Array.from({ length: players }, (_, p) => {
        const v = by.get(p);
        return v?.[Math.min(i, v.length - 1)] ?? 0;
      }),
    ),
    rounds: null,
  };
}
