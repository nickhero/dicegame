import { tune, type Theme } from '../theme';

/** "Bonfires": a call of horns, then the tune of the realm as a dance. */
export const VICTORY: Theme = {
  name: 'victory',
  key: { root: 62, mode: 'ionian' },
  tempo: 104,
  beat: 3,
  bar: 6,
  level: 0,
  sections: {
    fanfare: {
      chords: '1 | 1 | 4 | 1 | b7 | 4 | 5 | 1',
      tunes: {
        lead: "1:2 2:1 3:3 | 5:6 | 4:2 5:1 6:3 | 5:6 | b7:2 6:1 4:3 | 6:2 4:1 6:2 1':1 | 2':3 7:3 | 1':6",
        under: '5,:3 1:3 | 3:6 | 1:3 4:3 | 3:6 | 4:3 2:3 | 4:3 4:3 | 5:3 2:3 | 3:6',
      },
    },
    dance: {
      chords: '1 | 4 | 6 | 5 | 1 | 4 | 5 | 1',
      tunes: {
        lead: "1:2 2:1 3:2 5:1 | 4:3 6:2 4:1 | 3:2 1:1 6,:2 1:1 | 2:3 2:1 3 4 | 5:2 3:1 5:2 1':1 | 6:3 5:2 4:1 | 3:2 4:1 2:2 7,:1 | 1:3 1:3",
        under: '3,:6 | 6,:6 | 6,:3 3,:3 | 5,:3 7,:3 | 1:3 3:3 | 1:3 6,:3 | 5,:3 7,:3 | 5,:6',
      },
    },
    round: {
      chords: '4 | 1 | 4 | 5 | 4 | 1/3 | 2 5 | 1',
      tunes: {
        lead: "6:2 1':1 6:2 5:1 | 5:2 3:1 3:3 | 6:2 1':1 2':2 1':1 | 7:3 5:3 | 6:2 1':1 6:2 5:1 | 3':2 2':1 1':3 | 2':2 1':1 7:2 2':1 | 1':3 5:3",
        under: '4:6 | 3:3 1:3 | 4:3 6:3 | 5:3 2:3 | 4:6 | 5:3 3:3 | 4:3 2:3 | 3:6',
      },
    },
    rest: {
      chords: '6 | 4 | 1 | 5 | 6 | 4 | 5s | 5',
      tunes: { lead: "3:3 1:3 | 4:3 6:3 | 5:6 | 2:3 5:3 | 3:3 5:3 | 6:3 1':3 | 1':3 6:3 | 7:6" },
    },
  },
  beds: {
    call: [
      { play: 'beat', on: 'war', pattern: ['X..x.x'], fill: 'X.xxxx' },
      { play: 'chord', by: 'strings', low: 54, high: 71, voices: 3, gain: 0.8 },
      { play: 'bass', figure: '0:6', by: 'cello', from: 38, gain: 0.8 },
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
    dance: [
      { play: 'beat', on: 'dum', pattern: ['X..x..', 'X..x.o'], fill: 'X.xx.x', gain: 0.75 },
      { play: 'beat', on: 'tak', pattern: '..x..x', gain: 0.5 },
      { play: 'beat', on: 'jingle', pattern: 'o.xo.x', gain: 0.55 },
    ],
    hands: [
      { play: 'beat', on: 'clap', pattern: '...X..', gain: 0.55 },
      { play: 'beat', on: 'war', pattern: 'x.....', gain: 0.6 },
    ],
    glow: [{ play: 'chord', by: 'strings', low: 54, high: 71, voices: 3, gain: 0.6 }],
    voices: [{ play: 'chord', by: 'choir', low: 57, high: 74, voices: 3, gain: 0.7 }],
    pick: [
      { play: 'figure', figure: '0:1 2 3 4 3 2', by: 'harp', from: 50, gain: 0.6, ring: true },
      { play: 'bass', figure: '0:6', by: 'theorbo', from: 33, gain: 0.75 },
    ],
  },
  form: [
    {
      section: 'fanfare',
      beds: ['call'],
      tunes: [tune('lead', 'horn', { gain: 1.1 }), tune('under', 'horn', { gain: 0.75 })],
    },
    { section: 'dance', beds: ['strum', 'dance'], tunes: [tune('lead', 'whistle', { octave: 1, grace: 0.35 })] },
    {
      section: 'dance',
      beds: ['strum', 'dance', 'glow', 'hands'],
      tunes: [
        tune('lead', 'dulcimer', { octave: 1, gain: 0.8 }),
        tune('lead', 'strings', { gain: 0.7 }),
        tune('under', 'cello', { gain: 0.6 }),
      ],
    },
    {
      section: 'round',
      beds: ['strum', 'dance', 'hands'],
      tunes: [tune('lead', ['dulcimer', 'whistle'], { gain: 1 }), tune('under', 'horn', { gain: 0.45 })],
    },
    { section: 'rest', beds: ['pick', 'voices'], tunes: [tune('lead', ['lute', 'cello'])] },
    { section: 'round', beds: ['strum', 'glow', 'dance'], tunes: [tune('lead', 'strings')] },
    {
      section: 'dance',
      beds: ['strum', 'dance', 'voices', 'hands'],
      tunes: [tune('lead', 'horn', { gain: 0.9 }), tune('lead', 'whistle', { octave: 1, gain: 0.8 })],
    },
    { section: 'rest', beds: ['pick', 'glow'], tunes: [tune('lead', ['whistle', 'dulcimer'])] },
    {
      section: 'fanfare',
      beds: ['strum', 'voices', 'hands'],
      tunes: [tune('lead', 'horn', { gain: 0.9 }), tune('under', 'strings', { gain: 0.6 })],
    },
  ],
  again: 1,
};

/** "The Tide Takes It": the same tune, slow, over a bass that walks down. */
export const DEFEAT: Theme = {
  name: 'defeat',
  key: { root: 62, mode: 'aeolian' },
  tempo: 60,
  beat: 2,
  bar: 8,
  level: 0.5,
  sections: {
    toll: { chords: '1 | 6/1 | 1 | 4/1', tunes: { call: '-:8 | -:8 | 1:3 2:1 3:2 5:2 | 4:8' } },
    lament: {
      chords: '1 | 4 | 6 | 5 | 1 | 4 | 4 5M | 1',
      tunes: {
        lead: '1:3 2:1 3:2 5:2 | 4:6 3:1 2:1 | 3:3 1:1 6,:2 1:2 | 2:8 | 1:3 2:1 3:2 5:2 | 6:6 5:1 4:1 | 4:3 3:1 2:2 #7,:2 | 1:8',
        under: '5,:8 | 6,:4 1:4 | 1:4 6,:4 | 7,:4 5,:4 | 5,:4 3,:4 | 4,:4 6,:4 | 6,:4 5,:4 | 5,:4 3,:4',
      },
    },
    ebb: {
      chords: '1 | 7 | 6 | 5 | 4 | 1/3 | 4 | 5M',
      tunes: {
        lead: '5:4 3:4 | 4:4 2:4 | 3:4 1:4 | 2:6 1:1 2:1 | 1:4 6,:4 | 1:4 5,:4 | 4:4 3:2 1:2 | 2:4 #7,:4',
        under: '1:8 | 7,:8 | 6,:8 | 5,:8 | 4,:8 | 3,:8 | 4,:8 | 5,:8',
      },
    },
  },
  beds: {
    harp: [{ play: 'figure', figure: ['0:1 2 3 4 5 4 3 2', '0:2 2 4 3'], by: 'harp', from: 50, ring: true, gain: 0.6 }],
    drops: [{ play: 'figure', figure: '0:3 4:5', by: 'harp', from: 50, ring: true, gain: 0.6 }],
    voices: [{ play: 'chord', by: 'choir', low: 55, high: 72, voices: 3, gain: 0.7 }],
    dark: [
      { play: 'chord', by: 'strings', low: 50, high: 67, voices: 3, gain: 0.7 },
      { play: 'bass', figure: '0:8', by: 'cello', from: 38, gain: 0.6 },
    ],
    bell: [{ play: 'steps', steps: '1:8 | -:8', by: 'bell', gain: 0.55 }],
    drum: [{ play: 'beat', on: 'war', pattern: 'o.......', gain: 0.6 }],
  },
  form: [
    { section: 'toll', beds: ['bell', 'drops', 'voices'], tunes: [tune('call', 'horn', { gain: 0.6 })] },
    { section: 'lament', beds: ['harp', 'dark'], tunes: [tune('lead', 'cello', { gain: 1.2 })] },
    {
      section: 'ebb',
      beds: ['harp', 'voices'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.6 }), tune('under', 'cello', { gain: 0.6 })],
    },
    {
      section: 'lament',
      beds: ['dark', 'harp', 'drum'],
      tunes: [tune('lead', 'strings'), tune('under', 'horn', { gain: 0.4 })],
    },
    { section: 'toll', beds: ['bell', 'drops'] },
    { section: 'ebb', beds: ['drops', 'dark'], tunes: [tune('lead', 'lute')] },
  ],
  again: 1,
};
