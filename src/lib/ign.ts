import type * as Leaflet from 'leaflet';
import type { LonLat } from './types';

const IGN_ATTRIBUTION = '© <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> – Géoplateforme';

/** One IGN Géoplateforme WMTS layer (free, no key). `matrixSet` and `style` come from the GetCapabilities document. */
const ign = (layer: string, format: string, matrixSet = 'PM', style = 'normal') =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=${style}&TILEMATRIXSET=${matrixSet}` +
  `&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}`;

export const GREEN = '#1f6f50';
export const ORANGE = '#d9480f';
export const LINE = { color: GREEN, weight: 5, opacity: 0.9 };
export const LINE_HI = { color: ORANGE, weight: 7, opacity: 1 };
export const VARIANT = { color: GREEN, weight: 4, opacity: 0.85, dashArray: '8 8' };
export const VARIANT_HI = { color: ORANGE, weight: 5, opacity: 1, dashArray: '8 8' };
/** Invisible wide line over a trace: a finger does not have to hit the thin visible line. */
export const HIT = { color: '#000', weight: 24, opacity: 0, lineCap: 'round', lineJoin: 'round' } as const;

/** GeoJSON order [lon, lat] to Leaflet order [lat, lon]. */
export const toLatLng = (line: LonLat[]) => line.map(([lon, lat]) => [lat, lon] as [number, number]);

/**
 * A Leaflet map on IGN tiles, with the layer menu (3 base maps, 2 overlays).
 * The mouse wheel zooms only after a click on the map, so the map does not
 * trap the page scroll (also in an iframe).
 */
export function createIgnMap(L: typeof Leaflet, el: HTMLElement, opts: Leaflet.MapOptions = {}): Leaflet.Map {
  const map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.5, ...opts });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  // crossOrigin: CORS requests let the service worker keep the tiles (IGN sends no cache headers).
  const tiles = (url: string, o: Leaflet.TileLayerOptions = {}) =>
    L.tileLayer(url, { maxZoom: 19, attribution: IGN_ATTRIBUTION, crossOrigin: true, ...o });
  const plan = tiles(ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png')).addTo(map);
  // Higher zooms than the source has: Leaflet enlarges the last level (maxNativeZoom).
  const planHd = tiles(ign('IGNF_PLAN-IGN-HD', 'image/jpeg', 'PM_6_18', 'PLAN-IGN-HD'), { minZoom: 6, maxNativeZoom: 18 });
  const photos = tiles(ign('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'));
  const contours = tiles(ign('ELEVATION.CONTOUR.LINE', 'image/png', 'PM_6_18'), { minZoom: 6, maxNativeZoom: 18, opacity: 0.8 });
  const relief = tiles(ign('IGNF_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW', 'image/png', 'PM_6_17'), {
    minZoom: 6,
    maxNativeZoom: 17,
    opacity: 0.35,
  });
  L.control
    .layers(
      { 'Plan IGN': plan, 'Plan IGN HD': planHd, 'Photos aériennes': photos },
      { 'Courbes de niveau': contours, 'Relief (estompage)': relief },
      { position: 'topright' },
    )
    .addTo(map);
  map.on('click', () => map.scrollWheelZoom.enable());
  map.on('mouseout', () => map.scrollWheelZoom.disable());
  // The tap zones go in their own pane above the traces: a trace brought to
  // the front (highlight) can never cover the tap zone of another trace.
  map.createPane('hits').style.zIndex = '450';
  return map;
}
