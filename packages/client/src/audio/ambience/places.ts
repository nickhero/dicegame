import type { MoodName, SoundScene } from '../../world/contract';
import type { Bed, Struck } from '../synth/catalog';

export interface Happening {
  of: Struck;
  /** Seconds between two of them. */ every: readonly [number, number];
  gain: number;
}
/** What can be heard at a place when no music plays. */
export interface Place {
  beds: Partial<Record<Bed, number>>;
  happenings: readonly Happening[];
}

const BOARD: Record<MoodName, Place> = {
  day: {
    beds: { seaBed: 0.62, windBed: 0.28 },
    happenings: [
      { of: 'gull', every: [13, 38], gain: 0.34 },
      { of: 'songbird', every: [18, 45], gain: 0.2 },
    ],
  },
  golden: {
    beds: { seaBed: 0.6, windBed: 0.18 },
    happenings: [
      { of: 'gull', every: [25, 60], gain: 0.24 },
      { of: 'songbird', every: [12, 30], gain: 0.22 },
    ],
  },
  dusk: {
    beds: { seaBed: 0.55, windBed: 0.26, cricketBed: 0.18 },
    happenings: [
      { of: 'owl', every: [30, 70], gain: 0.26 },
      { of: 'songbird', every: [30, 70], gain: 0.12 },
    ],
  },
  night: {
    beds: { seaBed: 0.45, windBed: 0.16, cricketBed: 0.42 },
    happenings: [{ of: 'owl', every: [16, 45], gain: 0.34 }],
  },
  dawn: {
    beds: { seaBed: 0.52, windBed: 0.14, cricketBed: 0.08 },
    happenings: [
      { of: 'songbird', every: [3, 11], gain: 0.3 },
      { of: 'gull', every: [25, 60], gain: 0.22 },
    ],
  },
  storm: {
    beds: { seaBed: 0.62, windBed: 0.66, rainBed: 0.46 },
    happenings: [{ of: 'farThunder', every: [9, 27], gain: 0.62 }],
  },
};
const SCENES: Record<Exclude<SoundScene, 'board'>, Place> = {
  title: {
    beds: { seaBed: 0.72, windBed: 0.26 },
    happenings: [
      { of: 'gull', every: [15, 40], gain: 0.28 },
      { of: 'creak', every: [12, 30], gain: 0.2 },
    ],
  },
  setup: {
    beds: { seaBed: 0.34, fireBed: 0.22 },
    happenings: [
      { of: 'creak', every: [14, 35], gain: 0.2 },
      { of: 'paper', every: [16, 40], gain: 0.12 },
    ],
  },
  lobby: {
    beds: { crowdBed: 0.6, fireBed: 0.34, seaBed: 0.14 },
    happenings: [
      { of: 'clink', every: [4, 13], gain: 0.22 },
      { of: 'creak', every: [10, 26], gain: 0.22 },
      { of: 'knock', every: [8, 22], gain: 0.12 },
    ],
  },
  victory: {
    beds: { fireBed: 0.46, crowdBed: 0.3, seaBed: 0.2 },
    happenings: [{ of: 'clink', every: [5, 14], gain: 0.18 }],
  },
  defeat: {
    beds: { windBed: 0.62, seaBed: 0.55, rainBed: 0.12 },
    happenings: [
      { of: 'creak', every: [12, 28], gain: 0.22 },
      { of: 'gull', every: [22, 50], gain: 0.14 },
    ],
  },
};
export const placeFor = (scene: SoundScene, mood: MoodName): Place => (scene === 'board' ? BOARD[mood] : SCENES[scene]);
export const soundsOf = (p: Place): string[] => [...Object.keys(p.beds), ...p.happenings.map((h) => h.of)];
