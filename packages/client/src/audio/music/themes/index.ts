import type { MoodName, SoundScene } from '../../../world/contract';
import type { Theme } from '../theme';
import { BOARD } from './board';
import { DEFEAT, VICTORY } from './ends';
import { LOBBY } from './lobby';
import { SETUP } from './setup';
import { TITLE } from './title';

export const themeFor = (scene: SoundScene, mood: MoodName): Theme =>
  scene === 'board'
    ? BOARD[mood]
    : { title: TITLE, setup: SETUP, lobby: LOBBY, victory: VICTORY, defeat: DEFEAT }[scene];
export const THEMES: readonly Theme[] = [TITLE, SETUP, LOBBY, ...Object.values(BOARD), VICTORY, DEFEAT];
