/** FFRandonnée rating: each criterion goes from 1 (easy) to 5 (very hard). */
export type Level = 1 | 2 | 3 | 4 | 5;

export interface FfrRating {
  effort: Level;
  technicite: Level;
  risque: Level;
  /** True while the values are dummy values that wait for the real rating. */
  placeholder?: boolean;
}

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
export interface VariantSummary {
  id: string;
  title: string;
  /** Coarse line for the overview map; null while the GPX is missing. */
  line: LonLat[] | null;
}

export interface VariantDetail extends VariantSummary {
  summary: string;
  distanceKm: number | null;
  gain: number | null;
  /** Null while the GPX is missing. */
  download: Download | null;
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
  ffrando: FfrRating | null;
  tags: string[];
  /** Recommended months, 1 to 12. Empty means all year. */
  months: number[];
  start: { lat: number; lon: number; label: string };
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Coarse line for the overview map. */
  line: LonLat[];
  cover: Photo | null;
  variants: VariantSummary[];
}

/** Everything a route page needs: loaded only when that page opens. */
export interface RouteDetail extends RouteSummary {
  html: string;
  /** Sampled at equal distance along the track. */
  profile: ProfilePoint[];
  /** Detailed line for the route map. */
  track: LonLat[];
  downloads: Download[];
  /** All photos, the cover first, then the others in file-name order. */
  photos: Photo[];
  variants: VariantDetail[];
}
