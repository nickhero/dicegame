import type * as THREE from 'three';
import type { Sculpt } from '../../core/sculpt';
import { boulder } from './rocks';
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
  pine: model(0.28, 1.2, 4, T.pine),
  palm: model(0.36, 0.95, 2, T.palm),
  boulder: model(0.28, 0.3, 4, boulder),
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
