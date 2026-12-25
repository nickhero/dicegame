import { rampCss, type RampName } from '../../world/core/ramps';
import { icon, type IconName } from './icons';

const EMOJI: Record<string, IconName> = {
  '⚔': 'swords',
  '🗡': 'sword',
  '🛡': 'shield',
  '⚡': 'charge',
  '🏰': 'fortify',
  '🔄': 'reinforce',
  '🤝': 'alliance',
  '📜': 'scroll',
  '📨': 'scroll',
  '💔': 'betrayal',
  '↩': 'undo',
  '💬': 'chat',
  '🔌': 'link',
  '📡': 'offline',
  '🏆': 'trophy',
  '👑': 'crown',
  '💀': 'skull',
  '☠': 'skull',
  '🔥': 'fire',
  '💎': 'gem',
  '🪨': 'rock',
  '🌍': 'globe',
  '🌎': 'globe',
  '🌏': 'globe',
  '🌐': 'globe',
  '🏠': 'castle',
  '🐕': 'dog',
  '🐶': 'dog',
  '☮': 'dove',
  '🕊': 'dove',
  '👁': 'eye',
  '👀': 'eye',
  '🌫': 'fog',
  '☁': 'fog',
  '🤖': 'robot',
  '👤': 'user',
  '👥': 'users',
  '🏳': 'surrender',
  '🚩': 'flag',
  '🏁': 'flag',
  '⏳': 'hourglass',
  '⌛': 'hourglass',
  '⏱': 'hourglass',
  '⏭': 'end-turn',
  '⏩': 'end-turn',
  '⏸': 'pause',
  '▶': 'play',
  '🎲': 'die',
  '✨': 'star',
  '⭐': 'star',
  '🌟': 'star',
  '🎉': 'star',
  '🔒': 'lock',
  '⚙': 'settings',
  '📋': 'copy',
  '🗑': 'trash',
  '🎬': 'replay',
  '🔁': 'replay',
  '📊': 'medal',
  '🏅': 'medal',
  '🥇': 'medal',
  '🎖': 'medal',
  '✓': 'check',
  '✔': 'check',
  '✅': 'check',
  '✕': 'close',
  '✖': 'close',
  '✗': 'close',
  '❌': 'close',
  '➕': 'plus',
  '➖': 'minus',
  '⚠': 'warning',
  ℹ: 'info',
  '❓': 'help',
  '🔗': 'link',
  '🔇': 'mute',
  '🔊': 'sound',
  '🔉': 'sound',
  '🎵': 'music',
  '🎶': 'music',
  '❤': 'heart',
  '♥': 'heart',
  '🗺': 'map',
  '🌱': 'seed',
  '→': 'right',
  '←': 'left',
  '◀': 'left',
};
/** The colours things have by nature; everything else takes the colour of the text. */
const NATURE: Partial<Record<IconName, readonly [RampName, number]>> = {
  crown: ['gold', 5],
  trophy: ['gold', 5],
  medal: ['gold', 5],
  star: ['gold', 5],
  charge: ['gold', 5],
  fire: ['ember', 4],
  gem: ['crystal', 4],
  shield: ['crystal', 3],
  heart: ['ember', 3],
  betrayal: ['ember', 3],
  skull: ['bone', 5],
  scroll: ['bone', 4],
  dove: ['bone', 6],
  dog: ['wood', 5],
  rock: ['rock', 5],
  castle: ['wall', 5],
  fortify: ['wall', 5],
  globe: ['water', 5],
  alliance: ['crystal', 4],
  swords: ['iron', 6],
  sword: ['iron', 6],
  reinforce: ['oak', 5],
  seed: ['oak', 5],
  robot: ['iron', 5],
  lock: ['iron', 4],
  link: ['iron', 5],
};
const PICTOGRAM =
  /([→←↩✓✕✗]|(?![©®™#*\d])\p{Extended_Pictographic})(?:[\uFE0E\uFE0F\u20E3\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic}?)*/gu;

/** An icon in the colour the thing has by nature. */
export const naturalIcon = (name: IconName, scale?: number): HTMLElement => {
  const n = NATURE[name];
  return icon(name, { scale, color: n && rampCss(...n) });
};
/** The icon for an emoji, or null. */
export const emojiIcon = (emoji: string): IconName | null => EMOJI[emoji.replace(/[\uFE0E\uFE0F\u200D]/g, '')] ?? null;

/** Text as it comes from the shared code: emoji become pixel icons, unknown ones are left out. */
export function rich(text: string): Node {
  const parts = text.split(PICTOGRAM);
  if (parts.length === 1) return document.createTextNode(text);
  const out = document.createDocumentFragment();
  let dropped = false;
  parts.forEach((part, i) => {
    if (i % 2) {
      const name = EMOJI[part];
      dropped = !name;
      if (name) out.append(naturalIcon(name));
      return;
    }
    const s = dropped ? part.replace(/^\s+/, i === 2 && !parts[0] ? '' : ' ') : part;
    if (s) out.append(s);
  });
  return out;
}
