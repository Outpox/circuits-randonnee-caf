import { describe, expect, it } from 'vitest';
import { officialFigures, scaleProfile } from './figures.ts';
import type { TrackStats } from './gpx.ts';

const st = { distance: 12340, gain: 290, loss: 288 } as TrackStats;

describe('officialFigures', () => {
  it('uses the GPX values when the guide gives none', () => {
    expect(officialFigures(st, {}, true)).toEqual({ distanceKm: 12.3, gain: 290, loss: 288, kmScale: 1 });
  });

  it('uses the guide values, and D- = D+ on a loop', () => {
    const f = officialFigures(st, { distanceKm: 12.3, gain: 277 }, true);
    expect([f.distanceKm, f.gain, f.loss]).toEqual([12.3, 277, 277]);
    expect(f.kmScale).toBeCloseTo(12.3 / 12.34, 6);
  });

  it('keeps the GPX D- for a one-way route, unless the guide gives one', () => {
    expect(officialFigures(st, { gain: 277 }, false).loss).toBe(288);
    expect(officialFigures(st, { gain: 277, loss: 150 }, false).loss).toBe(150);
  });
});

describe('scaleProfile', () => {
  it('stretches the distances to end at the guide distance', () => {
    expect(scaleProfile([[0, 1, 6, 48], [10, 2, 6.1, 48.1]], 1.29)).toEqual([[0, 1, 6, 48], [12.9, 2, 6.1, 48.1]]);
  });
});
