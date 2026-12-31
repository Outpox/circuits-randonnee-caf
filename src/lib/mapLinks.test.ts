import { describe, expect, it } from 'vitest';
import { coordsText, geoHref, mapLinks, platformOf } from './mapLinks';

const start = { lat: 48.7185, lon: 6.22158, label: 'Col de Sainte-Geneviève (chemin du Pain de Sucre), Dommartemont' };

describe('platformOf', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 16; Pixel 9)', 5, 'android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 5, 'ios'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'ios'], // iPad
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, 'other'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, 'other'], // touch screen laptop
  ])('%s with %i touch points: %s', (userAgent, maxTouchPoints, platform) => {
    expect(platformOf({ userAgent, maxTouchPoints })).toBe(platform);
  });
});

describe('links', () => {
  it('writes the coordinates with 5 digits', () => expect(coordsText(start)).toBe('48.71850, 6.22158'));
  it('names the point in a geo: link, without brackets in the name', () => {
    const href = geoHref(start);
    expect(href.startsWith('geo:48.7185,6.22158?q=48.7185,6.22158(Col%20de%20')).toBe(true);
    expect(href.match(/[()]/g)).toEqual(['(', ')']);
    expect(decodeURIComponent(geoHref({ ...start, label: 'Carrefour (D 32), avant Eulmont' }))).toContain('(Carrefour, D 32, avant Eulmont)');
  });
  it('puts latitude before longitude in every link', () => {
    for (const p of ['ios', 'other'] as const) {
      for (const l of mapLinks(start, p)) expect(l.href).toMatch(/48\.7185.*6\.22158/);
    }
  });
  it('offers the applications of each platform', () => {
    expect(mapLinks(start, 'ios').map((l) => l.name)).toEqual(['Plans', 'Google Maps', 'Waze']);
    expect(mapLinks(start, 'other').map((l) => l.name)).toEqual(['Google Maps', 'OpenStreetMap']);
  });
});
