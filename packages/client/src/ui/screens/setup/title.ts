import type { MapShape, Territory } from '@dicewars/shared';
import { placeName } from '../../names';

const KINDS: Record<MapShape, readonly string[]> = {
  rectangle: ['The Realm of', 'The Marches of', 'The Kingdom of'],
  diamond: ['The Jewel of', 'The Heights of', 'The Diamond of'],
  ring: ['The Ring of', 'The Crown of', 'The Circle of'],
  continent: ['The Twin Lands of', 'The Bridge of', 'The Two Shores of'],
  islands: ['The Isles of', 'The Skerries of', 'The Archipelago of'],
};
/** What the bards call a whole map. The same land always has the same name. */
export function landTitle(shape: MapShape, territories: readonly Pick<Territory, 'cells'>[]): string {
  const cells = territories.flatMap((t, i) => t.cells.map((c) => ({ x: c.x + i * 31, y: c.y }))),
    kinds = KINDS[shape] ?? KINDS.rectangle;
  return `${kinds[cells.reduce((sum, c) => (sum * 7 + c.x + c.y) % 9973, 1) % kinds.length]} ${placeName(cells)}`;
}
