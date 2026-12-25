import type * as THREE from 'three';
import type { Sculpt } from '../../core/sculpt';
import * as B from './buildings';
import * as P from './props';
import * as R from './rocks';
import * as T from './trees';

export interface Model {
  /** Radius on the ground and height, in units at scale 1: what the planning reckons with. */
  r: number;
  h: number;
  variants: number;
  make(variant: number): Sculpt;
}
const model = (r: number, h: number, variants: number, make: (v: number) => Sculpt): Model => ({
  r,
  h,
  variants,
  make,
});

export const MODELS = {
  oak: model(0.4, 1.1, 2, T.oak),
  maple: model(0.34, 1.1, 2, T.maple),
  birch: model(0.22, 1.1, 2, T.birch),
  poplar: model(0.16, 1.15, 2, T.poplar),
  pine: model(0.28, 1.2, 4, T.pine),
  cherry: model(0.46, 0.95, 2, T.cherry),
  willow: model(0.4, 0.9, 2, T.willow),
  palm: model(0.36, 0.95, 2, T.palm),
  cactus: model(0.14, 0.5, 2, T.cactus),
  deadTree: model(0.26, 0.7, 2, T.deadTree),
  bush: model(0.18, 0.22, 6, T.bush),
  reeds: model(0.15, 0.32, 2, T.reeds),
  mushrooms: model(0.18, 0.32, 1, T.mushrooms),
  boulder: model(0.28, 0.3, 8, R.boulder),
  outcrop: model(0.42, 0.75, 4, R.outcrop),
  pillars: model(0.36, 0.66, 2, R.pillars),
  mesa: model(0.58, 0.95, 2, R.mesa),
  peak: model(0.66, 1.4, 3, R.peak),
  volcano: model(0.62, 0.85, 1, R.volcano),
  seaStack: model(0.42, 1, 3, R.seaStack),
  skerry: model(0.36, 0.2, 2, R.skerry),
  stones: model(0.44, 0.52, 1, R.standingStones),
  ruin: model(0.46, 0.7, 2, R.ruin),
  keep: model(0.36, 1.35, 1, B.keep),
  windmill: model(0.32, 1.1, 1, B.windmill),
  watchtower: model(0.24, 1.15, 1, B.watchtower),
  camp: model(0.44, 0.65, 1, B.camp),
  pagoda: model(0.34, 0.98, 1, B.pagoda),
  stiltHut: model(0.32, 0.68, 1, B.stiltHut),
  lodge: model(0.32, 0.68, 1, B.lodge),
  forge: model(0.36, 1.05, 1, B.forge),
  chapel: model(0.38, 1.15, 1, B.chapel),
  field: model(0.5, 0.14, 3, P.field),
  haystack: model(0.18, 0.22, 1, P.haystack),
  well: model(0.14, 0.36, 1, P.well),
  jetty: model(0.2, 0.4, 1, P.jetty),
  boat: model(0.32, 0.75, 2, P.boat),
  gate: model(0.2, 0.5, 1, P.gate),
  bridge: model(0.3, 0.25, 1, P.bridge),
  pole: model(0.09, 1.3, 1, P.pole),
  cottage: model(0.22, 0.44, 2, B.cottage),
} satisfies Record<string, Model>;

export type Kind = keyof typeof MODELS;

const made = new Map<string, THREE.BufferGeometry>();
/** Geometry of a model, made once and kept: boards copy from it, it never goes to the graphics card itself. */
export function shapeOf(kind: Kind, variant: number): THREE.BufferGeometry {
  const key = `${kind}${variant}`;
  let g = made.get(key);
  if (!g) made.set(key, (g = MODELS[kind].make(variant).build()));
  return g;
}
export { CRATER } from './rocks';
export { HUB, WINDOW_GLOW, sails } from './buildings';
