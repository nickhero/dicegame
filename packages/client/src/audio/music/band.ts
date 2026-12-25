import type { Struck, Tuned } from '../synth/catalog';

export interface Seat {
  gain: number;
  /** Place in the room, -1 left .. 1 right, and share that goes into the hall. */
  pan: number;
  hall: number;
  /** For held notes: seconds until full, and seconds until gone. Plucked strings are damped with `release` too. */
  attack?: number;
  release?: number;
  /** How much louder it plays when it has the tune. */
  solo?: number;
}
/** Where everyone sits and how loud they are. */
export const SEATS: Partial<Record<Tuned | Struck, Seat>> = {
  lute: { gain: 0.5, pan: -0.22, hall: 0.2, release: 0.5 },
  harp: { gain: 0.42, pan: 0.26, hall: 0.3, release: 0.9 },
  theorbo: { gain: 0.54, pan: 0.04, hall: 0.1, release: 0.4 },
  dulcimer: { gain: 0.46, pan: 0.34, hall: 0.24, release: 0.7 },
  glass: { gain: 0.44, pan: -0.36, hall: 0.5, release: 1.5 },
  bell: { gain: 0.4, pan: 0.1, hall: 0.5, release: 3 },
  strings: { gain: 0.18, pan: -0.22, hall: 0.34, attack: 0.2, release: 0.45, solo: 2 },
  cello: { gain: 0.3, pan: 0.12, hall: 0.3, attack: 0.09, release: 0.3 },
  choir: { gain: 0.16, pan: 0, hall: 0.5, attack: 0.4, release: 0.8, solo: 1.9 },
  drone: { gain: 0.12, pan: -0.15, hall: 0.16, attack: 0.12, release: 0.3 },
  horn: { gain: 0.32, pan: 0.16, hall: 0.46, attack: 0.012, release: 0.22 },
  whistle: { gain: 0.31, pan: -0.12, hall: 0.36, attack: 0.008, release: 0.12 },
  dum: { gain: 0.6, pan: 0.06, hall: 0.14 },
  tak: { gain: 1, pan: 0.12, hall: 0.14 },
  war: { gain: 0.6, pan: 0, hall: 0.3 },
  heart: { gain: 0.4, pan: 0, hall: 0.05 },
  shaker: { gain: 0.6, pan: 0.42, hall: 0.12 },
  jingle: { gain: 0.55, pan: -0.42, hall: 0.18 },
  clap: { gain: 0.6, pan: -0.2, hall: 0.26 },
  tick: { gain: 0.7, pan: 0.3, hall: 0.18 },
  gong: { gain: 0.5, pan: 0, hall: 0.4 },
};
export const seatOf = (name: Tuned | Struck): Seat => SEATS[name] ?? { gain: 0.4, pan: 0, hall: 0.2 };
