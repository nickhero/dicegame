import './roster.css';
import { areAllied, getAllies, largestContiguousGroup, PERSONALITIES, type GameState } from '@dicewars/shared';
import { button, crest, fill, h, icon } from '../kit';
import { tones } from './tones';

export interface RosterOptions {
  onPropose?: (player: number) => void;
}
export interface RosterUpdate {
  localPlayer?: number;
  /** Who has lost the connection. */
  offline?: ReadonlySet<number>;
  /** Online the server does not tell how long a pact still lasts. */
  pactTurns?: boolean;
}

/** What a player has, as numbers. */
export interface Realm {
  lands: number;
  dice: number;
  largest: number;
  reserve: number;
}

export function realmOf(state: GameState, player: number): Realm {
  const own = state.territories.filter((t) => t.owner === player);
  return {
    lands: own.length,
    dice: own.reduce((n, t) => n + t.dice, 0),
    largest: largestContiguousGroup(
      own.map((t) => t.id),
      state.adjacency,
    ),
    reserve: state.players[player]?.reserveDice ?? 0,
  };
}

/** May the local player offer this one a pact? */
export function canPropose(state: GameState, local: number | undefined, player: number): boolean {
  if (
    !state.allianceState ||
    local === undefined ||
    player === local ||
    !state.players[local]?.isAlive ||
    !state.players[player]?.isAlive
  )
    return false;
  if (state.players.length > 2 && state.players.filter((p) => p.isAlive).length <= 2) return false;
  return !areAllied(state.allianceState, local, player);
}

interface Row {
  el: HTMLElement;
  name: HTMLElement;
  kind: HTMLElement;
  stats: HTMLElement;
  side: HTMLElement;
  pacts: HTMLElement;
  share: HTMLElement;
  seen: string;
}

const stat = (value: string | number, title: string, cls = ''): HTMLElement =>
  h('span', { class: `hud-stat ${cls}`, title }, h('b', {}, value));
const turnsLeft = (n: number): string => `${n} more ${n === 1 ? 'turn' : 'turns'}`;

/** All players in one table: who leads, whose turn it is, who is bound to whom. The bar above it shares out the land. */
export class Roster {
  private readonly bar = h('div', { class: 'hud-shares', 'aria-hidden': 'true' });
  private readonly list = h('ol', { 'aria-label': 'Players' });
  readonly el = h(
    'div',
    { class: 'hud-roster' },
    this.bar,
    h(
      'div',
      { class: 'hud-heads', 'aria-hidden': 'true' },
      h('span', {}, 'Ruler'),
      h('span', { title: 'Lands' }, 'Lands'),
      h('span', { title: 'Dice on the board' }, 'Dice'),
      h('span', { title: 'Largest connected group: that many new dice each turn' }, 'Group'),
    ),
    this.list,
  );
  private rows: Row[] = [];
  constructor(private readonly o: RosterOptions = {}) {}

  private build(count: number): void {
    this.rows = Array.from({ length: count }, (_, i) => {
      const name = h('span', { class: 'hud-name' }),
        kind = h('span', { class: 'hud-kind' }),
        stats = h('div', { class: 'hud-stats' }),
        side = h('div', { class: 'hud-side' }),
        pacts = h('div', { class: 'hud-pacts dw-pass' }),
        share = h('i', {}),
        el = h(
          'li',
          { class: 'hud-row' },
          crest(i),
          h('div', { class: 'hud-who' }, h('div', { class: 'hud-line' }, name, kind)),
          side,
          stats,
          pacts,
        );
      tones(el, i);
      tones(share, i);
      return { el, name, kind, stats, side, pacts, share, seen: '' };
    });
    fill(
      this.list,
      this.rows.map((r) => r.el),
    );
    fill(
      this.bar,
      this.rows.map((r) => r.share),
    );
  }

  update(state: GameState, { localPlayer, offline, pactTurns = true }: RosterUpdate = {}): void {
    if (this.rows.length !== state.players.length) this.build(state.players.length);
    this.rows.forEach((row, i) => {
      const p = state.players[i],
        realm = realmOf(state, i),
        current = i === state.currentPlayerIndex && state.winner === null,
        you = i === localPlayer,
        off = !!offline?.has(i);
      const pacts = state.allianceState?.alliances.filter((a) => a.player1 === i || a.player2 === i) ?? [],
        propose = !!this.o.onPropose && canPropose(state, localPlayer, i);
      const seen = JSON.stringify([
        p.name,
        p.isAlive,
        p.isHuman,
        p.personality,
        realm,
        current,
        you,
        off,
        propose,
        pacts,
        pactTurns,
      ]);
      if (seen === row.seen) return;
      row.seen = seen;

      row.el.classList.toggle('current', current);
      row.el.classList.toggle('fallen', !p.isAlive);
      row.el.classList.toggle('you', you);
      row.el.classList.toggle('offline', off);
      if (current) row.el.setAttribute('aria-current', 'true');
      else row.el.removeAttribute('aria-current');
      const kind = you ? 'You' : !p.isHuman && p.personality ? PERSONALITIES[p.personality].label : '';
      row.name.textContent = p.name;
      row.kind.textContent = kind;
      row.el.title = `${p.name}${kind ? ` (${kind})` : ''}${p.isAlive ? `: ${realm.lands} lands, ${realm.dice} dice, largest connected group ${realm.largest}` : ' has fallen'}`;
      row.share.style.flexGrow = String(realm.lands);
      if (!p.isAlive) fill(row.stats, stat('Fallen', `${p.name} is out of the match`, 'out'));
      else
        fill(
          row.stats,
          stat(realm.lands, `${realm.lands} lands`),
          h(
            'span',
            {
              class: 'hud-stat',
              title: `${realm.dice} dice on the board${realm.reserve ? `, ${realm.reserve} in reserve` : ''}`,
            },
            h('b', {}, realm.dice),
            realm.reserve > 0 && h('b', { class: 'reserve' }, `+${realm.reserve}`),
          ),
          stat(realm.largest, `Largest connected group: ${realm.largest} new dice each turn`, 'realm'),
        );
      fill(
        row.pacts,
        p.isAlive &&
          pacts.map((a) => {
            const other = a.player1 === i ? a.player2 : a.player1,
              ally = other === localPlayer ? 'you' : (state.players[other]?.name ?? '?');
            return h(
              'span',
              {
                class: `hud-pact ${other === localPlayer ? 'mine' : ''}`,
                title: `Pact with ${ally}${pactTurns ? `, ${turnsLeft(a.duration)}` : ''}`,
              },
              icon('alliance'),
              crest(other),
              pactTurns && h('b', {}, a.duration),
            );
          }),
      );
      fill(
        row.side,
        off && h('span', { title: `${p.name} has lost the connection` }, icon('offline', { class: 'off' })),
        propose &&
          button('', {
            icon: 'alliance',
            title: `Offer ${p.name} a pact`,
            class: 'hud-propose',
            onClick: () => this.o.onPropose?.(i),
          }),
      );
    });
  }
}

/** The allies of a player, for the picture of the board. */
export const alliedLands = (state: GameState, player: number): number[] => {
  if (!state.allianceState) return [];
  const allies = getAllies(state.allianceState, player);
  return state.territories.filter((t) => allies.includes(t.owner)).map((t) => t.id);
};
