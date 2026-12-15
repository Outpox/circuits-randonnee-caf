import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { haversine, type TrackPoint } from './gpx.ts';

/**
 * Elevations from the IGN terrain model (RGE ALTI), in place of the GPX ones.
 * GPX elevations come from GPS or from a coarse model, and they add false
 * climbs. The build resamples each trace every STEP_M metres and asks the IGN
 * service for the elevation of each point. The answers stay in a cache file in
 * the repository: a build calls IGN only for a new or changed trace.
 */
export const STEP_M = 20;
/** Gain threshold (m) for IGN elevations: the model is smooth, so it needs less than GPS. */
export const IGN_GAIN_THRESHOLD = 2;

const SERVICE = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json';
const BATCH = 150;
/** Neutral client name: no contact details (see the README). */
const USER_AGENT = 'caf-nancy-sentiers-build';
/** IGN gives this value for a point outside its data. */
const NO_DATA = -99999;

/** Points every `step` metres along the line, the first and the last included. Elevations are null. */
export function resample(points: TrackPoint[], step = STEP_M): TrackPoint[] {
  const out: TrackPoint[] = [{ lat: points[0].lat, lon: points[0].lon, ele: null }];
  let next = step; // distance of the next point from the start
  let done = 0; // distance at points[i - 1]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const d = haversine(a, b);
    while (d > 0 && next <= done + d) {
      const f = (next - done) / d;
      out.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, ele: null });
      next += step;
    }
    done += d;
  }
  const last = points[points.length - 1];
  const end = out[out.length - 1];
  if (haversine(end, last) > 1) out.push({ lat: last.lat, lon: last.lon, ele: null });
  return out;
}

/** Cache key: the coordinates (6 decimals, about 10 cm) of the resampled points. */
export function cacheKey(points: TrackPoint[]): string {
  const h = createHash('sha256');
  for (const p of points) h.update(`${p.lat.toFixed(6)},${p.lon.toFixed(6)};`);
  return h.digest('hex').slice(0, 16);
}

export class ElevationCache {
  private data: Record<string, number[]>;
  private used = new Set<string>();
  private changed = false;
  private file: string;

  constructor(file: string) {
    this.file = file;
    this.data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  }

  /**
   * The resampled trace with IGN elevations, or null if the service fails and
   * the cache has no entry (the caller then keeps the GPX elevations).
   */
  async elevate(points: TrackPoint[]): Promise<{ points: TrackPoint[] } | { error: string }> {
    const rs = resample(points);
    const key = cacheKey(rs);
    this.used.add(key);
    let z = this.data[key];
    if (!z) {
      try {
        z = await fetchElevations(rs);
      } catch (e) {
        return { error: (e as Error).message };
      }
      this.data[key] = z;
      this.changed = true;
    }
    return { points: rs.map((p, i) => ({ ...p, ele: z[i] })) };
  }

  /** Writes the cache, without the entries of traces that no longer exist. Only after a full build. */
  save(): void {
    for (const k of Object.keys(this.data)) if (!this.used.has(k)) { delete this.data[k]; this.changed = true; }
    if (!this.changed) return;
    const sorted = Object.fromEntries(Object.keys(this.data).sort().map((k) => [k, this.data[k]]));
    // One trace per line: small diffs when a trace changes.
    const body = Object.entries(sorted).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
    writeFileSync(this.file, `{\n${body}\n}\n`);
  }
}

async function fetchElevations(points: TrackPoint[]): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < points.length; i += BATCH) {
    const b = points.slice(i, i + BATCH);
    const q = new URLSearchParams({
      lon: b.map((p) => p.lon.toFixed(6)).join('|'),
      lat: b.map((p) => p.lat.toFixed(6)).join('|'),
      resource: 'ign_rge_alti_wld',
      zonly: 'true',
    });
    const r = await fetch(`${SERVICE}?${q}`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`IGN elevation service: HTTP ${r.status}`);
    const z = ((await r.json()) as { elevations: number[] }).elevations;
    if (z.length !== b.length || z.some((e) => typeof e !== 'number' || e <= NO_DATA)) throw new Error('IGN elevation service: no data for some points');
    out.push(...z.map((e) => Math.round(e * 10) / 10));
    if (i + BATCH < points.length) await new Promise((s) => setTimeout(s, 200)); // low request rate
  }
  return out;
}
