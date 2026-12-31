import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { createEffect, createSignal, onSettled, Show } from 'solid-js';
import { chevrons, type Pt } from '../lib/arrows';
import { ACCESS_PATH, addFullscreenControl, addResetViewControl, ARROW, ARROW_OUTLINE, ARROW_SPACING, ARROW_TWO_WAY, ARROWS_NAME, createIgnMap, STEPS_NAME, GREEN, HIT, LINE, ORANGE, OTHER_PATH, toLatLng, type FullscreenEvent } from '../lib/ign';
import { findPath, type RoutePath } from '../lib/paths';
import { nearestByPosition } from '../lib/profile';
import type { RouteDetail } from '../lib/types';

/**
 * The map of one route: the detailed trace, the variants (dashed) and the
 * start. Leaflet loads in the browser only, after hydration.
 *
 * On a touch screen the map sits in a page that scrolls: one finger must
 * scroll the page. So a one-finger drag moves the map only after a tap on
 * the map, and a tap outside the map stops that again. Pinch zoom (two
 * fingers) works at all times.
 *
 * Paths (src/lib/paths.ts): the selected one is drawn solid green, the
 * others dashed grey under it (where they share the way, only the green line
 * shows). The mouse on a grey path shows its name; a click selects it.
 *
 * The start marker follows the selected path (a variant can have its own start).
 * Link paths from another start point: a thin dotted line and a white start point.
 *
 * Link with the elevation profile of the selected path: an orange point shows
 * the profile point `cursor`; the mouse along the path (or a tap on it) gives
 * the nearest profile point to `onCursor`.
 *
 * Steps of the guide: numbered circles (layer "Étapes" in the layers menu).
 * A tap on a circle calls `onStep`; `focus` centres the map on a step. Step 1
 * at the start sits on the start point and hides it while the layer is on.
 */
export interface RouteMapProps {
  route: RouteDetail;
  paths: RoutePath[];
  /** Id of the selected path ("" for the main route). */
  selected: string;
  onSelect: (id: string) => void;
  /** Index of the profile point to show (in the selected path's profile), or null. */
  cursor: number | null;
  onCursor: (index: number | null) => void;
  /** A step to show: the map centres on it. `seq` changes on each request, so the same step can be asked again. */
  focus: { n: number; seq: number } | null;
  onStep: (n: number) => void;
}

/** A step closer than this to the start point stands for it (step 1 moves onto it). */
const START_MERGE_M = 150;

interface Drawn {
  map: Leaflet.Map;
  dot: Leaflet.CircleMarker;
  start: Leaflet.CircleMarker;
  layers: Map<string, { line: Leaflet.Polyline; hit: Leaflet.Polyline; title: string }>;
  /** Redraws the direction arrows along the selected path. */
  arrows: () => void;
  steps: Map<number, Leaflet.Marker>;
  stepLayer: Leaflet.LayerGroup;
}

export default function RouteMap(props: RouteMapProps) {
  let el!: HTMLDivElement;
  const [locked, setLocked] = createSignal(false);
  const [drawn, setDrawn] = createSignal<Drawn | null>(null);
  const selectedPath = () => findPath(props.paths, props.selected);

  // The orange point follows the profile.
  createEffect(
    () => ({ d: drawn(), p: props.cursor == null ? null : selectedPath().profile[props.cursor] }),
    ({ d, p }) => {
      if (!d) return;
      if (p) d.dot.setLatLng([p[3], p[2]]).addTo(d.map);
      else d.dot.remove();
    },
  );

  // Selected path: green on top. The others: grey and dashed, with their name on hover.
  createEffect(
    () => ({ d: drawn(), id: selectedPath().id }),
    ({ d, id }) => {
      if (!d) return;
      for (const [pid, { line, hit, title }] of d.layers) {
        const on = pid === id;
        line.setStyle(on ? { ...LINE, weight: 5, dashArray: undefined, lineCap: 'round' } : OTHER_PATH);
        hit.remove();
        hit.unbindTooltip();
        if (!on) hit.bindTooltip(`${title} (cliquer pour l'afficher)`, { sticky: true });
      }
      // The hit line of the selected path goes on top: where paths share the way, the mouse follows the selected one.
      for (const [pid, { hit }] of d.layers) if (pid !== id) hit.addTo(d.map);
      d.layers.get(id)?.hit.addTo(d.map);
      d.layers.get(id)?.line.bringToFront();
      const { start } = selectedPath();
      d.start.setLatLng([start.lat, start.lon]).setTooltipContent(`Départ : ${start.label}`).bringToFront();
      // The step on the start point hides the marker, so it takes its look: step 1, or another step for a variant with its own start.
      const near = [...d.steps.values()].filter((m) => m.getLatLng().distanceTo([start.lat, start.lon]) < START_MERGE_M);
      const at = near.sort((a, b) => a.getLatLng().distanceTo([start.lat, start.lon]) - b.getLatLng().distanceTo([start.lat, start.lon]))[0];
      for (const m of d.steps.values()) m.getElement()?.classList.toggle('is-start', m === at);
      d.arrows();
    },
  );

  // A number in the itinerary: centre the map on that step and mark it for a moment.
  createEffect(
    () => ({ d: drawn(), f: props.focus }),
    ({ d, f }) => {
      if (!d || !f) return;
      const m = d.steps.get(f.n);
      if (!m) return;
      d.stepLayer.addTo(d.map); // also when the layer was off: the visitor asked for this step
      d.map.setView(m.getLatLng(), Math.max(d.map.getZoom(), 15));
      const el = m.getElement();
      el?.classList.remove('is-focus');
      void el?.offsetWidth; // restart the animation
      el?.classList.add('is-focus');
    },
  );

  onSettled(() => {
    let map: Leaflet.Map | undefined;
    let disposed = false;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const outside = (e: Event) => {
      if (map && !el.contains(e.target as Node)) {
        map.dragging.disable();
        setLocked(true);
      }
    };

    import('leaflet').then((L) => {
      if (disposed) return;
      const r = props.route;
      // Direction arrows: an overlay in the layers menu, on by default.
      const arrowOutline = L.polyline([], ARROW_OUTLINE);
      const arrowInner = L.polyline([], ARROW);
      const arrowLayer = L.layerGroup([arrowOutline, arrowInner]);
      // Steps of the guide, as numbered circles.
      const steps: Drawn['steps'] = new Map();
      const stepLayer = L.layerGroup();
      let fullscreen = false;
      for (const s of r.steps) {
        const atStart = s.n === 1 && L.latLng(s.lat, s.lon).distanceTo([r.start.lat, r.start.lon]) < START_MERGE_M;
        const m = L.marker(atStart ? [r.start.lat, r.start.lon] : [s.lat, s.lon], {
          icon: L.divIcon({ className: atStart ? 'step-marker is-start' : 'step-marker', html: String(s.n), iconSize: [24, 24] }),
          title: atStart ? `Étape 1, départ : ${r.start.label}` : `Étape ${s.n}`,
          alt: `Étape ${s.n}`,
          riseOnHover: true,
          zIndexOffset: atStart ? 100 : 0,
        });
        // In full screen, the page text is hidden: the map stays as it is.
        // oxlint-disable-next-line solid/reactivity
        m.on('click', () => !fullscreen && props.onStep(s.n));
        steps.set(s.n, m.addTo(stepLayer));
      }
      // The steps already show the direction: the arrows are off by default.
      const extra: Record<string, { layer: Leaflet.Layer; on: boolean }> = { [ARROWS_NAME]: { layer: arrowLayer, on: !steps.size } };
      if (steps.size) extra[STEPS_NAME] = { layer: stepLayer, on: true };
      map = createIgnMap(L, el, { dragging: !touch }, extra);
      map.on('fullscreenchange', (e) => (fullscreen = (e as FullscreenEvent).active));
      addFullscreenControl(L, map, el, { fallback: true });
      // Full screen: no page to scroll, so one finger moves the map at once.
      map.on('fullscreenchange', (e) => {
        if (!touch) return;
        const active = (e as FullscreenEvent).active;
        if (active) map!.dragging.enable();
        else map!.dragging.disable();
        setLocked(!active);
      });
      if (touch) {
        setLocked(true);
        map.on('click', () => {
          map!.dragging.enable();
          setLocked(false);
        });
        document.addEventListener('touchstart', outside, { passive: true });
      }

      const bounds = L.latLngBounds([]);
      const layers: Drawn['layers'] = new Map();
      for (const p of props.paths) {
        const line = L.polyline(toLatLng(p.track), { ...OTHER_PATH, interactive: false }).addTo(map);
        const hit = L.polyline(toLatLng(p.track), { ...HIT, pane: 'hits' });
        bounds.extend(line.getBounds());
        // Leaflet events, not Solid ones: props are read at the moment of the event, which is what we want.
        // oxlint-disable-next-line solid/reactivity
        const isSelected = () => p.id === selectedPath().id;
        // oxlint-disable-next-line solid/reactivity
        const toProfile = (e: Leaflet.LeafletMouseEvent) => props.onCursor(nearestByPosition(p.profile, e.latlng.lng, e.latlng.lat));
        // oxlint-disable-next-line solid/reactivity
        hit.on('mousemove', (e) => isSelected() && toProfile(e));
        // oxlint-disable-next-line solid/reactivity
        hit.on('click', (e) => (isSelected() ? toProfile(e) : props.onSelect(p.id)));
        // oxlint-disable-next-line solid/reactivity
        hit.on('mouseout', () => isSelected() && props.onCursor(null));
        layers.set(p.id, { line, hit, title: p.title });
      }
      for (const a of r.access) {
        const label = `Autre départ : ${a.start.label}`;
        const line = L.polyline(toLatLng(a.track), ACCESS_PATH).bindTooltip(`Liaison depuis ${a.start.label}`, { sticky: true }).addTo(map);
        bounds.extend(line.getBounds());
        L.circleMarker([a.start.lat, a.start.lon], { radius: 7, color: GREEN, weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(label).addTo(map);
      }
      const start = L.circleMarker([r.start.lat, r.start.lon], { radius: 9, color: '#fff', weight: 3, fillColor: GREEN, fillOpacity: 1 })
        .bindTooltip(`Départ : ${r.start.label}`)
        .addTo(map);
      const fit = () => map!.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
      fit();
      addResetViewControl(L, map, fit);

      const dot = L.circleMarker([0, 0], { radius: 7, color: '#fff', weight: 3, fillColor: ORANGE, fillOpacity: 1, interactive: false });
      // The arrows are placed in screen pixels, so they are redrawn at each zoom.
      const arrows = () => {
        const m = map!;
        const z = m.getZoom();
        const px = selectedPath().track.map(([lon, lat]): Pt => {
          const p = m.project([lat, lon], z);
          return [p.x, p.y];
        });
        const ll = chevrons(px, ARROW_SPACING, 5, 6, ARROW_TWO_WAY).map((c) => c.map(([x, y]) => m.unproject([x, y], z)));
        arrowOutline.setLatLngs(ll);
        arrowInner.setLatLngs(ll);
      };
      map.on('zoomend', arrows);
      setDrawn({ map, dot, start, layers, arrows, steps, stepLayer });
    });

    return () => {
      disposed = true;
      document.removeEventListener('touchstart', outside);
      map?.remove();
    };
  });

  return (
    <section class="route-map-wrap" aria-label="Carte du circuit">
      <div class="route-map" ref={el} />
      <Show when={locked()}>
        <p class="route-map-hint" aria-hidden="true">Touchez la carte pour la déplacer</p>
      </Show>
    </section>
  );
}
