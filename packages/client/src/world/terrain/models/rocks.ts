import type { RampName } from '../../core/ramps';
import { Sculpt } from '../../core/sculpt';
import { stone } from './shape';

const STONES: readonly RampName[] = ['rock', 'cliff'];

export function boulder(v: number): Sculpt {
  const ramp = STONES[v >> 1],
    s = stone(new Sculpt(), ramp, 0.4, 0.32, v + 1);
  stone(s, ramp, 0.22, 0.17, v + 4, [0.24, 0, 0.1], 0.03);
  if (v % 2) stone(s, ramp, 0.16, 0.12, v + 6, [-0.2, 0, 0.14], -0.03);
  return s;
}
