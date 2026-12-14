import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { createSignal, onSettled, Show } from 'solid-js';
import { addFullscreenControl, createIgnMap, GREEN, LINE, toLatLng, VARIANT, type FullscreenEvent } from '../lib/ign';
import type { RouteDetail } from '../lib/types';

/**
 * The map of one route: the detailed trace, the variants (dashed) and the
 * start. Leaflet loads in the browser only, after hydration.
 *
 * On a touch screen the map sits in a page that scrolls: one finger must
 * scroll the page. So a one-finger drag moves the map only after a tap on
 * the map, and a tap outside the map stops that again. Pinch zoom (two
 * fingers) works at all times.
 */
export default function RouteMap(props: { route: RouteDetail }) {
  let el!: HTMLDivElement;
  const [locked, setLocked] = createSignal(false);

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
      map.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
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
