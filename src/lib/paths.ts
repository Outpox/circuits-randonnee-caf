import type { Download, LonLat, ProfilePoint, RouteDetail, StartPoint } from './types';
import type { Waymark } from './waymark';

/**
 * One way to walk a route: the main route, or one of its variants. A route
 * page shows one path at a time (map, profile, figures); the others stay on
 * the map, dashed, and a click selects them.
 */
export interface RoutePath {
  /** "" for the main route, else the variant id (also used in the URL: ?variante=<id>). */
  id: string;
  title: string;
  /** What differs from the main route; null for the main route. */
  summary: string | null;
  distanceKm: number;
  gain: number;
  loss: number;
  minEle: number;
  maxEle: number;
  /** Walking time in minutes; null when the guide gives none. */
  duration: number | null;
  track: LonLat[];
  profile: ProfilePoint[];
  download: Download | null;
  /** Painted signs of this path; null when unknown. */
  waymark: Waymark | null;
  /** A variant can start at another place than the route. */
  start: StartPoint;
}

export const MAIN_PATH = '';

/** The main route first, then each variant that has its GPX (a variant without one cannot be drawn). */
export function routePaths(r: RouteDetail): RoutePath[] {
  const main: RoutePath = {
    id: MAIN_PATH,
    title: 'Circuit complet',
    summary: null,
    distanceKm: r.distanceKm,
    gain: r.gain,
    loss: r.loss,
    minEle: r.minEle,
    maxEle: r.maxEle,
    duration: r.duration,
    track: r.track,
    profile: r.profile,
    download: r.downloads.find((d) => d.kind === 'gpx') ?? null,
    waymark: r.waymark,
    start: r.start,
  };
  const variants: RoutePath[] = [];
  for (const v of r.variants) {
    if (!v.track || !v.profile || v.distanceKm == null || v.gain == null || v.loss == null || v.minEle == null || v.maxEle == null) continue;
    variants.push({
      id: v.id,
      title: v.title,
      summary: v.summary,
      distanceKm: v.distanceKm,
      gain: v.gain,
      loss: v.loss,
      minEle: v.minEle,
      maxEle: v.maxEle,
      duration: v.duration,
      track: v.track,
      profile: v.profile,
      download: v.download,
      waymark: v.waymark,
      start: v.start ?? r.start,
    });
  }
  return [main, ...variants];
}

/** The path with this id; the main route for an unknown or missing id (an old link, for example). */
export function findPath(paths: RoutePath[], id: string | null | undefined): RoutePath {
  return paths.find((p) => p.id === id) ?? paths[0];
}
