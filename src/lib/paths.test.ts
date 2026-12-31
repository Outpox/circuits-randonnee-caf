import { describe, expect, it } from 'vitest';
import { findPath, MAIN_PATH, routePaths } from './paths';
import type { RouteDetail, VariantDetail } from './types';

const variant = (id: string, withGpx: boolean): VariantDetail => ({
  id,
  title: `Variante ${id}`,
  summary: '',
  line: withGpx ? [[6, 48]] : null,
  distanceKm: withGpx ? 8.5 : 9,
  gain: withGpx ? 200 : null,
  loss: withGpx ? 200 : null,
  minEle: withGpx ? 250 : null,
  maxEle: withGpx ? 400 : null,
  duration: null,
  track: withGpx ? [[6, 48], [6.1, 48.1]] : null,
  profile: withGpx ? [[0, 250, 6, 48], [8.5, 260, 6.1, 48.1]] : null,
  download: null,
  waymark: { marks: [{ shape: 'chevalet', color: 'bleu' }], label: 'chevalet bleu' },
  start: id === 'c' ? { lat: 48.1, lon: 6.1, label: 'Carrefour' } : null,
});

const route = {
  distanceKm: 12.3,
  gain: 312,
  loss: 312,
  minEle: 247,
  maxEle: 403,
  duration: 210,
  start: { lat: 48, lon: 6, label: 'Mairie' },
  track: [[6, 48]],
  profile: [[0, 260, 6, 48]],
  downloads: [
    { kind: 'pdf', label: 'Topoguide', href: 'g.pdf', bytes: 1 },
    { kind: 'gpx', label: 'Trace GPX', href: 't.gpx', bytes: 1 },
  ],
  variants: [variant('a', true), variant('b', false), variant('c', true)],
  waymark: { marks: [{ shape: 'disque', color: 'bleu' }], label: 'disque bleu' },
} as unknown as RouteDetail;

describe('routePaths', () => {
  it('gives each path its own waymark', () => {
    expect(routePaths(route).map((p) => p.waymark?.label)).toEqual(['disque bleu', 'chevalet bleu', 'chevalet bleu']);
  });

  it('gives a variant its own start, else the start of the route', () => {
    expect(routePaths(route).map((p) => p.start.label)).toEqual(['Mairie', 'Mairie', 'Carrefour']);
  });

  it('puts the main route first, with its GPX download', () => {
    const [main] = routePaths(route);
    expect(main.id).toBe(MAIN_PATH);
    expect(main.title).toBe('Circuit complet');
    expect(main.duration).toBe(210);
    expect(main.download?.href).toBe('t.gpx');
  });

  it('keeps any number of variants, in order, and skips those without a GPX', () => {
    expect(routePaths(route).map((p) => p.id)).toEqual(['', 'a', 'c']);
  });
});

describe('findPath', () => {
  const paths = routePaths(route);
  it('finds a variant by id', () => expect(findPath(paths, 'c').id).toBe('c'));
  it('falls back to the main route', () => {
    expect(findPath(paths, 'b').id).toBe(''); // no GPX: not a path
    expect(findPath(paths, 'old-link').id).toBe('');
    expect(findPath(paths, null).id).toBe('');
  });
});
