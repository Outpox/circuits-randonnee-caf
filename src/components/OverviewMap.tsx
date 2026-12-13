import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { createEffect, createSignal, onSettled } from 'solid-js';
import { formatKm, formatMeters } from '../lib/format';
import type { RouteSummary } from '../lib/types';
import { asset, paths, srcset } from '../router';

const IGN_ATTRIBUTION = '© <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> – Géoplateforme';
/** One IGN Géoplateforme WMTS layer (free, no key). `matrixSet` and `style` come from the GetCapabilities document. */
const ign = (layer: string, format: string, matrixSet = 'PM', style = 'normal') =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=${style}&TILEMATRIXSET=${matrixSet}` +
  `&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}`;

const GREEN = '#1f6f50';
const ORANGE = '#d9480f';
const LINE = { color: GREEN, weight: 4, opacity: 0.85 };
const LINE_HI = { color: ORANGE, weight: 7, opacity: 1 };
const VARIANT = { color: GREEN, weight: 3, opacity: 0.8, dashArray: '6 7' };
const VARIANT_HI = { color: ORANGE, weight: 4, opacity: 1, dashArray: '6 7' };

interface RouteLayers {
  line: Leaflet.Polyline;
  start: Leaflet.CircleMarker;
  variants: Leaflet.Polyline[];
}

interface Ctx {
  L: typeof Leaflet;
  map: Leaflet.Map;
  layers: Map<string, RouteLayers>;
  popup: Leaflet.Popup;
}

export interface OverviewMapProps {
  routes: RouteSummary[];
  /** Slugs of the routes that pass the filters. */
  visible: Set<string>;
  /** Route under the mouse in the list. */
  highlight: string | null;
  onHighlight: (slug: string | null) => void;
  onOpen: (slug: string) => void;
}

/** The small card in the popup: photo, title, figures, link. Built with DOM calls, so no text is parsed as HTML. */
function popupCard(r: RouteSummary, onOpen: (slug: string) => void): HTMLElement {
  const a = document.createElement('a');
  a.className = 'map-card';
  a.href = paths.circuits(r.slug)();
  a.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; // keep "open in a new tab"
    e.preventDefault();
    onOpen(r.slug);
  });
  if (r.cover) {
    const img = document.createElement('img');
    img.src = asset(r.cover.src);
    img.srcset = srcset(r.cover);
    img.sizes = '6rem';
    img.alt = '';
    img.style.backgroundColor = r.cover.color;
    a.append(img);
  }
  const body = document.createElement('span');
  body.className = 'map-card-body';
  const title = document.createElement('strong');
  title.textContent = r.title;
  const commune = document.createElement('span');
  commune.textContent = r.commune;
  const facts = document.createElement('span');
  facts.className = 'map-card-facts';
  facts.textContent = `${formatKm(r.distanceKm)} · ↗ ${formatMeters(r.gain)}`;
  const go = document.createElement('span');
  go.className = 'map-card-go';
  go.textContent = 'Voir le circuit →';
  body.append(title, commune, facts, go);
  a.append(body);
  return a;
}

/**
 * All routes on IGN tiles. Leaflet needs `window`, so it loads in the
 * browser only, after the page has hydrated. The prerendered HTML holds
 * only the empty map box.
 *
 * A first tap on a trace selects it and shows a card; a second tap on the
 * same trace (or a tap on the card) opens the route page.
 */
export default function OverviewMap(props: OverviewMapProps) {
  let el!: HTMLDivElement;
  const [ctx, setCtx] = createSignal<Ctx | null>(null);
  const [selected, setSelectedSignal] = createSignal<string | null>(null);
  // Plain copy of the selection, for code that must read it without tracking it.
  let current: string | null = null;
  const setSelected = (slug: string | null) => {
    current = slug;
    setSelectedSignal(slug);
  };
  let fit = () => {};

  onSettled(() => {
    let map: Leaflet.Map | undefined;
    let resize: ResizeObserver | undefined;
    let disposed = false;
    // Hover effects only with a real mouse: on a touch screen they would stick.
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    import('leaflet').then((L) => {
      if (disposed) return;
      // Wheel zoom only after a click, so the map does not trap page scrolling (also in an iframe).
      map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.5 });
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      // crossOrigin: CORS requests let the service worker keep the tiles (IGN sends no cache headers).
      const tiles = (url: string, opts: Leaflet.TileLayerOptions = {}) =>
        L.tileLayer(url, { maxZoom: 19, attribution: IGN_ATTRIBUTION, crossOrigin: true, ...opts });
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
      map.on('click', () => {
        map!.scrollWheelZoom.enable();
        map!.closePopup(); // a tap outside the traces (taps on a trace do not reach the map)
      });
      map.on('mouseout', () => map!.scrollWheelZoom.disable());

      // closeOnClick false: Leaflet would close the popup on "preclick", before the
      // trace gets the click, and the second tap would never see the selection.
      const popup = L.popup({ className: 'map-popup', closeButton: false, closeOnClick: false, autoPanPadding: [16, 16], minWidth: 220 });
      // While the card is open, hide the tooltips (CSS): Leaflet reopens a
      // tooltip after the map moves, and opening the card pans the map.
      map.on('popupopen', () => el.classList.add('has-card'));
      map.on('popupclose', () => {
        el.classList.remove('has-card');
        setSelected(null);
      });

      const layers: Ctx['layers'] = new Map();
      const toLatLng = (line: [number, number][]) => line.map(([lon, lat]) => [lat, lon] as [number, number]);
      for (const r of props.routes) {
        const line = L.polyline(toLatLng(r.line), { ...LINE });
        const start = L.circleMarker([r.start.lat, r.start.lon], {
          radius: 8,
          color: '#fff',
          weight: 2,
          fillColor: GREEN,
          fillOpacity: 1,
        });
        const variants = r.variants.flatMap((v) => (v.line ? [L.polyline(toLatLng(v.line), { ...VARIANT })] : []));
        const all = [line, start, ...variants];

        const onTap = (e: Leaflet.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e); // the map click would close the popup at once
          if (current === r.slug) return props.onOpen(r.slug);
          setSelected(r.slug);
          popup.setLatLng(e.latlng).setContent(popupCard(r, props.onOpen)).openOn(map!);
        };
        for (const layer of all) {
          // Leaflet events, not Solid ones: props are read at the moment of the event, which is what we want.
          layer.on('click', onTap);
          if (canHover) {
            layer.bindTooltip(r.title, { sticky: true });
            // oxlint-disable-next-line solid/reactivity
            layer.on('mouseover', () => props.onHighlight(r.slug));
            // oxlint-disable-next-line solid/reactivity
            layer.on('mouseout', () => props.onHighlight(null));
          }
        }
        layers.set(r.slug, { line, start, variants });
      }

      // A map hidden in list view has no size. When it shows again, Leaflet
      // must measure it again, and the framing must be done again.
      let wasEmpty = el.clientWidth === 0;
      resize = new ResizeObserver(() => {
        map?.invalidateSize();
        const empty = el.clientWidth === 0;
        if (wasEmpty && !empty) fit();
        wasEmpty = empty;
      });
      resize.observe(el);
      setCtx({ L, map, layers, popup });
    });

    return () => {
      disposed = true;
      resize?.disconnect();
      map?.remove();
    };
  });

  // Show only the routes that pass the filters, and frame them.
  createEffect(
    () => ({ c: ctx(), visible: props.visible }),
    ({ c, visible }) => {
      if (!c) return;
      for (const [slug, { line, start, variants }] of c.layers) {
        for (const layer of [line, ...variants, start]) {
          if (visible.has(slug)) layer.addTo(c.map);
          else layer.remove();
        }
      }
      if (current && !visible.has(current)) c.map.closePopup();
      fit = () => {
        const bounds = c.L.latLngBounds([]);
        for (const [slug, { line, variants }] of c.layers) {
          if (!visible.has(slug)) continue;
          bounds.extend(line.getBounds());
          for (const v of variants) bounds.extend(v.getBounds());
        }
        if (bounds.isValid()) c.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
        else c.map.setView([48.65, 6.15], 11);
      };
      if (el.clientWidth > 0) fit();
    },
  );

  // Orange: the route under the mouse in the list, else the selected one.
  createEffect(
    () => ({ c: ctx(), hi: props.highlight ?? selected() }),
    ({ c, hi }) => {
      if (!c) return;
      for (const [slug, { line, start, variants }] of c.layers) {
        const on = slug === hi;
        line.setStyle(on ? LINE_HI : LINE);
        for (const v of variants) v.setStyle(on ? VARIANT_HI : VARIANT);
        start.setStyle({ fillColor: on ? ORANGE : GREEN });
        if (on) {
          for (const v of variants) v.bringToFront();
          line.bringToFront();
          start.bringToFront();
        }
      }
    },
  );

  return <div class="overview-map" ref={el} role="region" aria-label="Carte des circuits" />;
}
