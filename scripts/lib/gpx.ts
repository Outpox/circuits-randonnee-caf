import { XMLParser } from 'fast-xml-parser';
import type { LonLat, ProfilePoint } from '../../src/lib/types.ts';

export interface TrackPoint {
  lat: number;
  lon: number;
  ele: number | null;
}

/** A waypoint (<wpt>). In the club's files: the guide's step number as name. */
export interface Waypoint {
  name: string | null;
  lat: number;
  lon: number;
}

export interface ParsedGpx {
  name: string | null;
  desc: string | null;
  points: TrackPoint[];
  waypoints: Waypoint[];
}

const ARRAY_TAGS = new Set(['trk', 'trkseg', 'trkpt', 'rte', 'rtept', 'wpt']);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (tag) => ARRAY_TAGS.has(tag),
});

function toPoint(p: Record<string, unknown>): TrackPoint {
  const lat = Number(p['@lat']);
  const lon = Number(p['@lon']);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error(`Invalid GPX point: lat=${p['@lat']} lon=${p['@lon']}`);
  }
  const raw = p.ele;
  const ele = raw === undefined || raw === '' ? null : Number(raw);
  return { lat, lon, ele: Number.isFinite(ele) ? ele : null };
}

function text(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  return null;
}

/** Reads all track segments (or, if none, all routes) as one ordered line. */
export function parseGpx(xml: string): ParsedGpx {
  const doc = parser.parse(xml);
  const gpx = doc.gpx;
  if (!gpx) throw new Error('Not a GPX document');

  const points: TrackPoint[] = [];
  for (const trk of gpx.trk ?? []) {
    for (const seg of trk.trkseg ?? []) {
      for (const p of seg.trkpt ?? []) points.push(toPoint(p));
    }
  }
  if (points.length === 0) {
    for (const rte of gpx.rte ?? []) {
      for (const p of rte.rtept ?? []) points.push(toPoint(p));
    }
  }
  if (points.length < 2) throw new Error('GPX has fewer than 2 points');

  return {
    name: text(gpx.metadata?.name) ?? text(gpx.trk?.[0]?.name),
    desc: text(gpx.metadata?.desc) ?? text(gpx.trk?.[0]?.desc),
    points,
    waypoints: (gpx.wpt ?? []).map((w: Record<string, unknown>) => {
      const { lat, lon } = toPoint(w);
      return { name: text(w.name), lat, lon };
    }),
  };
}

/** The steps of the guide: the waypoints named with a number, in number order. */
export function stepsFrom(waypoints: Waypoint[]): { n: number; lat: number; lon: number }[] {
  return waypoints
    .filter((w) => w.name !== null && /^\d+$/.test(w.name))
    .map((w) => ({ n: Number(w.name), lat: round(w.lat, 5), lon: round(w.lon, 5) }))
    .sort((a, b) => a.n - b.n);
}

const EARTH_RADIUS_M = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cumulative distance in metres at each point. */
export function cumulativeDistances(points: TrackPoint[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + haversine(points[i - 1], points[i]));
  return out;
}

export interface TrackStats {
  distance: number;
  gain: number;
  loss: number;
  minEle: number;
  maxEle: number;
  bbox: [number, number, number, number];
  loop: boolean;
}

/**
 * Elevation gain uses a hysteresis threshold: a change counts only once it
 * passes `threshold` metres from the last counted level. This removes GPS
 * and DEM noise, which otherwise inflates D+ on flat forest paths.
 */
export function computeStats(points: TrackPoint[], threshold = 3, loopGap = 200): TrackStats {
  const dist = cumulativeDistances(points);
  let gain = 0;
  let loss = 0;
  let ref: number | null = null;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;

  for (const p of points) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon);
    s = Math.min(s, p.lat); n = Math.max(n, p.lat);
    if (p.ele === null) continue;
    minEle = Math.min(minEle, p.ele);
    maxEle = Math.max(maxEle, p.ele);
    if (ref === null) { ref = p.ele; continue; }
    const d = p.ele - ref;
    if (d >= threshold) { gain += d; ref = p.ele; }
    else if (-d >= threshold) { loss -= d; ref = p.ele; }
  }

  if (minEle === Infinity) throw new Error('GPX has no elevation data');

  return {
    distance: dist[dist.length - 1],
    gain: Math.round(gain),
    loss: Math.round(loss),
    minEle: Math.round(minEle),
    maxEle: Math.round(maxEle),
    bbox: [w, s, e, n],
    loop: haversine(points[0], points[points.length - 1]) <= loopGap,
  };
}

/**
 * Douglas-Peucker simplification. Works on a local equirectangular
 * projection, so `tolerance` is in metres.
 */
export function simplify(points: TrackPoint[], tolerance: number): LonLat[] {
  if (points.length <= 2) return points.map((p) => [p.lon, p.lat]);
  const lat0 = rad(points[0].lat);
  const xy = points.map((p) => [rad(p.lon) * Math.cos(lat0) * EARTH_RADIUS_M, rad(p.lat) * EARTH_RADIUS_M]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];

  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      let d: number;
      if (len2 === 0) d = Math.hypot(px - ax, py - ay);
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tolerance) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }

  const out: LonLat[] = [];
  points.forEach((p, i) => { if (keep[i]) out.push([round(p.lon, 5), round(p.lat, 5)]); });
  return out;
}

/**
 * Elevation profile: `samples` points at equal distance, linear interpolation.
 * Each point is [km from the start, elevation in m, lon, lat]: the position
 * lets the route page show the point on the map.
 */
export function elevationProfile(points: TrackPoint[], samples = 200): ProfilePoint[] {
  const withEle = points.filter((p) => p.ele !== null);
  if (withEle.length < 2) return [];
  const dist = cumulativeDistances(withEle);
  const total = dist[dist.length - 1];
  const out: ProfilePoint[] = [];
  let j = 0;
  for (let k = 0; k < samples; k++) {
    const target = (total * k) / (samples - 1);
    while (j < dist.length - 2 && dist[j + 1] < target) j++;
    const span = dist[j + 1] - dist[j];
    const t = span === 0 ? 0 : (target - dist[j]) / span;
    const a = withEle[j], b = withEle[j + 1];
    const lerp = (x: number, y: number) => x + t * (y - x);
    out.push([round(target / 1000, 3), Math.round(lerp(a.ele!, b.ele!)), round(lerp(a.lon, b.lon), 5), round(lerp(a.lat, b.lat), 5)]);
  }
  return out;
}

/** Copy of the GPX for public download, without timestamps. */
export function stripTimes(xml: string): string {
  return xml.replace(/[ \t]*<time>[^<]*<\/time>\r?\n?/g, '');
}

export function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}
