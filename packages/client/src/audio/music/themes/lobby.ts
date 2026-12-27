import { tune, type Theme } from '../theme';

/** "The Harbour Inn": a jig over a drone. */
export const LOBBY: Theme = {
  name: 'lobby',
  key: { root: 62, mode: 'mixolydian' },
  tempo: 98,
  beat: 3,
  bar: 6,
  level: 0.5,
  sections: {
    jig: {
      chords: '1 | 4 | 1 | 7 | 1 | 4 | 7 | 1',
      tunes: {
        lead: "1:1 2 3 5:2 3:1 | 4:2 3:1 4:1 6:1 1':1 | 5:2 3:1 5:1 3 1 | 2:2 1:1 7,:3 | 1:1 2 3 5:2 3:1 | 4:1 6 1' 6:2 4:1 | 4:1 5 4 2 1 7, | 1:3 1:2 -:1",
        under: '3,:6 | 4,:3 6,:3 | 5,:6 | 4,:6 | 3,:6 | 6,:6 | 4,:3 2,:3 | 3,:6',
      },
    },
    reel: {
      chords: '1 | 1 | 7 | 7 | 4 | 1 | 7 | 1',
      tunes: {
        lead: "1':2 5:1 1':1 2' 3' | 3':1 2' 1' 5:2 1':1 | 7:2 5:1 4:1 5 7 | 2':2 1':1 7:3 | 1':1 6 4 6:2 1':1 | 3':1 1' 5 3:2 5:1 | 4:1 5 4 2 1 7, | 1:3 1:2 -:1",
        under: '1:6 | 3:6 | 2:6 | 7,:6 | 1:6 | 1:3 3:3 | 2:3 7,:3 | 1:6',
      },
    },
    embers: {
      chords: '6 | 4 | 1 | 5 | 6 | 4 | 7 | 5',
      tunes: {
        lead: "3:3 1:2 6,:1 | 4:3 6:3 | 5:2 4:1 3:3 | 5:3 2:3 | 3:3 1:2 6,:1 | 4:2 6:1 1':3 | 2':2 1':1 7:2 5:1 | 5:6",
        under: '6,:6 | 1:6 | 5,:3 3,:3 | 5,:6 | 6,:6 | 1:6 | 2:3 7,:3 | 7,:3 5,:3',
      },
    },
    quay: {
      chords: '4 | 1/3 | 4 | 7 | 4 | 1/3 | 7 | 1',
      tunes: {
        lead: "6:2 1':1 4:3 | 5:1 4 3 1:3 | 6:2 1':1 2':2 1':1 | 7:3 5:3 | 6:2 1':1 4:3 | 5:1 4 3 1:3 | 2:1 4 5 7:2 5:1 | 1':3 1':2 -:1",
        under: '4,:6 | 3,:6 | 4,:3 6,:3 | 7,:6 | 4,:6 | 3,:6 | 2,:3 4,:3 | 5,:3 3,:3',
      },
    },
    stamp: {
      chords: '1 | 1 | 7 | 1 | 1 | 4 | 7 | 1',
      tunes: { call: '-:6 | -:6 | -:6 | -:6 | 1:1 2 3 5:3 | 4:6 | -:6 | -:6' },
    },
  },
  beds: {
    wheel: [
      { play: 'steps', steps: '1,:6 | 1,:6', by: 'drone', gain: 0.8 },
      { play: 'steps', steps: '5,:6', by: 'drone', gain: 0.6 },
    ],
    strum: [
      {
        play: 'figure',
        figure: ['[0,2,3,4]:2 [4,3]:1 [0,2,3,4]:2 [4,3]:1', '[0,2,3,4]:2 [3,4]:1 [3,4]:1 [4,3]:1 [3,4]:1'],
        by: 'lute',
        from: 50,
        strum: 0.014,
        gain: 0.42,
      },
      { play: 'bass', figure: '0:3 2:3', by: 'theorbo', from: 33, gain: 0.8 },
    ],
    pick: [
      { play: 'figure', figure: ['0:1 2 3 4 3 2', '0:1 3 2 4 3 2'], by: 'lute', from: 50, gain: 0.55, ring: true },
      { play: 'bass', figure: '0:6', by: 'theorbo', from: 33, gain: 0.75 },
    ],
    dance: [
      { play: 'beat', on: 'dum', pattern: ['X..x..', 'X..x.o', 'X.ox..'], fill: 'X.xx.x', gain: 0.8 },
      { play: 'beat', on: 'tak', pattern: ['..x..x', '.ox.ox'], gain: 0.6 },
      { play: 'beat', on: 'jingle', pattern: 'o.xo.x', gain: 0.6 },
    ],
    hands: [
      { play: 'beat', on: 'clap', pattern: '...X..', gain: 0.6 },
      { play: 'beat', on: 'war', pattern: 'x.....', gain: 0.45 },
    ],
    soft: [
      { play: 'beat', on: 'dum', pattern: 'x....o', gain: 0.5 },
      { play: 'beat', on: 'shaker', pattern: 'o.oo.o', gain: 0.6 },
    ],
    glow: [{ play: 'chord', by: 'strings', low: 54, high: 71, voices: 3, gain: 0.5 }],
  },
  form: [
    { section: 'stamp', beds: ['wheel', 'pick'], tunes: [tune('call', 'lute', { octave: 1, gain: 0.8 })] },
    { section: 'jig', beds: ['wheel', 'pick', 'soft'], tunes: [tune('lead', 'whistle', { octave: 1, grace: 0.3 })] },
    {
      section: 'jig',
      beds: ['wheel', 'strum', 'dance'],
      tunes: [tune('lead', 'whistle', { octave: 1, grace: 0.4 }), tune('under', 'cello', { gain: 0.6 })],
    },
    {
      section: 'reel',
      beds: ['wheel', 'strum', 'dance', 'hands'],
      tunes: [tune('lead', 'dulcimer', { gain: 1.1 }), tune('under', 'cello', { gain: 0.6 })],
    },
    { section: 'embers', beds: ['pick', 'glow'], tunes: [tune('lead', ['lute', 'cello', 'dulcimer'])] },
    {
      section: 'quay',
      beds: ['strum', 'soft'],
      tunes: [tune('lead', ['whistle', 'dulcimer'], { octave: 0, grace: 0.3 })],
    },
    {
      section: 'jig',
      beds: ['wheel', 'strum', 'dance'],
      tunes: [tune('lead', 'dulcimer', { octave: 1, gain: 0.9 }), tune('under', 'horn', { gain: 0.4 })],
    },
    {
      section: 'reel',
      beds: ['wheel', 'strum', 'dance', 'hands'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.85, grace: 0.3 }), tune('lead', 'dulcimer', { gain: 0.7 })],
    },
    {
      section: 'quay',
      beds: ['strum', 'dance', 'glow'],
      tunes: [
        tune('lead', 'dulcimer', { gain: 0.95 }),
        tune('lead', 'whistle', { octave: 1, gain: 0.6 }),
        tune('under', 'cello', { gain: 0.7 }),
      ],
    },
    { section: 'stamp', beds: ['wheel', 'dance', 'hands'] },
    {
      section: 'embers',
      beds: ['pick', 'soft'],
      tunes: [tune('lead', ['dulcimer', 'lute']), tune('under', 'cello', { gain: 0.7 })],
    },
  ],
  again: 1,
};
