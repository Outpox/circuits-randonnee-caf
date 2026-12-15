import { describe, expect, it } from 'vitest';
import { cacheKey, resample } from './elevation.ts';
import { haversine } from './gpx.ts';

// About 111 m north, then 111 m east.
const line = [
  { lat: 48.6, lon: 6.1, ele: 300 },
  { lat: 48.601, lon: 6.1, ele: 310 },
  { lat: 48.601, lon: 6.1015, ele: 305 },
];

describe('resample', () => {
  it('puts a point every 20 m, and keeps the first and the last point', () => {
    const r = resample(line, 20);
    expect(r[0]).toEqual({ lat: 48.6, lon: 6.1, ele: null });
    expect(r.at(-1)).toMatchObject({ lat: 48.601, lon: 6.1015 });
    // Along the straight first part (111 m): 20 m between points. At the corner the chord is shorter.
    for (let i = 1; i <= 5; i++) expect(haversine(r[i - 1], r[i])).toBeCloseTo(20, 0);
    expect(r.length).toBe(13); // 0, 20 ... 220 m, then the end (about 222 m)
  });

  it('gives the same key for the same trace, another key for a moved point', () => {
    const k = cacheKey(resample(line));
    expect(cacheKey(resample(line))).toBe(k);
    expect(cacheKey(resample([line[0], { ...line[1], lat: 48.6011 }, line[2]]))).not.toBe(k);
  });
});
