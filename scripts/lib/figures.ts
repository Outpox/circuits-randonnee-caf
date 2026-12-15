import type { ProfilePoint } from '../../src/lib/types.ts';
import { round, type TrackStats } from './gpx.ts';

/**
 * Climbs and descents smaller than this (metres) are not counted in the GPX
 * values: GPS and terrain-model noise. 5 m is the closest to the club guides
 * (compared on 10 traces, 2026-12-15).
 */
export const GAIN_THRESHOLD = 5;

export interface Figures {
  distanceKm: number;
  gain: number;
  loss: number;
  /** Guide distance / GPX distance: the profile distances are multiplied by it. */
  kmScale: number;
}

/**
 * The figures shown on the site: the club guide values when index.md gives
 * them, else the values from the GPX. On a loop, a guide D+ without a guide
 * D- gives D- = D+ (a loop ends at its start).
 */
export function officialFigures(st: TrackStats, guide: { distanceKm?: number; gain?: number; loss?: number }, loop: boolean): Figures {
  const gpxKm = st.distance / 1000;
  const distanceKm = guide.distanceKm ?? round(gpxKm, 1);
  const gain = guide.gain ?? st.gain;
  const loss = guide.loss ?? (guide.gain != null && loop ? guide.gain : st.loss);
  return { distanceKm, gain, loss, kmScale: guide.distanceKm && gpxKm > 0 ? guide.distanceKm / gpxKm : 1 };
}

/** The profile with its distances multiplied by `k` (to end at the guide distance). */
export function scaleProfile(profile: ProfilePoint[], k: number): ProfilePoint[] {
  if (k === 1) return profile;
  return profile.map(([km, ele, lon, lat]) => [round(km * k, 3), ele, lon, lat]);
}
