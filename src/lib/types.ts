import type { Difficulty } from './difficulty';
import type { Waymark } from './waymark';

/** [longitude, latitude], GeoJSON order. */
export type LonLat = [number, number];
/** One point of the elevation profile: [km from the start, elevation in m, lon, lat]. */
export type ProfilePoint = [number, number, number, number];

/**
 * One photo, made by the content build in several widths (WebP).
 * `src` is the middle size; `srcset` lists all of them for the browser to pick.
 */
export interface Photo {
  src: string;
  srcset: string;
  width: number;
  height: number;
  /** Main colour, shown while the image loads. */
  color: string;
  /** Short text from the file name, for the alt text and the caption. */
  caption: string;
}

/** An alternative way along part of a route. */
/** A start point of a walk. */
export interface StartPoint {
  lat: number;
  lon: number;
  label: string;
}

/** A link path from another start point to the route. Not a walk of its own: the map shows it, no choice in "Parcours". */
export interface AccessPath {
  id: string;
  start: StartPoint;
  /** Where it joins the route. */
  summary: string;
  /** One way. */
  distanceKm: number;
  track: LonLat[];
  download: Download;
}

export interface VariantSummary {
  id: string;
  title: string;
  /** Coarse line for the overview map; null while the GPX is missing. */
  line: LonLat[] | null;
}

/**
 * A variant is a full route of its own (its GPX goes from the start to the
 * end), which shares part of its way with the main route.
 */
export interface VariantDetail extends VariantSummary {
  summary: string;
  distanceKm: number | null;
  gain: number | null;
  /** The fields below are null while the GPX is missing. */
  loss: number | null;
  minEle: number | null;
  maxEle: number | null;
  /** Walking time in minutes, from the guide; null when it gives none. */
  duration: number | null;
  /** Detailed line for the route map. */
  track: LonLat[] | null;
  profile: ProfilePoint[] | null;
  download: Download | null;
  /** Painted signs to follow; null when the club list gives none. */
  waymark: Waymark | null;
  /** Its own start point; null when it starts where the route starts. */
  start: StartPoint | null;
}

export interface Download {
  kind: 'gpx' | 'pdf';
  label: string;
  href: string;
  bytes: number;
}

/** What the home page needs for every route: kept small, loaded up front. */
export interface RouteSummary {
  slug: string;
  title: string;
  summary: string;
  commune: string;
  /** Walking time in minutes. */
  duration: number;
  loop: boolean;
  distanceKm: number;
  gain: number;
  loss: number;
  minEle: number;
  maxEle: number;
  /** From the club list; null when it gives none. */
  difficulty: Difficulty | null;
  /** Painted signs of the main route; null when the club list gives none. */
  waymark: Waymark | null;
  tags: string[];
  /** Recommended months, 1 to 12. Empty means all year. */
  months: number[];
  start: StartPoint;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Coarse line for the overview map. */
  line: LonLat[];
  cover: Photo | null;
  variants: VariantSummary[];
}

/** Everything a route page needs: loaded only when that page opens. */
/** A step of the guide's itinerary, from a numbered waypoint of trace.gpx. */
export interface Step {
  n: number;
  lat: number;
  lon: number;
}

export interface RouteDetail extends RouteSummary {
  html: string;
  /** Steps with a place on the map, in number order. The "Itinéraire" list in `html` has a button for each. */
  steps: Step[];
  /** Sampled at equal distance along the track. */
  profile: ProfilePoint[];
  /** Detailed line for the route map. */
  track: LonLat[];
  downloads: Download[];
  /** All photos, the cover first, then the others in file-name order. */
  photos: Photo[];
  variants: VariantDetail[];
  access: AccessPath[];
}
