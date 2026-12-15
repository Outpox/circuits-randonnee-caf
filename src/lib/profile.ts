import type { ProfilePoint } from './types';

/** Axes of the elevation profile: elevation range and ticks, distance range and ticks. */
export interface ProfileScale {
  yMin: number;
  yMax: number;
  yTicks: number[];
  xMax: number;
  xTicks: number[];
}

/** The smallest step of `steps` that gives at most `maxTicks` intervals over `range`. */
export function niceStep(range: number, maxTicks: number, steps: number[]): number {
  return steps.find((s) => range / s <= maxTicks) ?? steps[steps.length - 1];
}

const Y_STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000];
/** Equal parts of the distance axis. Even, so that a phone can show every second label. */
export const X_PARTS = 6;
/** A flat route must look flat: the elevation axis shows at least this range. */
const MIN_Y_RANGE = 100;

export function profileScale(profile: ProfilePoint[]): ProfileScale {
  const eles = profile.map((p) => p[1]);
  let lo = Math.min(...eles);
  let hi = Math.max(...eles);
  if (hi - lo < MIN_Y_RANGE) {
    const mid = (hi + lo) / 2;
    lo = mid - MIN_Y_RANGE / 2;
    hi = mid + MIN_Y_RANGE / 2;
  }
  const yStep = niceStep(hi - lo, 4, Y_STEPS);
  const yMin = Math.floor(lo / yStep) * yStep;
  const yMax = Math.ceil(hi / yStep) * yStep;
  const yTicks: number[] = [];
  for (let y = yMin; y <= yMax; y += yStep) yTicks.push(y);

  const xMax = profile[profile.length - 1][0];
  // The start, the total, and equal steps between them (a phone shows every second one).
  const xTicks: number[] = [];
  for (let k = 0; k <= X_PARTS; k++) xTicks.push(Math.round(((xMax * k) / X_PARTS) * 10 + 1e-9) / 10); // 1e-9: 6.35 must round up, not to 6.3
  return { yMin, yMax, yTicks, xMax, xTicks };
}

/** Position of a point in percent of the plot: x from the left, y from the top. */
export function toPercent(p: ProfilePoint, s: ProfileScale): { x: number; y: number } {
  return {
    x: s.xMax ? (p[0] / s.xMax) * 100 : 0,
    y: (1 - (p[1] - s.yMin) / (s.yMax - s.yMin)) * 100,
  };
}

/** SVG paths in a 1000 x 100 box (the SVG stretches to the plot): the line, and the area under it. */
export function profilePaths(profile: ProfilePoint[], s: ProfileScale): { line: string; area: string } {
  const pts = profile.map((p) => {
    const { x, y } = toPercent(p, s);
    return `${(x * 10).toFixed(1)},${y.toFixed(2)}`;
  });
  const line = `M${pts.join('L')}`;
  return { line, area: `${line}L1000,100L0,100Z` };
}

/** Index of the profile point nearest to a distance in km (the points are at equal distance). */
export function nearestByKm(profile: ProfilePoint[], km: number): number {
  const n = profile.length;
  const total = profile[n - 1][0];
  if (!total) return 0;
  return Math.max(0, Math.min(n - 1, Math.round((km / total) * (n - 1))));
}

/** Index of the profile point nearest to a map position. */
export function nearestByPosition(profile: ProfilePoint[], lon: number, lat: number): number {
  const k = Math.cos((lat * Math.PI) / 180); // a degree of longitude is shorter than a degree of latitude
  let best = 0;
  let bestD = Infinity;
  profile.forEach((p, i) => {
    const d = ((p[2] - lon) * k) ** 2 + (p[3] - lat) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/**
 * Where the guide's steps fall on a profile: for each step, in number order,
 * the first pass of the path within `maxM` metres, from the previous step on.
 * The first pass, not the nearest point: on a loop the start is also the end,
 * and a path can use the same way twice. A step that the path never passes
 * (a step of another variant) is left out.
 */
export function stepsOnProfile(profile: ProfilePoint[], steps: { n: number; lat: number; lon: number }[], maxM = 150): { n: number; i: number }[] {
  const out: { n: number; i: number }[] = [];
  let from = 0;
  for (const s of steps) {
    const k = Math.cos((s.lat * Math.PI) / 180);
    const dist = (p: ProfilePoint) => Math.hypot((p[2] - s.lon) * k, p[3] - s.lat) * 111_320;
    let best = -1;
    for (let i = from; i < profile.length; i++) {
      const d = dist(profile[i]);
      if (d <= maxM) {
        if (best < 0 || d < dist(profile[best])) best = i;
      } else if (best >= 0) break; // end of the first pass
    }
    if (best < 0) continue;
    out.push({ n: s.n, i: best });
    from = best;
  }
  return out;
}
