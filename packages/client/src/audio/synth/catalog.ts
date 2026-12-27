/** Every sound by its name. Notes are asked for as `lute:60`, takes of the same thing as `die:2`, echoes as `hall:48000` with the rate they are needed in, all others by name alone. */
import { finished, type Making, type Sample } from './dsp';
import * as pluck from './pluck';
import * as sustain from './sustain';
import * as drums from './drums';
import * as foley from './foley';
import * as nature from './nature';
import * as rooms from './rooms';

/** How often a note is really made; the ones between are played faster or slower. */
const every = (from: number, to: number, step: number): number[] => {
  const zones: number[] = [];
  for (let m = from; m <= to; m += step) zones.push(m);
  return zones;
};
const NOTES = {
  lute: { make: pluck.lute, zones: every(45, 81, 3) },
  harp: { make: pluck.harp, zones: every(38, 90, 4) },
  theorbo: { make: pluck.theorbo, zones: every(29, 57, 4) },
  dulcimer: { make: pluck.dulcimer, zones: every(50, 86, 3) },
  glass: { make: pluck.glass, zones: every(62, 98, 4) },
  bell: { make: pluck.bell, zones: every(50, 74, 6) },
  strings: { make: sustain.strings, zones: every(36, 81, 5) },
  cello: { make: sustain.cello, zones: every(38, 73, 5) },
  choir: { make: sustain.choir, zones: every(43, 78, 5) },
  drone: { make: sustain.drone, zones: every(38, 62, 6) },
  horn: { make: sustain.horn, zones: every(43, 79, 3) },
  whistle: { make: sustain.whistle, zones: every(65, 92, 3) },
} as const;
const TAKES = {
  dum: [drums.dum, 3],
  tak: [drums.tak, 3],
  war: [drums.war, 3],
  heart: [drums.heart, 2],
  shaker: [drums.shaker, 3],
  jingle: [drums.jingle, 2],
  clap: [drums.clap, 2],
  gong: [drums.gong, 1],
  tick: [foley.tick, 3],
  knock: [foley.knock, 3],
  latch: [foley.latch, 2],
  hardDie: [(n: number) => foley.die(n, true), 5],
  softDie: [(n: number) => foley.die(n, false), 4],
  rattle: [foley.rattle, 2],
  shatter: [foley.shatter, 3],
  steel: [foley.steel, 3],
  thud: [foley.thud, 2],
  snap: [foley.snap, 2],
  whoosh: [foley.whoosh, 3],
  cloth: [foley.cloth, 2],
  paper: [foley.paper, 3],
  quill: [foley.quill, 4],
  rise: [foley.rise, 1],
  masonry: [foley.masonry, 2],
  sparks: [foley.sparks, 1],
  clink: [foley.clink, 3],
  creak: [foley.creak, 2],
  thunder: [nature.thunder, 2],
  farThunder: [nature.farThunder, 2],
  gull: [nature.gull, 3],
  owl: [nature.owl, 2],
  songbird: [nature.songbird, 4],
} as const;
const SINGLE = {
  seaBed: nature.seaBed,
  windBed: nature.windBed,
  rainBed: nature.rainBed,
  cricketBed: nature.cricketBed,
  fireBed: nature.fireBed,
  crowdBed: nature.crowdBed,
} as const;
const ECHOES = { hall: rooms.hall, room: rooms.room } as const;

export type Tuned = keyof typeof NOTES;
export type Struck = keyof typeof TAKES;
export type Bed = keyof typeof SINGLE;

export const zonesOf = (name: Tuned): readonly number[] => NOTES[name].zones;
export const takesOf = (name: Struck): number => TAKES[name][1];
/** All samples a tuned or struck thing consists of. */
export const partsOf = (name: string): string[] =>
  name in NOTES
    ? zonesOf(name as Tuned).map((z) => `${name}:${z}`)
    : name in TAKES
      ? Array.from({ length: takesOf(name as Struck) }, (_, i) => `${name}:${i}`)
      : [name];
export const ALL: readonly string[] = [
  ...Object.keys(NOTES),
  ...Object.keys(TAKES),
  ...Object.keys(SINGLE),
  ...Object.keys(ECHOES),
];

/** Makes a sound in small steps; `render` makes it at once. */
export function making(id: string): Making {
  const [name, n] = id.split(':');
  if (name in NOTES) return NOTES[name as Tuned].make(Number(n));
  if (name in TAKES) return TAKES[name as Struck][0](Number(n));
  if (name in ECHOES) return ECHOES[name as keyof typeof ECHOES](n ? Number(n) : undefined);
  return SINGLE[name as keyof typeof SINGLE]();
}
export const render = (id: string): Sample => finished(making(id));
