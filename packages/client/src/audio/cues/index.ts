import type { Cue } from '../../world/contract';
import type { Struck, Tuned } from '../synth/catalog';
import { BATTLE } from './battle';
import type { Recipe } from './recipe';
import { SIGNALS } from './signals';
import { TABLE } from './table';

export const RECIPES: Record<Cue, Recipe> = { ...TABLE, ...BATTLE, ...SIGNALS };
/** Made right after the first music, most needed first. */
export const CUE_SOUNDS: readonly (Struck | Tuned)[] = [
  'tick',
  'knock',
  'paper',
  'latch',
  'quill',
  'softDie',
  'hardDie',
  'whoosh',
  'rattle',
  'tak',
  'dum',
  'lute',
  'harp',
  'dulcimer',
  'glass',
  'horn',
  'war',
  'thud',
  'steel',
  'shatter',
  'cloth',
  'jingle',
  'theorbo',
  'choir',
  'cello',
  'strings',
  'masonry',
  'sparks',
  'clink',
  'clap',
  'rise',
  'snap',
  'gong',
  'bell',
  'thunder',
  'gull',
];
