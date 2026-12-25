import type { Audio, Cue } from '../../world/contract';

let audio: Audio | null = null;
export const setKitAudio = (a: Audio): void => {
  audio = a;
};
export const cue = (name: Cue): void => audio?.play(name);
