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

  it('accepts a minimal route without difficulty', () => {
    const fm = validateFrontMatter(base);
    expect(fm.difficulty).toBeNull();
    expect(fm.tags).toEqual([]);
  });

  it('reads the difficulty and refuses another word or the old rating', () => {
    expect(validateFrontMatter({ ...base, difficulty: 'Modérée' }).difficulty).toBe('moderee');
    expect(() => validateFrontMatter({ ...base, difficulty: 'dure' })).toThrow('difficulty');
    expect(() => validateFrontMatter({ ...base, ffrando: { effort: 2, technicite: 1, risque: 1 } })).toThrow('ffrando');
  });

  it('names the missing field', () => {
    expect(() => validateFrontMatter({ ...base, commune: '' })).toThrow('commune');
  });

  it('sorts months and rejects bad ones', () => {
    expect(validateFrontMatter({ ...base, months: [10, 4] }).months).toEqual([4, 10]);
    expect(() => validateFrontMatter({ ...base, months: [13] })).toThrow('months');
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

describe('start points', () => {
  const base = { title: 'A', summary: 'S', commune: 'C', duration: '1h' };
  const v = { id: 'a', title: 'T', summary: 'S' };
  it('reads the own start of a variant', () => {
    const fm = validateFrontMatter({ ...base, variants: [{ ...v, start: { label: 'Carrefour' } }, { ...v, id: 'b' }] });
    expect(fm.variants.map((x) => x.start?.label)).toEqual(['Carrefour', undefined]);
    expect(() => validateFrontMatter({ ...base, variants: [{ ...v, start: {} }] })).toThrow('variants[0].start.label');
  });
  it('reads link paths', () => {
    expect(validateFrontMatter(base).access).toEqual([]);
    expect(validateFrontMatter({ ...base, access: [{ id: 'gare', label: ' Gare ', summary: 'S', distance_km: 2.7 }] }).access).toEqual([
      { id: 'gare', label: 'Gare', summary: 'S', distanceKm: 2.7 },
    ]);
    expect(() => validateFrontMatter({ ...base, access: [{ id: 'gare', summary: 'S' }] })).toThrow('access[0].label');
    expect(() => validateFrontMatter({ ...base, access: [{ id: 'Gare', label: 'G', summary: 'S' }] })).toThrow('access[0].id');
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
