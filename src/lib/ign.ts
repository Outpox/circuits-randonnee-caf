import type * as Leaflet from 'leaflet';
import type { LonLat } from './types';

const IGN_ATTRIBUTION = '© <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> – Géoplateforme';

/** One IGN Géoplateforme WMTS layer (free, no key). `matrixSet` and `style` come from the GetCapabilities document. */
const ign = (layer: string, format: string, matrixSet = 'PM', style = 'normal', endpoint = 'https://data.geopf.fr/wmts?') =>
  `${endpoint}SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=${style}&TILEMATRIXSET=${matrixSet}` +
  `&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}`;

/**
 * The classic IGN topographic map ("Cartes IGN": SCAN 25 Touristique at
 * hiking zooms) is not on the open endpoint. It needs a key on the private
 * one. `ign_scan_ws` is a shared key that many sites use; IGN does not
 * document it and can reset it. If the tiles stop, create the club's own key
 * on cartes.gouv.fr and put it here.
 * SCAN licence: free for associations (not Etalab 2.0).
 */
const SCAN_KEY = 'ign_scan_ws';
const PRIVATE = `https://data.geopf.fr/private/wmts?apikey=${SCAN_KEY}&`;

/** Trace colour. On the topo map, App.css (.is-topo) turns this value blue: keep the two in step. */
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
 * A Leaflet map on IGN tiles, with the layer menu (4 base maps, 2 overlays).
 */
export function createIgnMap(L: typeof Leaflet, el: HTMLElement, opts: Leaflet.MapOptions = {}): Leaflet.Map {
  // Mouse wheel and trackpad zoom at once (a smaller wheelPxPerZoomLevel than the default 60 would be too fast on a trackpad).
  const map = L.map(el, { zoomSnap: 0.5, wheelPxPerZoomLevel: 90, ...opts });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  // crossOrigin: CORS requests let the service worker keep the tiles (IGN sends no cache headers).
  const tiles = (url: string, o: Leaflet.TileLayerOptions = {}) => {
    const layer = L.tileLayer(url, { maxZoom: 19, attribution: IGN_ATTRIBUTION, crossOrigin: true, ...o });
    // The IGN server sometimes fails a tile: load it again after 0.5, 1 and 2 s
    // (else it stays a grey square until the map moves).
    layer.on('tileerror', ({ tile, coords }) => {
      const img = tile as HTMLImageElement;
      const tries = Number(img.dataset.retry ?? 0);
      if (tries >= 3) return;
      img.dataset.retry = String(tries + 1);
      setTimeout(() => {
        if (img.isConnected) img.src = layer.getTileUrl(coords); // not if Leaflet removed the tile meanwhile
      }, 500 * 2 ** tries);
    });
    return layer;
  };
  const plan = tiles(ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png')).addTo(map);
  // Higher zooms than the source has: Leaflet enlarges the last level (maxNativeZoom).
  const planHd = tiles(ign('IGNF_PLAN-IGN-HD', 'image/jpeg', 'PM_6_18', 'PLAN-IGN-HD'), { minZoom: 6, maxNativeZoom: 18 });
  const scan = tiles(ign('GEOGRAPHICALGRIDSYSTEMS.MAPS', 'image/jpeg', 'PM', 'normal', PRIVATE), { maxNativeZoom: 18 });
  const photos = tiles(ign('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'));
  const contours = tiles(ign('ELEVATION.CONTOUR.LINE', 'image/png', 'PM_6_18'), { minZoom: 6, maxNativeZoom: 18, opacity: 0.8 });
  const relief = tiles(ign('IGNF_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW', 'image/png', 'PM_6_17'), {
    minZoom: 6,
    maxNativeZoom: 17,
    opacity: 0.35,
  });
  L.control
    .layers(
      { 'Plan IGN': plan, 'Plan IGN HD': planHd, 'Carte IGN (topo)': scan, 'Photos aériennes': photos },
      { 'Courbes de niveau': contours, 'Relief (estompage)': relief },
      { position: 'topright' },
    )
    .addTo(map);
  // On the topo map the forests are green: the traces turn blue there (CSS, class "is-topo").
  map.on('baselayerchange', (e) => el.classList.toggle('is-topo', e.layer === scan));
  // The tap zones go in their own pane above the traces: a trace brought to
  // the front (highlight) can never cover the tap zone of another trace.
  map.createPane('hits').style.zIndex = '450';
  return map;
}
