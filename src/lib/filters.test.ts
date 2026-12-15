import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { activeCount, allowedErrors, applyFilters, editDistance, emptyFilters, FACETS, facetsFor, fromQuery, normalize, optionCounts, toggle, toQuery } from './filters';
import type { RouteSummary } from './types';

// These tests cover the rating facets too: show them, whatever the site setting.
vi.mock('./features', () => ({ SHOW_FFRANDO: true }));

const route = (over: Partial<RouteSummary>): RouteSummary => ({
  slug: 'x', title: 'X', summary: '', commune: 'Nancy', duration: 120, loop: true,
  distanceKm: 10, gain: 300, loss: 300, minEle: 200, maxEle: 400,
  ffrando: { effort: 2, technicite: 1, risque: 1 }, tags: [], months: [],
  start: { lat: 48, lon: 6, label: '' }, bbox: [6, 48, 6.1, 48.1], line: [], cover: null, variants: [],
  ...over,
});

const A = route({ slug: 'a', title: "Cité d'Affrique", commune: 'Houdemont', distanceKm: 12.7, gain: 260, duration: 210, tags: ['forêt'] });
const B = route({ slug: 'b', title: 'Circuit B', commune: 'Chavigny', distanceKm: 9.4, gain: 206, duration: 175, ffrando: { effort: 1, technicite: 1, risque: 1 } });
const C = route({ slug: 'c', title: 'Circuit C', commune: 'Chaligny', distanceKm: 18, gain: 800, duration: 300, loop: false, ffrando: null, variants: [{ id: 'v', title: 'V', line: null }] });
const ALL = [A, B, C];
const slugs = (rs: RouteSummary[]) => rs.map((r) => r.slug);

describe('normalize', () => {
  it('drops accents, case and extra spaces', () => {
    expect(normalize('  Cité  d’Affrique ÉTÉ ')).toBe('cite d’affrique ete');
  });
});

describe('applyFilters', () => {
  it('keeps everything with no filter', () => {
    expect(slugs(applyFilters(ALL, emptyFilters()))).toEqual(['a', 'b', 'c']);
  });

  it('searches text without accents, every word must match', () => {
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), q: 'cite' }))).toEqual(['a']);
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), q: 'foret houdemont' }))).toEqual(['a']);
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), q: 'foret chavigny' }))).toEqual([]);
  });

  it('combines options of one facet with OR', () => {
    const f = { ...emptyFilters(), facets: { km: ['1', '3'] } }; // 8-12 km or > 16 km
    expect(slugs(applyFilters(ALL, f))).toEqual(['b', 'c']);
  });

  it('combines facets with AND', () => {
    const f = { ...emptyFilters(), facets: { km: ['1', '2'], effort: ['2'] } };
    expect(slugs(applyFilters(ALL, f))).toEqual(['a']);
  });

  it('excludes routes without rating from rating filters', () => {
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), facets: { risque: ['1'] } }))).toEqual(['a', 'b']);
  });

  it('keeps only routes with a variant', () => {
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), variants: true }))).toEqual(['c']);
  });

  it('filters loops and communes', () => {
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), loop: true }))).toEqual(['a', 'b']);
    expect(slugs(applyFilters(ALL, { ...emptyFilters(), commune: ['Chaligny', 'Chavigny'] }))).toEqual(['b', 'c']);
  });
});

describe('facetsFor', () => {
  it('leaves out the three rating facets when the ratings are hidden', () => {
    expect(facetsFor(false).map((f) => f.key)).toEqual(['km', 'dplus', 'duree']);
    expect(facetsFor(true).map((f) => f.key)).toEqual(['km', 'dplus', 'duree', 'effort', 'tech', 'risque']);
  });
});

describe('ranges', () => {
  it('puts a value on an edge into the upper range', () => {
    const km = FACETS.find((f) => f.key === 'km')!;
    const at12 = route({ distanceKm: 12 });
    expect(km.options.filter((o) => o.test(at12)).map((o) => o.label)).toEqual(['12–16 km']);
  });

  it('labels durations in hours', () => {
    expect(FACETS.find((f) => f.key === 'duree')!.options.map((o) => o.label)).toEqual(['< 2 h', '2–3 h', '3–4 h', '> 4 h']);
  });
});

describe('optionCounts', () => {
  it('counts each option with the other facets applied, not its own', () => {
    const f = { ...emptyFilters(), facets: { km: ['1'], effort: ['1'] } };
    const c = optionCounts(ALL, f);
    // km counts ignore the km selection but keep effort=1 (only B)
    expect(c.km).toEqual({ '0': 0, '1': 1, '2': 0, '3': 0 });
    // effort counts ignore the effort selection but keep km=8-12 (only B)
    expect(c.effort['1']).toBe(1);
    expect(c.effort['2']).toBe(0);
    expect(c.commune).toEqual({ Chavigny: 1 });
  });
});

describe('query string', () => {
  it('round-trips a state', () => {
    const f = { q: 'forêt', loop: true, variants: true, commune: ['Houdemont'], facets: { km: ['2', '1'], effort: ['3'] } };
    const q = toQuery(f);
    expect(q).toBe('q=for%C3%AAt&boucle=1&variantes=1&commune=Houdemont&km=1%2C2&effort=3');
    expect(fromQuery(q)).toEqual({ ...f, facets: { km: ['1', '2'], effort: ['3'] } });
  });

  it('gives an empty string for no filters and ignores unknown values', () => {
    expect(toQuery(emptyFilters())).toBe('');
    expect(fromQuery('?km=9,1&zzz=1&effort=')).toEqual({ ...emptyFilters(), facets: { km: ['1'] } });
  });
});

describe('helpers', () => {
  it('counts active filters without the search text', () => {
    expect(activeCount({ q: 'x', loop: true, variants: true, commune: ['A'], facets: { km: ['1', '2'] } })).toBe(5);
  });

  it('toggles an id', () => {
    expect(toggle(['1'], '2')).toEqual(['1', '2']);
    expect(toggle(['1', '2'], '1')).toEqual(['2']);
    expect(toggle(undefined, '1')).toEqual(['1']);
  });
});

describe('fuzzy search', () => {
  it('measures edits, with swaps as one edit', () => {
    expect(editDistance('chaligny', 'chaligny')).toBe(0);
    expect(editDistance('chaligy', 'chaligny')).toBe(1);
    expect(editDistance('chlaigny', 'chaligny')).toBe(1); // swap
    expect(editDistance('abc', 'xyz')).toBe(3);
    expect(editDistance('abcdef', 'a', 2)).toBe(3); // stops early above max
  });

  it('allows more errors in longer words', () => {
    expect([allowedErrors('le'), allowedErrors('fort'), allowedErrors('houdemont')]).toEqual([0, 1, 2]);
  });

  it('finds routes despite small mistakes', () => {
    const f = (q: string) => slugs(applyFilters(ALL, { ...emptyFilters(), q }));
    expect(f('houdemond')).toEqual(['a']); // typo
    expect(f('chavginy')).toEqual(['b']); // swapped letters
    expect(f('afrique')).toEqual(['a']); // missing letter
    expect(f('chalig')).toEqual(['c']); // start of a word, exact
    expect(f('chaliny')).toEqual(['c']); // start of a word with a typo
    expect(f('zzzz')).toEqual([]);
  });

  it('does not match short words loosely', () => {
    const f = (q: string) => slugs(applyFilters(ALL, { ...emptyFilters(), q }));
    expect(f('cxt')).toEqual([]);
  });
});
