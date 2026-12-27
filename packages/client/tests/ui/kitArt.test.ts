import { describe, expect, it } from 'vitest';
import { crest, dieFace, h, icon, ICONS, rich, SIGIL_NAMES, SIGILS } from '../../src/ui/kit';
import { PIPS } from '../../src/ui/kit/figures';
import { ICON_ART } from '../../src/ui/kit/iconArt';
import { emojiIcon } from '../../src/ui/kit/rich';

describe('pictures of the kit', () => {
  it('every icon is drawn, 12x12, with the four known signs', () => {
    expect(Object.keys(ICON_ART).sort()).toEqual([...ICONS].sort());
    for (const name of ICONS) {
      expect(ICON_ART[name], name).toHaveLength(12);
      for (const row of ICON_ART[name]) expect(row, name).toMatch(/^[.#+=-]{12}$/);
    }
    expect(new Set(ICONS.map((n) => ICON_ART[n].join('\n'))).size).toBe(ICONS.length);
  });

  it('every player has a sign of 9x9 that differs clearly from all others', () => {
    expect(SIGILS).toHaveLength(SIGIL_NAMES.length);
    for (const s of SIGILS) {
      expect(s).toHaveLength(9);
      s.forEach((row) => expect(row).toMatch(/^[.#]{9}$/));
    }
    const flat = SIGILS.map((s) => s.join(''));
    flat.forEach((a, i) =>
      flat.slice(i + 1).forEach((b) => expect([...a].filter((c, k) => c !== b[k]).length).toBeGreaterThan(15)),
    );
  });

  it('dice and crests can be read aloud', () => {
    for (let v = 1; v <= 6; v++) expect(PIPS[v]).toHaveLength(v);
    expect(dieFace(5, 0).getAttribute('aria-label')).toBe('5');
    expect(dieFace(9, -1).getAttribute('aria-label')).toBe('6');
    expect(crest(0).getAttribute('aria-label')).toBe('Tower');
    expect(crest(-1).getAttribute('aria-label')).toBe('Nobody');
    expect(icon('sword').getAttribute('aria-hidden')).toBe('true');
  });
});

describe('rich', () => {
  const of = (text: string) => {
    const el = h('p', {}, rich(text));
    return {
      text: el.textContent,
      icons: [...el.querySelectorAll('.dw-icon')].map((i) =>
        [...i.classList].find((c) => c.startsWith('dw-icon-'))!.slice(8),
      ),
    };
  };
  it('turns emoji into icons', () => {
    expect(of('⚔️ Red attacks 🏰 Hill')).toEqual({ text: ' Red attacks  Hill', icons: ['swords', 'fortify'] });
    expect(emojiIcon('🏳️')).toBe('surrender');
    expect(emojiIcon('🦄')).toBeNull();
  });
  it('leaves out unknown emoji together with the gap behind them', () => {
    expect(of('🦄 A unicorn')).toEqual({ text: 'A unicorn', icons: [] });
    expect(of('A 🦄 unicorn').text!.replace(/ +/g, ' ')).toBe('A unicorn');
    expect(of('👨‍👩‍👧 Family').text).toBe('Family');
  });
  it('does not touch plain text and signs, and never makes HTML', () => {
    for (const t of ['Turn 3: 5 vs 4', '#1 * (c) ©', '<b>bold</b>']) expect(of(t)).toEqual({ text: t, icons: [] });
  });
});
