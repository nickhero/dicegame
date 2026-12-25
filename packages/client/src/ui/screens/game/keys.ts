import type { Direction } from './pointer';

export type Command =
  | Direction
  | 'choose'
  | 'skip'
  | 'chat'
  | 'cancel'
  | 'closeMenu'
  | 'exit'
  | 'help'
  | 'normal'
  | 'fast'
  | 'instant'
  | 'pause'
  | 'mute'
  | 'restart'
  | 'surrender'
  | 'undo'
  | 'endTurn'
  | 'chronicle'
  | 'look'
  | 'nearer'
  | 'farther'
  | 'whole';

/** What decides what a key means at this moment. */
export interface KeyContext {
  online: boolean;
  spectator: boolean;
  /** A fight is being shown. */
  battle: boolean;
  /** Something is selected, or dice are being moved. */
  choosing: boolean;
  /** The little menu of a power-up is open. */
  menu: boolean;
  /** The arrow keys point at a land. */
  pointing: boolean;
  /** The player may act now. */
  acting: boolean;
  undoEnabled: boolean;
  /** False for a moment after a turn began or a fight was skipped: whoever hammers on Space must not end the turn with it. */
  calm: boolean;
}

type Key = Pick<KeyboardEvent, 'key' | 'repeat' | 'ctrlKey' | 'metaKey' | 'altKey'>;

const ARROWS: Record<string, Direction> = { ARROWLEFT: 'left', ARROWRIGHT: 'right', ARROWUP: 'up', ARROWDOWN: 'down' };

/** The keyboard map of a match. Null = not for us. */
export function commandFor(e: Key, c: KeyContext): Command | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const key = e.key.toUpperCase();
  if (key in ARROWS) return c.menu ? null : ARROWS[key];
  if (key === 'ENTER' && c.pointing && c.acting && !c.menu) return e.repeat ? null : 'choose';
  if (key === 'ENTER') return c.online ? 'chat' : null;
  if (key === 'ESCAPE') return c.battle ? 'skip' : c.menu ? 'closeMenu' : c.choosing ? 'cancel' : 'exit';
  if (key === 'H' || e.key === '?') return 'help';
  if (key === 'L') return 'chronicle';
  if (key === 'T' && c.online) return 'chat';
  if (key === 'M') return 'mute';
  if (key === 'V') return e.repeat ? null : 'look';
  if (key === '+' || key === '=') return 'nearer';
  if (key === '-') return 'farther';
  if (key === '0') return e.repeat ? null : 'whole';
  if (!c.online) {
    if (key === '1') return 'normal';
    if (key === '2') return 'fast';
    if (key === '3') return 'instant';
    if (key === 'R') return 'restart';
  }
  if (e.repeat) return key === ' ' ? 'skip' : null;
  if (key === ' ' && c.spectator) return c.online ? 'skip' : 'pause';
  if (key === ' ' && c.battle) return 'skip';
  if (!c.acting) return null;
  if (key === 'S') return 'surrender';
  if (key === 'Z' && c.undoEnabled) return 'undo';
  if (key === 'E' || (key === ' ' && c.calm)) return 'endTurn';
  return null;
}
