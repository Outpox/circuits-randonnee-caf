import type * as Leaflet from 'leaflet';
import { iconSvg } from './icons';
import { loadExtra, loadPrefs, saveExtra, savePrefs } from './mapPrefs';
import type { LonLat } from './types';

/** Without a service worker: a tile with no answer after this time loads again. */
const TILE_WATCHDOG_MS = 6000;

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
/** Variants on the home map: thinner than the routes, so the eye reads the main loops first. */
export const VARIANT = { color: GREEN, weight: 2.5, opacity: 0.9, dashArray: '6 6' };
export const VARIANT_HI = { color: ORANGE, weight: 3.5, opacity: 1, dashArray: '6 6' };
/** Route page: a path that is not selected (the main route or a variant). Grey: it stays visible on all base maps, also the topo one. */
export const OTHER_PATH = { color: '#5b6670', weight: 4, opacity: 0.9, dashArray: '6 8', lineCap: 'butt' as const };
/** Route page: a link path from another start point. Thin: it is not a walk of its own. */
export const ACCESS_PATH = { color: GREEN, weight: 3, opacity: 0.9, dashArray: '2 7' };
/** Invisible wide line over a trace: a finger does not have to hit the thin visible line. */
/** Direction arrows: white chevrons on a green outline, in the "arrows" pane. Same green as LINE, so the topo map turns them blue too. */
export const ARROW_OUTLINE = { color: GREEN, weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round', pane: 'arrows', interactive: false } as const;
export const ARROW = { color: '#fff', weight: 2, opacity: 1, lineCap: 'round', lineJoin: 'round', pane: 'arrows', interactive: false } as const;
/** Pixels between two arrows, at every zoom. */
export const ARROW_SPACING = 80;
/** Out-and-back sections: the other way within 15 px, from 15 px before to 15 px after the arrow. There, one double arrow, 2 × 11 px long, shows both ways. */
export const ARROW_TWO_WAY = { near: 15, reach: 15, half: 11 };
/** Names in the layers menu. */
export const ARROWS_NAME = 'Sens de parcours';
export const STEPS_NAME = 'Étapes';

export const HIT = { color: '#000', weight: 24, opacity: 0, lineCap: 'round', lineJoin: 'round' } as const;

/** GeoJSON order [lon, lat] to Leaflet order [lat, lon]. */
export const toLatLng = (line: LonLat[]) => line.map(([lon, lat]) => [lat, lon] as [number, number]);

/**
 * A Leaflet map on IGN tiles, with the layer menu (4 base maps, 2 overlays).
 */
/**
 * `extra`: overlays of this map only (not tiles), listed in the layers menu
 * after the tile overlays, each on or off by default (`on`). The visitor's
 * choice is kept (loadExtra).
 */
export function createIgnMap(L: typeof Leaflet, el: HTMLElement, opts: Leaflet.MapOptions = {}, extra: Record<string, { layer: Leaflet.Layer; on: boolean }> = {}): Leaflet.Map {
  // Mouse wheel and trackpad zoom at once (a smaller wheelPxPerZoomLevel than the default 60 would be too fast on a trackpad).
  const map = L.map(el, { zoomSnap: 0.5, wheelPxPerZoomLevel: 90, ...opts, zoomControl: false });
  // Direction arrows above the traces (overlay pane: 400), under the tap zones (see below).
  map.createPane('arrows').style.zIndex = '420';
  map.createPane('hits').style.zIndex = '450';
  // Icons from src/icons/ in place of the font "+" and "−": a font glyph sits on half pixels and looks blurred.
  L.control.zoom({ zoomInText: iconSvg('plus'), zoomOutText: iconSvg('minus'), zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  // crossOrigin: CORS requests let the service worker keep the tiles (IGN sends no cache headers).
  const tiles = (url: string, o: Leaflet.TileLayerOptions = {}) => {
    const layer = L.tileLayer(url, { maxZoom: 19, attribution: IGN_ATTRIBUTION, crossOrigin: true, ...o });
    // The IGN server sometimes fails a tile or never answers. Else the tile
    // stays a grey square until the map moves.
    // - With an active service worker, it already retries (public/sw.js): one more try here, after 1 s.
    // - Without one (first visit, dev server): 3 tries, after 0.5, 1 and 2 s, and a
    //   watchdog, because the browser itself waits minutes for an answer that never comes.
    const swActive = () => Boolean(navigator.serviceWorker?.controller);
    const watchdogs = new WeakMap<HTMLImageElement, ReturnType<typeof setTimeout>>();
    const watch = (img: HTMLImageElement) => {
      clearTimeout(watchdogs.get(img));
      if (swActive()) return;
      watchdogs.set(
        img,
        setTimeout(() => {
          // An empty src stops the request and fires "error": the retry below takes over.
          if (img.isConnected && !img.complete) img.src = '';
        }, TILE_WATCHDOG_MS),
      );
    };
    layer.on('tileloadstart', ({ tile }) => watch(tile as HTMLImageElement));
    layer.on('tileload', ({ tile }) => clearTimeout(watchdogs.get(tile as HTMLImageElement)));
    layer.on('tileerror', ({ tile, coords }) => {
      const img = tile as HTMLImageElement;
      clearTimeout(watchdogs.get(img));
      const tries = Number(img.dataset.retry ?? 0);
      const sw = swActive();
      if (tries >= (sw ? 1 : 3)) return;
      img.dataset.retry = String(tries + 1);
      setTimeout(
        () => {
          if (!img.isConnected) return; // Leaflet removed the tile meanwhile
          img.src = layer.getTileUrl(coords);
          watch(img);
        },
        sw ? 1000 : 500 * 2 ** tries,
      );
    });
    return layer;
  };
  const plan = tiles(ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'));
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
  const bases: Record<string, Leaflet.TileLayer> = { 'Plan IGN': plan, 'Plan IGN HD': planHd, 'Carte IGN (topo)': scan, 'Photos aériennes': photos };
  const overlays: Record<string, Leaflet.TileLayer> = { 'Courbes de niveau': contours, 'Relief (estompage)': relief };
  // The last layer choice, on any map of the site (src/lib/mapPrefs.ts).
  const prefs = loadPrefs(Object.keys(bases), Object.keys(overlays));
  const base = bases[prefs?.base ?? 'Plan IGN'];
  base.addTo(map);
  for (const name of prefs?.overlays ?? []) overlays[name].addTo(map);
  el.classList.toggle('is-topo', base === scan);
  const chosen = loadExtra();
  const extraLayers = Object.fromEntries(Object.entries(extra).map(([name, x]) => [name, x.layer]));
  for (const [name, x] of Object.entries(extra)) if (chosen[name] ?? x.on) x.layer.addTo(map);
  const layersControl = L.control.layers(bases, { ...overlays, ...extraLayers }, { position: 'topright' }).addTo(map);
  // Saved on a change in the menu only: Leaflet also removes all layers when the map closes.
  layersControl.getContainer()?.addEventListener('change', () => {
    const name = (layers: Record<string, Leaflet.TileLayer>) => Object.keys(layers).filter((n) => map.hasLayer(layers[n]));
    savePrefs({ base: name(bases)[0] ?? 'Plan IGN', overlays: name(overlays) });
    saveExtra(Object.fromEntries(Object.entries(extraLayers).map(([n, layer]) => [n, map.hasLayer(layer)])));
  });
  // Icon from src/icons/ in place of Leaflet's PNG picture (see App.css).
  const toggle = layersControl.getContainer()?.querySelector('.leaflet-control-layers-toggle');
  if (toggle) toggle.innerHTML = iconSvg('layers');
  // On the topo map the forests are green: the traces turn blue there (CSS, class "is-topo").
  map.on('baselayerchange', (e) => el.classList.toggle('is-topo', e.layer === scan));
  // The tap zones ("hits" pane, created above) are over the traces: a trace brought to
  // the front (highlight) can never cover the tap zone of another trace.
  return map;
}

/** Event that the map fires when it enters or leaves full screen. */
export type FullscreenEvent = Leaflet.LeafletEvent & { active: boolean };

/**
 * A button under the zoom buttons that shows the map full screen.
 *
 * With the Fullscreen API (desktop, Android, iPad), the map takes the whole
 * screen. Without it (iPhone), the map fills the window (CSS class
 * "map-fs-fallback"), if `fallback` is true. That needs an ancestor with no
 * CSS transform: a transform makes "position: fixed" relative to it.
 *
 * The map fires "fullscreenchange" ({ active }) after each change.
 */
export function addFullscreenControl(L: typeof Leaflet, map: Leaflet.Map, el: HTMLElement, opts: { fallback?: boolean } = {}) {
  const native = Boolean(document.fullscreenEnabled && el.requestFullscreen);
  if (!native && !opts.fallback) return;
  let pseudo = false;
  let button!: HTMLAnchorElement;
  // The window-filling mode can also follow a refused native request.
  const isOn = () => pseudo || document.fullscreenElement === el;

  const update = () => {
    const on = isOn();
    el.classList.toggle('is-fullscreen', on);
    button.innerHTML = iconSvg(on ? 'fullscreen-exit' : 'fullscreen');
    const label = on ? 'Quitter le plein écran' : 'Carte en plein écran';
    button.title = label;
    button.setAttribute('aria-label', label);
    // The new size is known after the layout: measure again on the next frame.
    requestAnimationFrame(() => map.invalidateSize());
    map.fire('fullscreenchange', { active: on });
  };
  const setPseudo = (on: boolean) => {
    pseudo = on;
    el.classList.toggle('map-fs-fallback', on);
    document.documentElement.classList.toggle('has-map-fs', on); // no page scroll under the map
    update();
  };
  const toggle = () => {
    if (!native || pseudo) return setPseudo(!pseudo);
    if (isOn()) void document.exitFullscreen();
    else void el.requestFullscreen().catch(() => opts.fallback && setPseudo(true));
  };
  const onKey = (e: KeyboardEvent) => {
    if (pseudo && e.key === 'Escape') setPseudo(false);
  };

  const Control = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
      button = L.DomUtil.create('a', 'map-fs-btn', bar);
      button.href = '#';
      button.setAttribute('role', 'button');
      L.DomEvent.disableClickPropagation(bar);
      L.DomEvent.on(button, 'click', (e) => {
        L.DomEvent.preventDefault(e);
        toggle();
      });
      return bar;
    },
  });
  map.addControl(new Control());
  update();

  document.addEventListener('fullscreenchange', update);
  document.addEventListener('keydown', onKey);
  map.on('unload', () => {
    document.removeEventListener('fullscreenchange', update);
    document.removeEventListener('keydown', onKey);
    if (pseudo) document.documentElement.classList.remove('has-map-fs');
  });
}

/**
 * Button under the full-screen button: back to the start view of the map
 * (`reset` frames the route, or the routes of the list).
 */
export function addResetViewControl(L: typeof Leaflet, map: Leaflet.Map, reset: () => void): void {
  const Control = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
      const button = L.DomUtil.create('a', 'map-fs-btn', bar);
      button.href = '#';
      button.setAttribute('role', 'button');
      button.title = 'Recentrer la carte';
      button.setAttribute('aria-label', 'Recentrer la carte');
      button.innerHTML = iconSvg('reset-view');
      L.DomEvent.disableClickPropagation(bar);
      L.DomEvent.on(button, 'click', (e) => {
        L.DomEvent.preventDefault(e);
        reset();
      });
      return bar;
    },
  });
  map.addControl(new Control());
}
