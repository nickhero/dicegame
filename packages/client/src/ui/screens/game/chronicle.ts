import { PLAYER_COLORS, POWER_UPS, type AIActionPayload, type GameState, type PowerUpType } from '@dicewars/shared';
import type { BattleAnimationData, ChatMessageData } from '../../../controllers/GameController';
import { asTyped, withNames } from '../../names';

export interface Line {
  text: string;
  color: number;
}
export const LINE_COLOR = {
  turn: 0xffffff,
  bad: 0xff4444,
  spawn: 0xffcc00,
  pact: 0x44ddff,
  betrayal: 0xff6644,
  ended: 0x999999,
  lost: 0xff8844,
  back: 0x44ff88,
  good: 0x44cc44,
} as const;

const colorOf = (player: number): number => PLAYER_COLORS[player] ?? 0xcccccc;
const nameOf = (s: GameState, player: number, unknown = `Player ${player}`): string =>
  asTyped(s.players[player]?.name ?? unknown);
const sum = (dice: readonly number[]): number => dice.reduce((a, b) => a + b, 0);

/** `seen`: the attacked land is in sight; `from`: the land the attack comes from is. Of a fight in the fog only the outcome is known. */
export function battleLine(s: GameState, b: BattleAnimationData, seen = true, from = true): Line {
  const attacker = b.attackerPlayerIndex ?? s.territories[b.attackerId]?.owner ?? -1,
    defender = b.defenderPlayerIndex ?? s.territories[b.defenderId]?.owner ?? -1;
  const charge = b.attackerTotal - sum(b.attackerDice),
    shield = b.defenderTotal - sum(b.defenderDice);
  const rolled = seen || from;
  const notes = [charge > 0 && `⚡+${charge} Charge`, shield > 0 && `🛡️+${shield} Shield`].filter(Boolean).join(', ');
  return {
    text: `⚔️ ${nameOf(s, attacker, '?')} → ${nameOf(s, defender, '?')}${seen ? ` at T${b.defenderId}` : ' in the fog'} (${b.attackerWon ? 'won' : 'lost'}${rolled ? ` ${b.attackerTotal} vs ${b.defenderTotal}${notes ? ` [${notes}]` : ''}` : ''})`,
    color: colorOf(attacker),
  };
}

export const turnLine = (s: GameState, player: number, turn: number): Line => ({
  text: `Turn ${turn} — ${nameOf(s, player, 'Unknown')}'s turn`,
  color: LINE_COLOR.turn,
});
export const bonusLine = (s: GameState, player: number, dice: number): Line => ({
  text: `${nameOf(s, player)} received ${dice} bonus dice`,
  color: colorOf(player),
});
export const fallenLine = (s: GameState, player: number): Line => ({
  text: `💀 ${nameOf(s, player)} was eliminated!`,
  color: LINE_COLOR.bad,
});
export const spawnLine = (s: GameState, land: number, type: string): Line => ({
  text: `⚡ ${POWER_UPS[type as PowerUpType]?.label ?? type} spawned on T${land} (${nameOf(s, s.territories[land]?.owner ?? -1, 'Unknown')})`,
  color: LINE_COLOR.spawn,
});
export const pactLine = (s: GameState, a: number, b: number): Line => ({
  text: `🤝 ${nameOf(s, a)} and ${nameOf(s, b)} formed an alliance`,
  color: LINE_COLOR.pact,
});
export const pactEndLine = (s: GameState, a: number, b: number): Line => ({
  text: `📜 Alliance between ${nameOf(s, a)} and ${nameOf(s, b)} expired`,
  color: LINE_COLOR.ended,
});

export const betrayalLine = (s: GameState, traitor: number, victim: number, you = false): Line => ({
  text: `⚔️ ${you ? 'You' : nameOf(s, traitor)} betrayed ${nameOf(s, victim)}!`,
  color: LINE_COLOR.betrayal,
});

/** The server passes on chat with `<`, `>` and `&` written out; here text is always text, so they may be themselves again. */
export function chatLine(c: ChatMessageData): Line {
  const message = c.message.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return { text: asTyped(`💬 [${c.senderName}]: ${message}`), color: PLAYER_COLORS[c.playerIndex] ?? LINE_COLOR.pact };
}

/** What a computer player did, as the server tells it. Attacks tell their own story. */
export function actionLine(s: GameState, a: AIActionPayload): Line | null {
  const name = nameOf(s, a.playerIndex),
    color = colorOf(a.playerIndex),
    d = a.details;
  switch (a.actionType) {
    case 'attack':
      return null;
    case 'endTurn':
      return { text: `⏭️ ${name} ends turn`, color };
    case 'powerUp':
      return {
        text: `✨ ${name} ${typeof d.description === 'string' ? d.description : `uses ${String(d.type ?? 'power-up')}`}`,
        color,
      };
    case 'surrender':
      return { text: `🏳️ ${name} surrenders`, color: LINE_COLOR.bad };
    case 'alliance':
      return d.type === 'broken'
        ? betrayalLine(s, a.playerIndex, Number(d.targetPlayerIndex))
        : { text: `🤝 ${name} alliance action`, color: LINE_COLOR.pact };
  }
}

/** One entry of a turn that a server in instant mode has already played to its end. */
export function batchLine(s: GameState, a: AIActionPayload): Line {
  const d = a.details,
    name = nameOf(s, a.playerIndex);
  const what =
    a.actionType === 'attack' && typeof d.to === 'number'
      ? `attack on T${d.to}${typeof d.attackerWins === 'boolean' ? (d.attackerWins ? ' won' : ' lost') : ''}`
      : a.actionType === 'endTurn'
        ? `ends turn${Number(d.bonusDice) > 0 ? ` (+${Number(d.bonusDice)} dice)` : ''}`
        : a.actionType === 'powerUp' && typeof d.description === 'string'
          ? d.description
          : a.actionType;
  return { text: `⚡ ${name}: ${what}`, color: colorOf(a.playerIndex) };
}

export interface PowerUpUse {
  type: 'reinforce' | 'fortify';
  id: number;
  from?: number;
}
/** Reads the use of a power-up out of the text the shared code makes of it. */
export function powerUpIn(text: unknown): PowerUpUse | null {
  if (typeof text !== 'string') return null;
  const r = /\breinforced T(\d+)/.exec(text);
  if (r) return { type: 'reinforce', id: Number(r[1]) };
  const f = /\bfortified T(\d+) .*from T(\d+)/.exec(text);
  return f ? { type: 'fortify', id: Number(f[1]), from: Number(f[2]) } : null;
}

/** Writes the chronicle, with the names of the lands. A land in the fog has none. */
export class Chronicle {
  private readonly told = new Set<string>();
  constructor(
    private readonly names: readonly string[],
    private readonly write: (text: string, color: number) => void,
    private readonly sees: (id: number) => boolean = () => true,
  ) {}
  /** What a gift did to a land in the fog is not told: the shared code would say how many dice stand there. */
  private veiled(text: string): string {
    return text.replace(/\b(reinforced|fortified|discarded (\w+) on) T\d+.*$/, (all, how: string, gift?: string) => {
      if ([...all.matchAll(/T(\d+)/g)].some((m) => this.sees(Number(m[1])))) return all;
      const type = (gift ?? (how === 'fortified' ? 'fortify' : 'reinforce')) as PowerUpType;
      return `${gift ? 'gives up' : 'uses'} ${POWER_UPS[type]?.label ?? type} in the fog`;
    });
  }
  add(line: Line | null): void {
    if (line)
      this.write(
        withNames(
          this.veiled(line.text),
          this.names.map((name, id) => (this.sees(id) ? name : 'unseen land')),
        ),
        line.color,
      );
  }
  /** For the change of turns, which some controllers tell in words as well: nothing twice until the next `chapter`. */
  once(line: Line): void {
    if (this.told.has(line.text)) return;
    this.told.add(line.text);
    this.add(line);
  }
  chapter(): void {
    this.told.clear();
  }
}
