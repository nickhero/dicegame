/**
 * The building blocks of every screen. Screens never style their own buttons, fields or panels: what is missing here
 * is added here. `/?dev=kit` shows everything in every state.
 */
import './base.css';
import './controls.css';
import './windows.css';
import { installCursor } from './cursor';
import { installFrames } from './frames';
import { layer } from './dialog';
import { installTips } from './tooltip';

export { h, put, fill, type Child } from './dom';
export { icon, ICONS, type IconName } from './icons';
export { SIGILS, SIGIL_NAMES } from './sigils';
export { setKitAudio, cue } from './sound';
export {
  arrowKeys,
  button,
  choice,
  emptyState,
  keycap,
  panel,
  select,
  slider,
  spinner,
  stat,
  tabs,
  textField,
  toggle,
  tumblingDie,
  type ButtonOptions,
  type Control,
  type TextOptions,
} from './controls';
export { crest, dieFace } from './figures';
export { pixelSize, scrollHint, watchSize } from './size';
export { emojiIcon, naturalIcon, rich } from './rich';
export {
  closeAllDialogs,
  closeTopDialog,
  confirm,
  dialog,
  dismissElement,
  isDialogOpen,
  toast,
  type Dialog,
  type DialogOptions,
} from './dialog';

installFrames();
installCursor();
installTips(layer());
