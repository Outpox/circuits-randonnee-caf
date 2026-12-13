import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { createEffect, createSignal, onSettled } from 'solid-js';
import { formatKm } from '../lib/format';
import type { RouteSummary } from '../lib/types';

const IGN_ATTRIBUTION = '© <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> – Géoplateforme';
const ign = (layer: string, format: string) =>
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM' +
  `&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}`;

const LINE = { color: '#1f6f50', weight: 4, opacity: 0.85 };
const LINE_HI = { color: '#d9480f', weight: 7, opacity: 1 };

interface Ctx {
  L: typeof Leaflet;
  map: Leaflet.Map;
  layers: Map<string, { line: Leaflet.Polyline; start: Leaflet.CircleMarker }>;
}

export interface OverviewMapProps {
  routes: RouteSummary[];
  /** Slugs of the routes that pass the filters. */
  visible: Set<string>;
  highlight: string | null;
  onHighlight: (slug: string | null) => void;
  onOpen: (slug: string) => void;
}

/**
 * All routes on IGN tiles. Leaflet needs `window`, so it loads in the
 * browser only, after the page has hydrated. The prerendered HTML holds
 * only the empty map box.
 */
export default function OverviewMap(props: OverviewMapProps) {
  let el!: HTMLDivElement;
  const [ctx, setCtx] = createSignal<Ctx | null>(null);

  onSettled(() => {
    let map: Leaflet.Map | undefined;
    let resize: ResizeObserver | undefined;
    let disposed = false;

    import('leaflet').then((L) => {
      if (disposed) return;
      // Wheel zoom only after a click, so the map does not trap page scrolling (also in an iframe).
      map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.5 });
      const plan = L.tileLayer(ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), {
        maxZoom: 19,
        attribution: IGN_ATTRIBUTION,
      }).addTo(map);
      const photos = L.tileLayer(ign('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), {
        maxZoom: 19,
        attribution: IGN_ATTRIBUTION,
      });
      L.control.layers({ 'Plan IGN': plan, 'Photos aériennes': photos }, undefined, { position: 'topright' }).addTo(map);
      map.on('click', () => map!.scrollWheelZoom.enable());
      map.on('mouseout', () => map!.scrollWheelZoom.disable());

      const layers: Ctx['layers'] = new Map();
      for (const r of props.routes) {
        const latlngs = r.line.map(([lon, lat]) => [lat, lon] as [number, number]);
        const tip = `<strong>${r.title}</strong><br>${r.commune} · ${formatKm(r.distanceKm)}`;
        const line = L.polyline(latlngs, { ...LINE }).bindTooltip(tip, { sticky: true });
        const start = L.circleMarker([r.start.lat, r.start.lon], {
          radius: 7,
          color: '#fff',
          weight: 2,
          fillColor: LINE.color,
          fillOpacity: 1,
        }).bindTooltip(tip);
        // Leaflet events, not Solid ones: props are read at the moment of the event, which is what we want.
        for (const layer of [line, start]) {
          // oxlint-disable-next-line solid/reactivity
          layer.on('mouseover', () => props.onHighlight(r.slug));
          // oxlint-disable-next-line solid/reactivity
          layer.on('mouseout', () => props.onHighlight(null));
          // oxlint-disable-next-line solid/reactivity
          layer.on('click', () => props.onOpen(r.slug));
        }
        layers.set(r.slug, { line, start });
      }

      // The box can change size (list/map switch, rotation): keep the tiles in step.
      resize = new ResizeObserver(() => map?.invalidateSize());
      resize.observe(el);
      setCtx({ L, map, layers });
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
      const bounds = c.L.latLngBounds([]);
      for (const [slug, { line, start }] of c.layers) {
        if (visible.has(slug)) {
          line.addTo(c.map);
          start.addTo(c.map);
          bounds.extend(line.getBounds());
        } else {
          line.remove();
          start.remove();
        }
      }
      if (bounds.isValid()) c.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
      else if (!c.map.getZoom()) c.map.setView([48.65, 6.15], 11);
    },
  );

  createEffect(
    () => ({ c: ctx(), hi: props.highlight }),
    ({ c, hi }) => {
      if (!c) return;
      for (const [slug, { line, start }] of c.layers) {
        const on = slug === hi;
        line.setStyle(on ? LINE_HI : LINE);
        start.setStyle({ fillColor: on ? LINE_HI.color : LINE.color });
        if (on) line.bringToFront();
      }
    },
  );

  return <div class="overview-map" ref={el} role="region" aria-label="Carte des circuits" />;
}
