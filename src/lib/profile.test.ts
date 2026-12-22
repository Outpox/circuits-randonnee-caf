import { describe, expect, it } from 'vitest';
import { isMinorTick, nearestByKm, nearestByPosition, niceStep, profilePaths, profileScale, stepsOnProfile, toPercent } from './profile';
import type { ProfilePoint } from './types';

/** A profile of n points at equal distance up to `km`, with the given elevations repeated. */
const make = (km: number, eles: number[]): ProfilePoint[] =>
  eles.map((e, i) => [(km * i) / (eles.length - 1), e, 6 + i * 0.001, 48 + i * 0.001]);

describe('profileScale', () => {
  it('picks round elevation and distance ticks', () => {
    const s = profileScale(make(12.7, [267, 300, 422, 350, 267]));
    expect(s.yTicks).toEqual([250, 300, 350, 400, 450]);
    expect([s.yMin, s.yMax]).toEqual([250, 450]);
    expect(s.xTicks).toEqual([0, 2, 4, 6, 8, 10, 12.7]); // round steps, then the total
    expect(s.xMax).toBe(12.7);
  });

  it('ends the distance axis with the total, and leaves out a step too close to it', () => {
    expect(profileScale(make(10.7, [200, 300])).xTicks).toEqual([0, 2, 4, 6, 8, 10.7]);
    expect(profileScale(make(12, [200, 300])).xTicks).toEqual([0, 2, 4, 6, 8, 10, 12]);
    expect(profileScale(make(6.7, [200, 300])).xTicks).toEqual([0, 1, 2, 3, 4, 5, 6, 6.7]);
  });

  it('leaves out every second label on a phone, and one too near the total', () => {
    const s = profileScale(make(14.9, [200, 300]));
    expect(s.xTicks.filter((_, i) => !isMinorTick(i, s))).toEqual([0, 4, 8, 14.9]);
  });

  it('shows at least 100 m of elevation, so a flat route looks flat', () => {
    const s = profileScale(make(4, [200, 205, 210]));
    expect(s.yMax - s.yMin).toBeGreaterThanOrEqual(100);
    expect(s.yMin).toBeLessThanOrEqual(200);
    expect(s.yMax).toBeGreaterThanOrEqual(210);
  });

  it('niceStep takes the smallest step with few enough intervals', () => {
    expect(niceStep(155, 4, [10, 20, 25, 50, 100])).toBe(50);
    expect(niceStep(30, 4, [10, 20])).toBe(10);
    expect(niceStep(9999, 4, [10, 20])).toBe(20);
  });
});

describe('profile geometry', () => {
  const p = make(10, [100, 200, 100]);
  const s = profileScale(p);

  it('places points in percent of the plot', () => {
    expect(toPercent(p[0], s)).toEqual({ x: 0, y: 100 });
    expect(toPercent(p[1], s)).toEqual({ x: 50, y: 0 });
  });

  it('draws the line and closes the area at the bottom', () => {
    const { line, area } = profilePaths(p, s);
    expect(line).toBe('M0.0,100.00L500.0,0.00L1000.0,100.00');
    expect(area.endsWith('L1000,100L0,100Z')).toBe(true);
  });
});

describe('nearest point', () => {
  const p = make(10, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); // one point per km

  it('by distance, inside the route', () => {
    expect(nearestByKm(p, 3.4)).toBe(3);
    expect(nearestByKm(p, -5)).toBe(0);
    expect(nearestByKm(p, 99)).toBe(10);
  });

  it('by map position', () => {
    expect(nearestByPosition(p, 6.0071, 48.0069)).toBe(7);
  });
});

describe('stepsOnProfile', () => {
  // A loop along a line of longitude: out north, back south to the start. About 111 m per 0.001°.
  const lat = [0, 0.001, 0.002, 0.003, 0.004, 0.003, 0.002, 0.001, 0];
  const loop: ProfilePoint[] = lat.map((y, i) => [i / 10, 200, 6, 48 + y]);
  const step = (n: number, y: number) => ({ n, lat: 48 + y, lon: 6 });

  it('takes the first pass of each step, in order', () => {
    // Step 1 is the start and also the end; step 2 is passed going out and coming back.
    expect(stepsOnProfile(loop, [step(1, 0), step(2, 0.002), step(3, 0.004)])).toEqual([
      { n: 1, i: 0 },
      { n: 2, i: 2 },
      { n: 3, i: 4 },
    ]);
  });

  it('takes the way back for a step after the far point', () => {
    expect(stepsOnProfile(loop, [step(1, 0), step(2, 0.004), step(3, 0.001)])).toEqual([
      { n: 1, i: 0 },
      { n: 2, i: 4 },
      { n: 3, i: 7 },
    ]);
  });

  it('leaves out a step that the path never passes', () => {
    expect(stepsOnProfile(loop, [step(1, 0), { n: 2, lat: 48.002, lon: 6.01 }, step(3, 0.004)]).map((s) => s.n)).toEqual([1, 3]);
  });
});
