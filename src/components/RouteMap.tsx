import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { createEffect, createSignal, onSettled, Show } from 'solid-js';
import { addFullscreenControl, addResetViewControl, createIgnMap, GREEN, HIT, LINE, ORANGE, toLatLng, VARIANT, type FullscreenEvent } from '../lib/ign';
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
 * Link with the elevation profile: an orange point shows the profile point
 * `cursor`; the mouse along the trace (or a tap on it) gives the nearest
 * profile point to `onCursor`.
 */
export interface RouteMapProps {
  route: RouteDetail;
  /** Index of the profile point to show, or null. */
  cursor: number | null;
  onCursor: (index: number | null) => void;
}

export default function RouteMap(props: RouteMapProps) {
  let el!: HTMLDivElement;
  const [locked, setLocked] = createSignal(false);
  const [marker, setMarker] = createSignal<{ map: Leaflet.Map; dot: Leaflet.CircleMarker } | null>(null);

  // The orange point follows the profile.
  createEffect(
    () => ({ m: marker(), p: props.cursor == null ? null : props.route.profile[props.cursor] }),
    ({ m, p }) => {
      if (!m) return;
      if (p) m.dot.setLatLng([p[3], p[2]]).addTo(m.map);
      else m.dot.remove();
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
      map = createIgnMap(L, el, { dragging: !touch });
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
      for (const v of r.variants) {
        if (!v.line) continue;
        const line = L.polyline(toLatLng(v.line), { ...VARIANT }).addTo(map);
        line.bindTooltip(v.title, { sticky: true });
        bounds.extend(line.getBounds());
      }
      const track = L.polyline(toLatLng(r.track), { ...LINE, weight: 5 }).addTo(map);
      bounds.extend(track.getBounds());
      L.circleMarker([r.start.lat, r.start.lon], { radius: 9, color: '#fff', weight: 3, fillColor: GREEN, fillOpacity: 1 })
        .bindTooltip(`Départ : ${r.start.label}`)
        .addTo(map);
      const fit = () => map!.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
      fit();
      addResetViewControl(L, map, fit);

      // Trace -> profile: a wide invisible line over the trace catches the mouse and the taps.
      if (r.profile.length > 1) {
        const hit = L.polyline(toLatLng(r.track), { ...HIT, pane: 'hits' }).addTo(map);
        // Leaflet event, not a Solid one: props are read at the moment of the event, which is what we want.
        // oxlint-disable-next-line solid/reactivity
        const toProfile = (e: Leaflet.LeafletMouseEvent) => props.onCursor(nearestByPosition(r.profile, e.latlng.lng, e.latlng.lat));
        hit.on('mousemove', toProfile);
        hit.on('click', toProfile);
        // oxlint-disable-next-line solid/reactivity
        hit.on('mouseout', () => props.onCursor(null));
      }
      const dot = L.circleMarker([0, 0], { radius: 7, color: '#fff', weight: 3, fillColor: ORANGE, fillOpacity: 1, interactive: false });
      setMarker({ map, dot });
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
