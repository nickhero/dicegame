import { tune, type Theme } from '../theme';

/** "Drawing the Map": light steps in three, with something ahead. */
export const SETUP: Theme = {
  name: 'setup',
  key: { root: 67, mode: 'ionian' },
  tempo: 106,
  beat: 2,
  bar: 6,
  level: 1.5,
  sections: {
    lines: {
      chords: '1 | 4 | 1/3 | 5 | 6 | 4 | 2 | 5',
      tunes: {
        lead: "1:2 2:1 3:1 5:2 | 4:4 3:1 2:1 | 3:2 5:2 1':2 | 7:4 5:2 | 6:2 1':1 7:1 6:2 | 4:4 6:2 | 6:2 4:2 2:2 | 2:4 5,:2",
        under: '3,:6 | 4,:4 5,:2 | 5,:6 | 5,:4 7,:2 | 1:6 | 6,:6 | 6,:4 1:2 | 7,:6',
      },
    },
    seas: {
      chords: '1 | 4 | 1/3 | 5 | 6 | 4 | 5s 5 | 1',
      tunes: {
        lead: "1:2 2:1 3:1 5:2 | 4:4 3:1 2:1 | 3:2 5:2 1':2 | 7:4 5:2 | 6:2 1':1 7:1 6:2 | 4:4 6:2 | 5:2 4:1 3:1 2:2 | 1:6",
        under: '3,:6 | 4,:4 5,:2 | 5,:6 | 5,:4 7,:2 | 1:6 | 6,:6 | 5,:3 7,:3 | 5,:6',
      },
    },
    wonder: {
      chords: '3 | 6 | 2 | 5 | 3 | 6 | 2M | 5s 5',
      tunes: {
        lead: "7:3 6:1 5:2 | 6:4 3:2 | 4:3 3:1 2:2 | 5:6 | 7:3 1':1 2':2 | 1':2 7:2 6:2 | 6:2 #4:2 2:2 | 5:6",
        under: '5,:6 | 3,:4 5,:2 | 6,:6 | 5,:4 7,:2 | 5,:6 | 3,:6 | 6,:4 #4,:2 | 1:3 7,:3',
      },
    },
    pause: {
      chords: '1 | 5/1 | 1 | 5/1 | 1 | 4/1 | 1/5 | 5',
      tunes: { call: '-:6 | -:6 | -:6 | -:6 | 1:2 2:1 3:1 5:2 | 4:6 | -:6 | -:6' },
    },
  },
  beds: {
    steps: [
      { play: 'figure', figure: ['0:1 3 2 4 3 2', '0:1 2 4 3 2 3'], by: 'lute', from: 55, gain: 0.55, ring: true },
      { play: 'bass', figure: '0:4 2:2 | 0:6', by: 'theorbo', from: 35, gain: 0.75 },
    ],
    drops: [{ play: 'figure', figure: ['0:2 2:2 4:2', '0:1 2 4 5 4 2'], by: 'harp', from: 50, gain: 0.6, ring: true }],
    ticks: [
      { play: 'beat', on: 'tick', pattern: 'x.o.o.', gain: 0.55 },
      { play: 'beat', on: 'shaker', pattern: '..o.o.', gain: 0.5, chance: 0.6 },
    ],
    skip: [
      { play: 'beat', on: 'dum', pattern: 'x.....|x...o.', gain: 0.45 },
      { play: 'beat', on: 'tak', pattern: '..o.o.', gain: 0.4 },
    ],
    glow: [{ play: 'chord', by: 'strings', low: 55, high: 72, voices: 3, gain: 0.55 }],
    air: [{ play: 'chord', by: 'choir', low: 55, high: 72, voices: 3, gain: 0.55 }],
    dots: [
      {
        play: 'figure',
        figure: '-:3 5:1 -:2 | -:6 | -:1 6:1 -:4 | -:6',
        by: 'glass',
        from: 62,
        gain: 0.45,
        ring: true,
        chance: 0.7,
      },
    ],
  },
  form: [
    { section: 'pause', beds: ['drops', 'ticks'], tunes: [tune('call', 'glass', { octave: 0, gain: 0.7 })] },
    { section: 'lines', beds: ['steps', 'ticks'], tunes: [tune('lead', 'dulcimer')] },
    { section: 'seas', beds: ['steps', 'ticks', 'glow'], tunes: [tune('lead', 'whistle', { grace: 0.3 })] },
    {
      section: 'wonder',
      beds: ['drops', 'glow', 'dots'],
      tunes: [tune('lead', ['lute', 'dulcimer']), tune('under', 'cello', { gain: 0.6 })],
    },
    {
      section: 'seas',
      beds: ['steps', 'skip', 'glow'],
      tunes: [
        tune('lead', 'dulcimer', { gain: 0.9 }),
        tune('lead', 'whistle', { gain: 0.8 }),
        tune('under', 'cello', { gain: 0.6 }),
      ],
    },
    { section: 'pause', beds: ['drops', 'dots'], tunes: [tune('call', ['horn', 'whistle'], { gain: 0.6 })] },
    { section: 'wonder', beds: ['drops', 'air', 'ticks'], tunes: [tune('lead', 'whistle', { grace: 0.3 })] },
    {
      section: 'lines',
      beds: ['steps', 'glow', 'skip'],
      tunes: [tune('lead', ['lute', 'strings'], { octave: 0 }), tune('under', 'horn', { gain: 0.45 })],
    },
    { section: 'pause', beds: ['steps', 'air'] },
  ],
  again: 1,
};
