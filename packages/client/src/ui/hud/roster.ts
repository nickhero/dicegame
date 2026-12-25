import './roster.css';
import { areAllied, getAllies, largestContiguousGroup, PERSONALITIES, type GameState } from '@dicewars/shared';
import { button, crest, fill, h, icon } from '../kit';
import { playerCss } from '../../world/core/ramps';

export interface RosterOptions {
  onPropose?: (player: number) => void;
}
export interface RosterUpdate {
  localPlayer?: number;
  /** Seconds left of the running turn, null = no limit. */
  timer?: number | null;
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
  clock: HTMLElement;
  seen: string;
}

const stat = (name: Parameters<typeof icon>[0], value: string | number, title: string, cls = ''): HTMLElement =>
  h('span', { class: `hud-stat ${cls}`, title }, icon(name), h('b', {}, value));
const turnsLeft = (n: number): string => `${n} more ${n === 1 ? 'turn' : 'turns'}`;

/** All players at a glance: who leads, whose turn it is, who is bound to whom. */
export class Roster {
  readonly el = h('ol', { class: 'hud-roster', 'aria-label': 'Players' });
  private rows: Row[] = [];
  constructor(private readonly o: RosterOptions = {}) {}

  private build(count: number): void {
    this.rows = Array.from({ length: count }, (_, i) => {
      const name = h('span', { class: 'hud-name' }),
        kind = h('span', { class: 'hud-kind' }),
        stats = h('div', { class: 'hud-stats' }),
        side = h('div', { class: 'hud-side' }),
        pacts = h('div', { class: 'hud-pacts dw-pass' }),
        share = h('i', { class: 'hud-share' }),
        clock = h('span', { class: 'hud-clock' });
      const el = h(
        'li',
        {
          class: 'hud-row',
          style: {
            '--tone': playerCss(i, 4),
            '--tone-dark': playerCss(i, 1),
            '--tone-deep': playerCss(i, 2),
            '--tone-light': playerCss(i, 6),
          },
        },
        crest(i, { scale: 2 }),
        h('div', { class: 'hud-who' }, h('div', { class: 'hud-line' }, name, kind), stats, clock),
        side,
        share,
        pacts,
      );
      return { el, name, kind, stats, side, pacts, share, clock, seen: '' };
    });
    fill(
      this.el,
      this.rows.map((r) => r.el),
    );
  }

  update(state: GameState, { localPlayer, timer = null, offline, pactTurns = true }: RosterUpdate = {}): void {
    if (this.rows.length !== state.players.length) this.build(state.players.length);
    this.rows.forEach((row, i) => {
      const p = state.players[i],
        realm = realmOf(state, i),
        current = i === state.currentPlayerIndex && state.winner === null,
        you = i === localPlayer,
        off = !!offline?.has(i);
      const pacts = state.allianceState?.alliances.filter((a) => a.player1 === i || a.player2 === i) ?? [],
        propose = !!this.o.onPropose && canPropose(state, localPlayer, i);
      const clock = current && timer !== null ? `${timer}` : '';
      if (row.clock.textContent !== clock) {
        row.clock.textContent = clock;
        row.clock.classList.toggle('late', timer !== null && timer <= 10);
      }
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
      row.el.title = `${p.name}${kind ? ` (${kind})` : ''}${p.isAlive ? `: ${realm.lands} lands, ${realm.dice} dice, largest connected realm ${realm.largest}` : ' has fallen'}`;
      row.share.style.setProperty('--share', String(realm.lands / Math.max(1, state.territories.length)));
      if (!p.isAlive) fill(row.stats, stat('skull', 'Fallen', `${p.name} is out of the match`));
      else
        fill(
          row.stats,
          stat('flag', realm.lands, `${realm.lands} lands`),
          h(
            'span',
            {
              class: 'hud-stat',
              title: `${realm.dice} dice on the board${realm.reserve ? `, ${realm.reserve} in reserve` : ''}`,
            },
            icon('die'),
            h('b', {}, realm.dice),
            realm.reserve > 0 && h('b', { class: 'reserve' }, `+${realm.reserve}`),
          ),
          stat('link', realm.largest, `Largest connected realm: ${realm.largest} new dice each turn`, 'realm'),
          off && stat('offline', '', `${p.name} has lost the connection`, 'off'),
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
