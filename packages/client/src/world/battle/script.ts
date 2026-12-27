import type { BattleAnimationData } from '../../controllers/GameController';
import type { BattleBeat } from '../contract';

/** The moments of a fight in seconds at normal speed. */
export interface Timing {
  /** First die leaves its tower. */
  leap: number;
  /** All dice lie still. */
  settled: number;
  /** When each die is counted. */
  attacker: number[];
  defender: number[];
  bonus: number;
  /** Both sides gather their strength. */
  charge: number;
  /** They meet: the verdict. */
  verdict: number;
  /** The winners set out for the land they stay in. */
  march: number;
  end: number;
}

/** Seconds a side needs to be counted: many dice are counted faster. */
const counting = (n: number, all: number): number => Math.min(all, 0.17 + n * 0.05);

export function timing(attackers: number, defenders: number, spotlight: boolean, bonus: boolean): Timing {
  if (!spotlight) {
    const settled = 0.56,
      each = (n: number, at: number) => Array.from({ length: n }, (_, i) => at + (i / Math.max(1, n)) * 0.08);
    return {
      leap: 0,
      settled,
      attacker: each(attackers, settled),
      defender: each(defenders, settled + 0.02),
      bonus: settled + 0.09,
      charge: settled + 0.06,
      verdict: settled + 0.13,
      march: settled + 0.19,
      end: settled + 0.19 + 0.42,
    };
  }
  const leap = 0.16,
    settled = 1.08,
    a = counting(attackers, 0.38),
    d = counting(defenders, 0.34),
    first = settled - 0.02,
    second = first + a + 0.05;
  const spread = (n: number, at: number, len: number) =>
    Array.from({ length: n }, (_, i) => at + (i / Math.max(1, n)) * len);
  const counted = second + d,
    extra = bonus ? 0.24 : 0,
    charge = counted + extra + 0.08,
    verdict = charge + 0.4,
    march = verdict + 0.24;
  return {
    leap,
    settled,
    attacker: spread(attackers, first, a),
    defender: spread(defenders, second, d),
    bonus: counted + 0.06,
    charge,
    verdict,
    march,
    end: march + 0.58,
  };
}

const total = (dice: readonly number[]): number => dice.reduce((a, b) => a + b, 0);
/** What a side has beyond its dice (the shield). Never negative, whatever the server says. */
export const bonusOf = (sum: number, dice: readonly number[]): number => Math.max(0, sum - total(dice));

/** Everything the interface hears about a fight, in order. */
export function beats(data: BattleAnimationData, t: Timing): { at: number; beat: BattleBeat }[] {
  const out: { at: number; beat: BattleBeat }[] = [{ at: 0, beat: { type: 'start', data } }];
  const side = (name: 'attacker' | 'defender', dice: readonly number[], at: readonly number[], all: number) => {
    let sum = 0;
    dice.forEach((value, i) => out.push({ at: at[i], beat: { type: 'die', side: name, value, sum: (sum += value) } }));
    const amount = bonusOf(all, dice);
    if (amount) out.push({ at: t.bonus, beat: { type: 'bonus', side: name, amount, total: all } });
  };
  side('attacker', data.attackerDice, t.attacker, data.attackerTotal);
  side('defender', data.defenderDice, t.defender, data.defenderTotal);
  out.push({ at: t.verdict, beat: { type: 'verdict', won: data.attackerWon } }, { at: t.end, beat: { type: 'end' } });
  return out.sort((a, b) => a.at - b.at);
}
