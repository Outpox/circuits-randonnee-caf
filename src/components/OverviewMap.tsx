import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { createEffect, createSignal, onSettled } from 'solid-js';
import { formatKm, formatMeters } from '../lib/format';
import { iconSvg } from '../lib/icons';
import { addFullscreenControl, addResetViewControl, createIgnMap, HIT, LINE, LINE_HI, toLatLng, VARIANT, VARIANT_HI } from '../lib/ign';
import { startLabels, type StartLabel } from '../lib/startLabels';
import type { RouteSummary } from '../lib/types';
import { asset, paths, srcset } from '../router';

interface RouteLayers {
  line: Leaflet.Polyline;
  start: Leaflet.Marker;
  variants: Leaflet.Polyline[];
  hits: Leaflet.Polyline[];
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

/** Size of a start label, and the distance between two labels of one start, in pixels. */
const LABEL = 24;
const LABEL_STEP = 26;

const labelIcon = (L: typeof Leaflet, l: StartLabel) =>
  L.divIcon({
    className: 'start-label',
    html: l.text,
    iconSize: [LABEL, LABEL],
    iconAnchor: [LABEL / 2 - l.offset * LABEL_STEP, LABEL / 2],
  });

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
  // Our own icon files and formatted numbers: no visitor text in this HTML.
  facts.innerHTML = `${formatKm(r.distanceKm)} · ${iconSvg('ascent')} ${formatMeters(r.gain)}`;
  const go = document.createElement('span');
  go.className = 'map-card-go';
  go.innerHTML = `Voir le circuit ${iconSvg('arrow-right')}`;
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
      map = createIgnMap(L, el);
      // No window-filling fallback (iPhone): on a phone the map pane moves with a CSS
      // transform (list/map slide), and there the map already fills the screen.
      addFullscreenControl(L, map, el, { fallback: false });
      addResetViewControl(L, map, () => fit());
      map.on('click', () => map!.closePopup()); // a tap outside the traces (taps on a trace do not reach the map)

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
      for (const r of props.routes) {
        const line = L.polyline(toLatLng(r.line), { ...LINE, interactive: false });
        // The letter of the circuit; its icon is set with the filters (see below). The list has a link for the keyboard.
        const start = L.marker([r.start.lat, r.start.lon], { keyboard: false, riseOnHover: true });
        const variantLines = r.variants.flatMap((v) => (v.line ? [toLatLng(v.line)] : []));
        const variants = variantLines.map((ll) => L.polyline(ll, { ...VARIANT, interactive: false }));
        // The visible lines take no events: the wide invisible lines above them do.
        const hits = [toLatLng(r.line), ...variantLines].map((ll) => L.polyline(ll, { ...HIT, pane: 'hits' }));
        const all = [start, ...hits];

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
        layers.set(r.slug, { line, start, variants, hits });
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
      // Only the visible routes share a row, so a filter leaves no hole in it.
      for (const l of startLabels(props.routes.filter((r) => visible.has(r.slug)))) c.layers.get(l.slug)?.start.setIcon(labelIcon(c.L, l));
      for (const [slug, { line, start, variants, hits }] of c.layers) {
        for (const layer of [line, ...variants, ...hits, start]) {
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
    // props.visible: a filter makes new icons, which need the class again.
    () => ({ c: ctx(), hi: props.highlight ?? selected(), visible: props.visible }),
    ({ c, hi }) => {
      if (!c) return;
      for (const [slug, { line, start, variants }] of c.layers) {
        const on = slug === hi;
        line.setStyle(on ? LINE_HI : LINE);
        for (const v of variants) v.setStyle(on ? VARIANT_HI : VARIANT);
        start.getElement()?.classList.toggle('is-hi', on);
        start.setZIndexOffset(on ? 1000 : 0);
        if (on) {
          for (const v of variants) v.bringToFront();
          line.bringToFront();
        }
      }
    },
  );

  return <div class="overview-map" ref={el} role="region" aria-label="Carte des circuits" />;
}
