import { CHARGE_EXTRA_DICE, estimateWinProbability, SHIELD_DEFENSE_BONUS, type GameState } from '@dicewars/shared';

export interface Odds {
  /** 0..100 */
  percent: number;
  word: string;
  tone: 'good' | 'fair' | 'bad';
  attacker: { dice: number; extra: number };
  defender: { dice: number; bonus: number };
}

const WORDS: readonly [number, string, Odds['tone']][] = [
  [85, 'Almost certain', 'good'],
  [65, 'Good odds', 'good'],
  [45, 'Could go either way', 'fair'],
  [25, 'Risky', 'bad'],
  [0, 'Reckless', 'bad'],
];

/** The chance of an attack, ready to be shown. */
export function oddsOf(state: GameState, from: number, to: number): Odds {
  const a = state.territories[from],
    d = state.territories[to],
    percent = Math.round(estimateWinProbability(a.dice, d.dice, a.powerUp, d.powerUp) * 100);
  const [, word, tone] = WORDS.find(([min]) => percent >= min)!;
  return {
    percent,
    word,
    tone,
    attacker: { dice: a.dice, extra: a.powerUp === 'charge' ? CHARGE_EXTRA_DICE : 0 },
    defender: { dice: d.dice, bonus: d.powerUp === 'shield' ? SHIELD_DEFENSE_BONUS : 0 },
  };
}
