import type { GameRoomSummary } from '@dicewars/shared';
import { crest, cue, h, icon, panel } from '../../kit';
import { landLine, ruleMarks, speedLine } from './facts';
import { mapSketch } from './mapSketch';

/** Anything about the game that is written on its notice; the same text means nothing has to be drawn again. */
export const noticeKey = (g: GameRoomSummary): string =>
  JSON.stringify([g.name, g.creatorName, g.status, g.playerCount, g.maxPlayers, g.hasPassword, g.config]);
export const saltOf = (id: string): number => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);

/** An open game as a notice on the board. */
export function notice(g: GameRoomSummary, onJoin: () => void): HTMLElement {
  const full = g.playerCount >= g.maxPlayers,
    open = g.status === 'waiting' && !full,
    label = g.status !== 'waiting' ? 'In Game' : full ? 'Full' : 'Open';
  const el = h(
    'button',
    { type: 'button', class: 'lobby-notice', disabled: !open, title: open ? `Join ${g.name}` : label },
    panel(
      { kind: 'parchment' },
      h(
        'h2',
        {},
        h('span', {}, g.name),
        g.hasPassword &&
          h('span', { title: 'Password needed', style: { flex: 'none', display: 'inline-flex' } }, icon('lock')),
      ),
      mapSketch({ shape: g.config.mapShape, lands: g.config.territoryCount, w: 51, h: 36, salt: saltOf(g.id) }),
      h(
        'div',
        { class: 'lobby-facts' },
        h('span', { class: 'host' }, `Host: ${g.creatorName}`),
        h('span', {}, landLine(g.config)),
        h('span', {}, speedLine(g.config)),
      ),
      h(
        'div',
        { class: 'lobby-seats', title: `${g.playerCount} of ${g.maxPlayers} seats taken` },
        Array.from({ length: g.maxPlayers }, (_, i) =>
          i < g.playerCount ? crest(i) : h('i', { class: 'lobby-seat' }),
        ),
        h('b', {}, `${g.playerCount}/${g.maxPlayers}`),
        h('span', { class: `lobby-stamp ${open ? '' : 'shut'}` }, label),
      ),
      ruleMarks(g.config, true),
    ),
  );
  el.addEventListener('pointerenter', () => {
    if (!el.disabled) cue('ui.hover');
  });
  el.addEventListener('click', () => {
    cue('ui.click');
    onJoin();
  });
  return el;
}
