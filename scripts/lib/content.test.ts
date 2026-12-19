import { describe, expect, it } from 'vitest';
import { ContentError, parseDuration, splitFrontMatter, validateFrontMatter } from './content.ts';

describe('parseDuration', () => {
  it.each([
    ['3h30', 210],
    ['3 h 30', 210],
    ['2h', 120],
    ['2h05', 125],
    ['45min', 45],
    ['1:15', 75],
    [90, 90],
  ])('%s -> %i minutes', (input, minutes) => {
    expect(parseDuration(input)).toBe(minutes);
  });

  it('rejects text it cannot read', () => {
    expect(() => parseDuration('trois heures')).toThrow(ContentError);
  });
});

describe('splitFrontMatter', () => {
  it('splits YAML and body', () => {
    const r = splitFrontMatter('---\ntitle: A\n---\nHello\n');
    expect(r.data).toEqual({ title: 'A' });
    expect(r.body).toBe('Hello\n');
  });

  it('needs the opening marker', () => {
    expect(() => splitFrontMatter('title: A')).toThrow(ContentError);
  });
});

describe('validateFrontMatter', () => {
  const base = { title: 'A', summary: 'S', commune: 'C', duration: '1h' };

  it('accepts a minimal route without FFRando rating', () => {
    const fm = validateFrontMatter(base);
    expect(fm.ffrando).toBeNull();
    expect(fm.tags).toEqual([]);
  });

  it('checks the FFRando levels', () => {
    expect(validateFrontMatter({ ...base, ffrando: { effort: 2, technicite: 1, risque: 1 } }).ffrando).toEqual({
      effort: 2, technicite: 1, risque: 1,
    });
    expect(() => validateFrontMatter({ ...base, ffrando: { effort: 6, technicite: 1, risque: 1 } })).toThrow('ffrando.effort');
  });

  it('names the missing field', () => {
    expect(() => validateFrontMatter({ ...base, commune: '' })).toThrow('commune');
  });

  it('sorts months and rejects bad ones', () => {
    expect(validateFrontMatter({ ...base, months: [10, 4] }).months).toEqual([4, 10]);
    expect(() => validateFrontMatter({ ...base, months: [13] })).toThrow('months');
  });
});

describe('ffrando placeholder flag', () => {
  const base = { title: 'A', summary: 'S', commune: 'C', duration: '1h' };
  it('keeps the flag when true and drops it otherwise', () => {
    expect(validateFrontMatter({ ...base, ffrando: { effort: 1, technicite: 1, risque: 1, placeholder: true } }).ffrando?.placeholder).toBe(true);
    expect(validateFrontMatter({ ...base, ffrando: { effort: 1, technicite: 1, risque: 1 } }).ffrando).not.toHaveProperty('placeholder');
    expect(() => validateFrontMatter({ ...base, ffrando: { effort: 1, technicite: 1, risque: 1, placeholder: 'yes' } })).toThrow('placeholder');
  });
});

describe('variants', () => {
  const base = { title: 'A', summary: 'S', commune: 'C', duration: '1h' };
  it('defaults to an empty list', () => {
    expect(validateFrontMatter(base).variants).toEqual([]);
  });
  it('reads a variant, with fallback figures', () => {
    const v = validateFrontMatter({ ...base, variants: [{ id: 'haut-de-la-taye', title: ' Variante ', summary: 'Courte', distance_km: 10.7, gain: 255 }] }).variants;
    expect(v).toEqual([{ id: 'haut-de-la-taye', title: 'Variante', summary: 'Courte', distanceKm: 10.7, gain: 255, waymark: null }]);
  });
  it('rejects bad ids, duplicates and missing text', () => {
    expect(() => validateFrontMatter({ ...base, variants: [{ id: 'Bad Id', title: 'T', summary: 'S' }] })).toThrow('variants[0].id');
    expect(() => validateFrontMatter({ ...base, variants: [{ id: 'a', title: 'T', summary: 'S' }, { id: 'a', title: 'T', summary: 'S' }] })).toThrow('used twice');
    expect(() => validateFrontMatter({ ...base, variants: [{ id: 'a', title: 'T' }] })).toThrow('variants[0].summary');
    expect(() => validateFrontMatter({ ...base, variants: [{ id: 'a', title: 'T', summary: 'S', gain: -1 }] })).toThrow('gain');
  });
});

describe('waymark', () => {
  const base = { title: 'A', summary: 'S', commune: 'C', duration: '1h' };
  it('reads the waymark of the route and of a variant', () => {
    const fm = validateFrontMatter({ ...base, waymark: 'disque bleu', variants: [{ id: 'a', title: 'T', summary: 'S', waymark: 'chevalet bleu' }] });
    expect(fm.waymark).toEqual({ marks: [{ shape: 'disque', color: 'bleu' }], label: 'disque bleu' });
    expect(fm.variants[0].waymark?.marks).toEqual([{ shape: 'chevalet', color: 'bleu' }]);
  });
  it('is null when missing', () => {
    expect(validateFrontMatter(base).waymark).toBeNull();
  });
  it('names the field of a wrong waymark', () => {
    expect(() => validateFrontMatter({ ...base, waymark: 'étoile bleue' })).toThrow('waymark: "étoile"');
    expect(() => validateFrontMatter({ ...base, variants: [{ id: 'a', title: 'T', summary: 'S', waymark: 3 }] })).toThrow('variants[0].waymark');
  });
});
