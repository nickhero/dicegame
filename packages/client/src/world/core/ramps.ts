import * as THREE from 'three';

/**
 * Colour ramps. Every surface picks a ramp, and light picks one of its 8 steps.
 * That is what makes 3D geometry read as hand-placed pixel art: no colour outside a ramp ever appears.
 * Steps go from deep shade (cool) to highlight (warm); shift the hue along the way, never just the brightness.
 */
export const RAMP_STEPS = 8;

const RAMPS = {
  // ground
  grass: ['#16273a', '#1c3b43', '#24524a', '#34704b', '#50914c', '#7bb04e', '#adcb5b', '#dfe486'],
  meadow: ['#1c2a3c', '#29433f', '#3d5f41', '#5a7f43', '#7f9f47', '#a9bd52', '#d2d76a', '#f2ee9c'],
  autumn: ['#2b1c35', '#4a2438', '#73323a', '#a04a38', '#c96d38', '#e59a41', '#f5c45c', '#fde894'],
  heath: ['#231f3f', '#3a2d54', '#553c66', '#745075', '#956a83', '#b68c93', '#d5b3a8', '#f0dcc6'],
  sand: ['#3a2a44', '#5e3f4d', '#856053', '#ad845c', '#cfa869', '#e6c980', '#f5e2a2', '#fff6cf'],
  dirt: ['#1f1a2d', '#352735', '#51383b', '#6f4e42', '#8f6a4e', '#ae8a60', '#caab7a', '#e4cd9f'],
  snow: ['#2b3560', '#435587', '#6480aa', '#8daac8', '#b5cedf', '#d6e7ee', '#eef7f6', '#ffffff'],
  marsh: ['#141f31', '#1b3239', '#27483f', '#3b5f45', '#587a4a', '#7c9553', '#a5ae66', '#cfca8b'],
  // stone and building
  rock: ['#191a2e', '#2a2b42', '#404257', '#5a5c6c', '#787a83', '#999a9b', '#bcbab3', '#dedacb'],
  cliff: ['#1d182c', '#33263d', '#4f3a4b', '#6f5358', '#907065', '#b09276', '#cfb68e', '#ead9b0'],
  basalt: ['#0e0f1d', '#191b2e', '#272a42', '#383d57', '#4e556f', '#6a7389', '#8d97a5', '#b6bfc4'],
  wall: ['#231f35', '#3b3348', '#59505f', '#7a7075', '#9d9489', '#beb69f', '#dbd5b8', '#f4f0d6'],
  wood: ['#1e1424', '#35202b', '#523230', '#734837', '#966341', '#b98350', '#d6a868', '#eecf90'],
  thatch: ['#2d2130', '#4d3636', '#74533b', '#9d7541', '#c39a4c', '#dfbd60', '#f1da84', '#fcf0b4'],
  slate: ['#161a30', '#222b47', '#324060', '#475a79', '#617791', '#8297a8', '#a8b8bf', '#d1dad6'],
  iron: ['#12131f', '#212332', '#363a4b', '#525869', '#757d8a', '#9ea6ac', '#c9cfcd', '#f3f5ea'],
  gold: ['#35192c', '#5f2f2f', '#8f5030', '#bf7a32', '#e4a83c', '#f8d057', '#feec8c', '#fffbd2'],
  bone: ['#3a2f47', '#5f4f5d', '#867469', '#ac9b80', '#cebf9b', '#e7dcb9', '#f7f0d5', '#fffdf0'],
  ink: ['#07070f', '#0c0c18', '#131324', '#1b1c31', '#262840', '#343750', '#474b63', '#61667b'],
  // foliage
  oak: ['#122034', '#17323a', '#1e4a3f', '#2d6643', '#478448', '#6da34f', '#9cc25d', '#cfdf7d'],
  pine: ['#0e1a30', '#122a3a', '#174042', '#205849', '#33724f', '#528d57', '#7eaa66', '#b2c981'],
  maple: ['#2c1633', '#4e1d36', '#7c2a37', '#ad3f36', '#d8603a', '#f08a45', '#fbb95c', '#ffe28b'],
  birch: ['#2e2433', '#514031', '#7d6231', '#ab8a35', '#d3b140', '#ebd05b', '#f7e786', '#fff8bb'],
  cherry: ['#35204a', '#5b2f61', '#8a4577', '#b8628a', '#dc879d', '#f0aeb5', '#fbd3d0', '#fff0e8'],
  // magic and water
  crystal: ['#1a1a4b', '#252f7c', '#3352ac', '#4a83d2', '#6bb4e6', '#9adcf0', '#cdf4f3', '#f6fffa'],
  water: ['#0b1a3a', '#0f2b52', '#14426c', '#1d5f86', '#2f829c', '#52a8ae', '#8accc0', '#d2efdb'],
  ember: ['#2a0f2a', '#5a1a2f', '#97292c', '#d2462a', '#f3782f', '#fdb044', '#ffe07a', '#fffbd0'],
  cloud: ['#3d3a72', '#5b5795', '#7f7cb4', '#a6a4d0', '#c9c8e4', '#e3e0f0', '#f6eff2', '#fffaf0'],
} as const;

export type RampName = keyof typeof RAMPS;

/** Player ramps, in the order of PLAYER_COLORS in @dicewars/shared: blue, red, green, yellow, purple, cyan, orange, violet. */
export const PLAYER_RAMPS: readonly (readonly string[])[] = [
  ['#101a44', '#1b3873', '#2450a8', '#3168c9', '#3f7fe0', '#6aa5f5', '#a5ccff', '#e4f2ff'],
  ['#2d0f2e', '#651d33', '#96283a', '#bc3a3e', '#dd4b43', '#f0745c', '#ffab8c', '#ffe5d2'],
  ['#0d2436', '#1d4d3d', '#2a6f4a', '#3c8b4c', '#4ea84f', '#7cc765', '#b4e48c', '#eaf9cb'],
  ['#36202d', '#6b4026', '#a8691f', '#cc8c26', '#e9ae30', '#f7cb58', '#ffe695', '#fff8d8'],
  ['#250f42', '#4c205f', '#743180', '#983fa2', '#bb54c1', '#d580da', '#ebb3ee', '#fae7ff'],
  ['#0d2142', '#17505f', '#1d7685', '#28979e', '#33b7b4', '#63d4c9', '#a4eddd', '#e6fdf4'],
  ['#2f1729', '#58262c', '#87392a', '#b14f2a', '#d86c30', '#ee9350', '#fcc288', '#ffecd0'],
  ['#150f42', '#251d6e', '#37309b', '#4f45c2', '#6f61e4', '#978cf4', '#c1bafc', '#e9e6ff'],
];

const NAMES = Object.keys(RAMPS) as RampName[];
/** First row of the player ramps in the texture. */
export const PLAYER_ROW = NAMES.length;
/** Row used where nobody owns anything (hidden or neutral land). */
export const NEUTRAL_ROW = PLAYER_ROW + PLAYER_RAMPS.length;
const NEUTRAL = ['#151626', '#222437', '#35384c', '#4d5163', '#686c7b', '#888b94', '#abacad', '#d0cfc6'];
export const RAMP_ROWS = NEUTRAL_ROW + 1;

export const rampRow = (name: RampName): number => NAMES.indexOf(name);
export const playerRow = (index: number): number =>
  index < 0 ? NEUTRAL_ROW : PLAYER_ROW + (index % PLAYER_RAMPS.length);

const hex = (h: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** CSS colour of a ramp step, for the interface and for particles. */
export const rampCss = (name: RampName, step: number): string => RAMPS[name][step];
export const playerCss = (index: number, step = 4): string =>
  index < 0 ? NEUTRAL[step] : PLAYER_RAMPS[index % PLAYER_RAMPS.length][step];
export const rampRgb = (name: RampName, step: number): [number, number, number] =>
  hex(RAMPS[name][step]).map((v) => v / 255) as [number, number, number];
export const playerRgb = (index: number, step = 4): [number, number, number] =>
  hex(playerCss(index, step)).map((v) => v / 255) as [number, number, number];

export function createRampTexture(): THREE.DataTexture {
  const data = new Uint8Array(RAMP_STEPS * RAMP_ROWS * 4);
  const rows = [...NAMES.map((n) => RAMPS[n] as readonly string[]), ...PLAYER_RAMPS, NEUTRAL];
  rows.forEach((ramp, y) => ramp.forEach((c, x) => data.set([...hex(c), 255], (y * RAMP_STEPS + x) * 4)));
  const t = new THREE.DataTexture(data, RAMP_STEPS, RAMP_ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
