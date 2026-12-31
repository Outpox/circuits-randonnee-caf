import type { StartPoint } from './types';

/**
 * Ways to open a start point in a map application.
 *
 * android: a geo: link, the phone offers its installed map applications.
 * ios: no such list there, and geo: links are not reliable: a menu with the usual applications.
 * other (desktop): a menu with map sites.
 */
export type Platform = 'android' | 'ios' | 'other';

export function platformOf(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Platform {
  if (/Android/i.test(nav.userAgent)) return 'android';
  // An iPad says it is a Mac; no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) return 'ios';
  return 'other';
}

/** "48.74828, 6.19957": the form that map applications and sites read when pasted. */
export const coordsText = (s: StartPoint) => `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`;

/** Android: `q` puts a named marker on the point. */
export const geoHref = (s: StartPoint) => {
  // Brackets end the name in a geo: link: "Carrefour (D 32), avant" gives "Carrefour, D 32, avant".
  const name = encodeURIComponent(s.label.replace(/\s*\(/g, ', ').replace(/\)/g, ''));
  return `geo:${s.lat},${s.lon}?q=${s.lat},${s.lon}(${name})`;
};

export interface MapLink {
  name: string;
  href: string;
}

export function mapLinks(s: StartPoint, platform: Platform): MapLink[] {
  const at = `${s.lat},${s.lon}`;
  const google = { name: 'Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${at}` };
  if (platform === 'ios') {
    return [
      // A named pin, not directions: without location access, Plans would ask for a start address and hide the place.
      { name: 'Plans', href: `https://maps.apple.com/?ll=${at}&q=${encodeURIComponent(s.label)}` },
      google,
      { name: 'Waze', href: `https://waze.com/ul?ll=${at}&navigate=yes` },
    ];
  }
  return [google, { name: 'OpenStreetMap', href: `https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=17/${s.lat}/${s.lon}` }];
}
