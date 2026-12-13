import { pageRoutes } from 'virtual:file-routes';
import { createRouter, intentPreload } from '@solidjs/router';
import { fileRoutes } from '@solidjs/router/fs';

/** Vite's base ("/" or "/<repo>/") without the trailing slash, as the router wants it. */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export const Router = createRouter({
  routes: fileRoutes(pageRoutes),
  base: BASE,
  // Warms a page's code and data when the pointer rests on a link.
  preloadLinks: intentPreload(),
});

export const { paths } = Router;

/** URL of a file in public/, with the base path. */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;

/** The `srcset` of a photo, with the base path on every URL. */
export const srcset = (p: { srcset: string }) =>
  p.srcset
    .split(', ')
    .map((entry) => asset(entry))
    .join(', ');
