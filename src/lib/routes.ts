import { query } from '@solidjs/router';
import summaries from '../generated/routes.json';
import siteData from '../generated/site.json';
import type { Photo, RouteDetail, RouteSummary } from './types';

/** All route summaries: small, bundled with the home page. */
export const routes = summaries as unknown as RouteSummary[];

// One code-split chunk per route: a route page loads only its own data.
const details = import.meta.glob<RouteDetail>('../generated/routes/*.json', { import: 'default' });

export const getRouteDetail = query(async (slug: string): Promise<RouteDetail | null> => {
  const load = details[`../generated/routes/${slug}.json`];
  return load ? load() : null;
}, 'route-detail');

/** Site-wide data from content/site/. */
export const site = siteData as unknown as { hero: Photo | null };
