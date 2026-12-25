import type { MoodName } from '../contract';

export type Rgb = [number, number, number];

/** One light of the day. Tints and gain are factors around 1; haze, sea, cloud and glint are colours. */
export interface Mood {
  /** Where the light comes from: compass direction and height, in degrees. The viewer stands at about 163. */
  sunYaw: number;
  sunHeight: number;
  sunPower: number;
  skyPower: number;
  sunTint: Rgb;
  shadeTint: Rgb;
  /** Mist far out: its colour, its colour towards the light, and how thick it is. */
  haze: Rgb;
  hazeSun: Rgb;
  hazeAmount: number;
  gain: Rgb;
  lift: Rgb;
  /** Colour pushed into the dark and the bright parts of the finished picture, around 0. */
  toneLow: Rgb;
  toneHigh: Rgb;
  ink: Rgb;
  saturation: number;
  contrast: number;
  vignette: number;
  bloom: number;
  cloudShade: number;
  wind: number;
  /** How bright lanterns, windows and fires burn, 0..1. */
  lamps: number;
  /** Water from the open deep to the foam, eight steps. */
  sea: Rgb[];
  /** Colour of the light lying on the water, the direction of its road, how strong it is. */
  glint: Rgb;
  roadYaw: number;
  road: number;
  /** Height of the swell in units, and how much of it breaks (0..1). */
  swell: number;
  whitecaps: number;
  /** Clouds at the rim: how many, and their colours in light and in shade. */
  clouds: number;
  cloudLit: Rgb;
  cloudDark: Rgb;
  rain: number;
  mist: number;
  rays: number;
  stars: number;
  caustics: number;
  /** Things in the air: pollen and petals, leaves, fireflies, each 0..1. */
  petals: number;
  leaves: number;
  fireflies: number;
}

export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const sea = (...steps: string[]): Rgb[] => steps.map(rgb);

export const MOODS: Record<MoodName, Mood> = {
  // rose light over milky mint water
  dawn: {
    sunYaw: 92,
    sunHeight: 24,
    sunPower: 0.6,
    skyPower: 0.33,
    sunTint: [1.17, 0.98, 0.88],
    shadeTint: [0.84, 0.86, 1.16],
    haze: rgb('#c9a6c9'),
    hazeSun: rgb('#ffd2b0'),
    hazeAmount: 0.85,
    gain: [1.02, 0.99, 1],
    lift: [0.012, 0.004, 0.022],
    toneLow: [0.0, 0.0, 0.03],
    toneHigh: [0.03, 0.0, -0.01],
    ink: [0.42, 0.32, 0.52],
    saturation: 1.06,
    contrast: 1.0,
    vignette: 0.14,
    bloom: 0.75,
    cloudShade: 0.22,
    wind: 0.22,
    lamps: 0.35,
    sea: sea('#2f4a8c', '#3d62a3', '#5082b6', '#6aa3bf', '#8cc1c2', '#b9d9c6', '#f0e2c8', '#fff8ec'),
    glint: rgb('#ffd9b0'),
    roadYaw: 62,
    road: 0.8,
    swell: 0.035,
    whitecaps: 0,
    clouds: 0.75,
    cloudLit: rgb('#fff0de'),
    cloudDark: rgb('#a98fc4'),
    rain: 0,
    mist: 0.75,
    rays: 0.7,
    stars: 0.12,
    caustics: 0.5,
    petals: 0.7,
    leaves: 0,
    fireflies: 0,
  },
  // turquoise shallows, ultramarine deep, white light
  day: {
    sunYaw: 130,
    sunHeight: 52,
    sunPower: 0.59,
    skyPower: 0.33,
    sunTint: [1.06, 1.02, 0.93],
    shadeTint: [0.82, 0.9, 1.14],
    haze: rgb('#8fd0e6'),
    hazeSun: rgb('#e6f7ea'),
    hazeAmount: 0.7,
    gain: [1, 1, 1],
    lift: [0, 0, 0],
    toneLow: [-0.01, 0.0, 0.03],
    toneHigh: [0.02, 0.012, -0.012],
    ink: [0.34, 0.3, 0.48],
    saturation: 1.1,
    contrast: 1.03,
    vignette: 0.1,
    bloom: 0.6,
    cloudShade: 0.4,
    wind: 0.4,
    lamps: 0,
    sea: sea('#0f3f96', '#1157ae', '#1272c0', '#1691c9', '#2cb4ca', '#62d2c4', '#aeecd0', '#f8fff2'),
    glint: rgb('#fffbe0'),
    roadYaw: 128,
    road: 0.7,
    swell: 0.045,
    whitecaps: 0,
    clouds: 0.8,
    cloudLit: rgb('#ffffff'),
    cloudDark: rgb('#7fa8dc'),
    rain: 0,
    mist: 0,
    rays: 0,
    stars: 0,
    caustics: 1,
    petals: 0.8,
    leaves: 0,
    fireflies: 0,
  },
  // orange light against blue-violet shade
  golden: {
    sunYaw: 236,
    sunHeight: 27,
    sunPower: 0.7,
    skyPower: 0.31,
    sunTint: [1.17, 1.0, 0.82],
    shadeTint: [0.8, 0.76, 1.16],
    haze: rgb('#d98a7c'),
    hazeSun: rgb('#ffcf73'),
    hazeAmount: 0.8,
    gain: [1.02, 0.99, 0.96],
    lift: [0.01, 0, 0.018],
    toneLow: [0.0, -0.008, 0.04],
    toneHigh: [0.04, 0.012, -0.03],
    ink: [0.4, 0.26, 0.46],
    saturation: 1.12,
    contrast: 1.05,
    vignette: 0.16,
    bloom: 0.85,
    cloudShade: 0.35,
    wind: 0.35,
    lamps: 0.3,
    sea: sea('#20367c', '#26508f', '#2f6f9c', '#45909f', '#74ad9c', '#b4c795', '#f3d68e', '#fff3c9'),
    glint: rgb('#ffd069'),
    roadYaw: 292,
    road: 1,
    swell: 0.04,
    whitecaps: 0,
    clouds: 0.8,
    cloudLit: rgb('#ffe3a3'),
    cloudDark: rgb('#a3648f'),
    rain: 0,
    mist: 0.12,
    rays: 1,
    stars: 0,
    caustics: 0.5,
    petals: 0.35,
    leaves: 0.8,
    fireflies: 0,
  },
  // magenta sky, the first lanterns
  dusk: {
    sunYaw: 247,
    sunHeight: 17,
    sunPower: 0.57,
    skyPower: 0.33,
    sunTint: [1.2, 0.9, 0.88],
    shadeTint: [0.74, 0.72, 1.18],
    haze: rgb('#7a4a94'),
    hazeSun: rgb('#ff8f7a'),
    hazeAmount: 0.85,
    gain: [1, 0.95, 1.03],
    lift: [0.014, 0, 0.035],
    toneLow: [0.004, -0.012, 0.045],
    toneHigh: [0.03, -0.01, 0.0],
    ink: [0.36, 0.24, 0.5],
    saturation: 1.1,
    contrast: 1.04,
    vignette: 0.2,
    bloom: 1,
    cloudShade: 0.28,
    wind: 0.28,
    lamps: 0.85,
    sea: sea('#241a63', '#33257c', '#4a3594', '#6c4aa3', '#9660a8', '#c97ca4', '#f7ab98', '#ffe6cb'),
    glint: rgb('#ff9f7a'),
    roadYaw: 296,
    road: 0.9,
    swell: 0.035,
    whitecaps: 0,
    clouds: 0.7,
    cloudLit: rgb('#ffa48c'),
    cloudDark: rgb('#5a3a8c'),
    rain: 0,
    mist: 0.2,
    rays: 0.25,
    stars: 0.35,
    caustics: 0.15,
    petals: 0.1,
    leaves: 0.3,
    fireflies: 0.6,
  },
  // moon road, warm windows
  night: {
    sunYaw: 98,
    sunHeight: 42,
    sunPower: 0.48,
    skyPower: 0.31,
    sunTint: [0.86, 0.95, 1.18],
    shadeTint: [0.7, 0.72, 1.16],
    haze: rgb('#16235c'),
    hazeSun: rgb('#4f7ab8'),
    hazeAmount: 0.8,
    gain: [0.98, 1, 1.05],
    lift: [0, 0.002, 0.022],
    toneLow: [-0.004, 0, 0.03],
    toneHigh: [0.0, 0.01, 0.02],
    ink: [0.3, 0.3, 0.52],
    saturation: 1.08,
    contrast: 1.05,
    vignette: 0.22,
    bloom: 1.1,
    cloudShade: 0.25,
    wind: 0.22,
    lamps: 1,
    sea: sea('#070f38', '#0a1a4d', '#0e2963', '#14407c', '#1f5f96', '#3b88ae', '#7bbcc9', '#dcf6f1'),
    glint: rgb('#d6efff'),
    roadYaw: 44,
    road: 1,
    swell: 0.035,
    whitecaps: 0,
    clouds: 0.55,
    cloudLit: rgb('#7f9fd6'),
    cloudDark: rgb('#1c2559'),
    rain: 0,
    mist: 0.18,
    rays: 0,
    stars: 1,
    caustics: 0.1,
    petals: 0,
    leaves: 0,
    fireflies: 1,
  },
  // steel green, torn white
  storm: {
    sunYaw: 150,
    sunHeight: 56,
    sunPower: 0.32,
    skyPower: 0.34,
    sunTint: [0.9, 0.98, 1.06],
    shadeTint: [0.7, 0.78, 1.06],
    haze: rgb('#4a5f78'),
    hazeSun: rgb('#7f98a0'),
    hazeAmount: 0.95,
    gain: [0.97, 1, 1.03],
    lift: [0, 0.003, 0.012],
    toneLow: [-0.008, 0, 0.022],
    toneHigh: [0.0, 0.01, 0.0],
    ink: [0.3, 0.3, 0.44],
    saturation: 0.98,
    contrast: 1.07,
    vignette: 0.24,
    bloom: 0.95,
    cloudShade: 0.45,
    wind: 1,
    lamps: 0.8,
    sea: sea('#0f2440', '#15344f', '#1d485f', '#27606f', '#397e80', '#5fa294', '#9fcab8', '#eefaf0'),
    glint: rgb('#cfe6e0'),
    roadYaw: 150,
    road: 0.12,
    swell: 0.11,
    whitecaps: 1,
    clouds: 1.15,
    cloudLit: rgb('#8b9bb0'),
    cloudDark: rgb('#2c3a55'),
    rain: 1,
    mist: 0.3,
    rays: 0,
    stars: 0,
    caustics: 0,
    petals: 0,
    leaves: 0.3,
    fireflies: 0,
  },
};

/** The day of a match, one entry per run of turns. After the last one it starts again. */
const DAY: readonly (readonly [MoodName, number])[] = [
  ['day', 3],
  ['golden', 2],
  ['dusk', 2],
  ['night', 3],
  ['dawn', 2],
  ['day', 2],
  ['storm', 2],
  ['golden', 2],
  ['dusk', 1],
  ['night', 2],
  ['storm', 2],
  ['dawn', 2],
];
const DAY_LENGTH = DAY.reduce((n, [, turns]) => n + turns, 0);

/** The hour of a turn. The same turn always has the same light, so everyone in a match sees the same sky. */
export function moodOfTurn(turn: number): MoodName {
  let t = (Math.max(1, Math.floor(turn) || 1) - 1) % DAY_LENGTH;
  for (const [mood, turns] of DAY) {
    if (t < turns) return mood;
    t -= turns;
  }
  return 'day';
}

export const copyMood = (m: Mood): Mood => structuredClone(m);

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
/** Difference between two directions the short way round, -180..180. */
const turnBetween = (a: number, b: number): number => ((b - a + 540) % 360) - 180;

type Value = number | Value[];
function mix(a: Value, b: Value, t: number, out: Value | undefined): Value {
  if (typeof a === 'number') return a + ((b as number) - a) * t;
  const o = out as Value[];
  for (let i = 0; i < a.length; i++) o[i] = mix(a[i], (b as Value[])[i], t, o[i]);
  return o;
}

/**
 * The light between two moods, written into `out`. A light that moves only a little travels; if the next one comes
 * from another side, the old one sinks and fades first, then the new one rises: sunset and moonrise, no spinning shadows.
 */
export function blendMoods(a: Mood, b: Mood, t: number, out: Mood): Mood {
  const k = smooth(t),
    o = out as unknown as Record<string, Value>;
  for (const key in a) o[key] = mix(a[key as keyof Mood] as Value, b[key as keyof Mood] as Value, k, o[key]);
  const swing = turnBetween(a.sunYaw, b.sunYaw);
  if (Math.abs(swing) <= 75) out.sunYaw = a.sunYaw + swing * k;
  else {
    const first = k < 0.5,
      up = smooth(Math.abs(k * 2 - 1)),
      light = first ? a : b;
    out.sunYaw = light.sunYaw + Math.sign(swing) * (first ? k : k - 1) * 24;
    out.sunHeight = 9 + (light.sunHeight - 9) * up;
    out.sunPower = light.sunPower * up;
    out.skyPower += 0.15 * (1 - up);
  }
  const roadSwing = turnBetween(a.roadYaw, b.roadYaw);
  if (Math.abs(roadSwing) <= 40) out.roadYaw = a.roadYaw + roadSwing * k;
  else {
    const first = k < 0.5;
    out.roadYaw = (first ? a : b).roadYaw;
    out.road = (first ? a : b).road * Math.abs(k * 2 - 1);
  }
  return out;
}
