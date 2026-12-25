import type { GameSetupSummary } from '@dicewars/shared';
import { h, icon, type IconName } from '../../kit';
import { SHAPE_NAMES } from './mapSketch';

export const SPEED_NAMES: Record<string, string> = { normal: 'Normal', fast: 'Fast', instant: 'Instant' };
const RULES: readonly { key: 'fogOfWar' | 'powerUps' | 'alliances'; icon: IconName; label: string }[] = [
  { key: 'fogOfWar', icon: 'fog', label: 'Fog of War' },
  { key: 'powerUps', icon: 'charge', label: 'Power-Ups' },
  { key: 'alliances', icon: 'alliance', label: 'Alliances' },
];

/** Land and pace of a match in a few words. */
export const landLine = (c: GameSetupSummary): string =>
  `${SHAPE_NAMES[c.mapShape] ?? c.mapShape}, ${c.territoryCount} lands`;
export const speedLine = (c: GameSetupSummary): string =>
  `${SPEED_NAMES[c.speed] ?? c.speed} speed${c.gridType === 'hex' ? ', hex' : ''}`;
/** The special rules that are on, as icons (`words`: with their names). */
export function ruleMarks(c: GameSetupSummary, words = false): HTMLElement {
  const on = RULES.filter((r) => c[r.key]);
  return h(
    'div',
    { class: 'lobby-rules' },
    on.length
      ? on.map((r) => h('span', { title: r.label }, icon(r.icon), words && r.label))
      : h('span', { class: 'none' }, words ? 'Plain rules' : ''),
  );
}
