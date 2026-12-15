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
const X_STEPS = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50];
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
  const xStep = niceStep(xMax, 6, X_STEPS);
  const xTicks: number[] = [];
  // Round ticks, then the total distance at the right end. A round tick too near
  // the end (the last 25 %) is left out: on a phone its label would hit the total.
  for (let k = 0; k * xStep <= xMax * 0.75; k++) xTicks.push(Math.round(k * xStep * 10) / 10);
  xTicks.push(Math.round(xMax * 10) / 10);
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
