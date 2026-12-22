import { createMemo, For, Show } from 'solid-js';
import { formatKm } from '../lib/format';
import { isMinorTick, nearestByKm, profilePaths, profileScale, toPercent } from '../lib/profile';
import type { ProfilePoint } from '../lib/types';

export interface ElevationProfileProps {
  profile: ProfilePoint[];
  /** Index of the point to show (also on the map), or null. */
  index: number | null;
  onIndex: (index: number | null) => void;
  /** Guide steps on this profile: step number and profile index (see stepsOnProfile). */
  steps?: { n: number; i: number }[];
}

/** Distance tick: French decimal comma; the unit only on the total, to keep the labels short. */
const fmtKmTick = (km: number, last: boolean) => `${String(km).replace('.', ',')}${last ? ' km' : ''}`;

/**
 * Elevation profile of the route. The SVG stretches to the width of the plot
 * (only its lines, which keep their width); the labels are HTML placed in
 * percent, so the prerendered page already shows the full chart.
 *
 * Mouse or finger along the plot: a point follows on the profile and on the
 * map. Keyboard: it is a slider (arrows, Shift + arrows, Home, End, Esc).
 */
export default function ElevationProfile(props: ElevationProfileProps) {
  let plot!: HTMLDivElement;
  const scale = createMemo(() => profileScale(props.profile));
  const paths = createMemo(() => profilePaths(props.profile, scale()));
  const point = () => (props.index == null ? null : props.profile[props.index]);

  const fromPointer = (e: PointerEvent) => {
    const r = plot.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    props.onIndex(nearestByKm(props.profile, f * scale().xMax));
  };
  const onPointerMove = (e: PointerEvent) => {
    // Mouse: follows the hover. Finger or pen: only while it touches.
    if (e.pointerType === 'mouse' || e.buttons) fromPointer(e);
  };
  const onPointerLeave = (e: PointerEvent) => {
    // A finger keeps its point after the touch, to read it on the map.
    if (e.pointerType === 'mouse') props.onIndex(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const last = props.profile.length - 1;
    const i = props.index ?? 0;
    const step = e.shiftKey ? 10 : 1;
    const next: Record<string, number | null> = {
      ArrowRight: Math.min(last, i + step),
      ArrowUp: Math.min(last, i + step),
      ArrowLeft: Math.max(0, i - step),
      ArrowDown: Math.max(0, i - step),
      Home: 0,
      End: last,
      Escape: null,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    props.onIndex(next[e.key]);
  };

  const valueText = () => {
    const p = point();
    return p ? `${formatKm(p[0])}, altitude ${p[1]} m` : 'Début du parcours';
  };

  return (
    <figure class="profile">
      <figcaption class="profile-head">
        <h2>Profil altimétrique</h2>
      </figcaption>
      <div class="profile-chart">
        <div class="profile-y" aria-hidden="true">
          <For each={scale().yTicks}>
            {(y) => (
              <span style={{ top: `${(1 - (y - scale().yMin) / (scale().yMax - scale().yMin)) * 100}%` }}>{y} m</span>
            )}
          </For>
        </div>

        <div
          class="profile-plot"
          ref={plot}
          tabindex="0"
          role="slider"
          aria-label="Position sur le parcours"
          aria-valuemin={0}
          aria-valuemax={scale().xMax}
          aria-valuenow={point()?.[0] ?? 0}
          aria-valuetext={valueText()}
          onPointerDown={fromPointer}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          onKeyDown={onKeyDown}
        >
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <For each={scale().yTicks}>
              {(y) => {
                const top = () => (1 - (y - scale().yMin) / (scale().yMax - scale().yMin)) * 100;
                return <line class="profile-grid" x1="0" x2="1000" y1={top()} y2={top()} />;
              }}
            </For>
            <path class="profile-area" d={paths().area} />
            <path class="profile-line" d={paths().line} />
          </svg>

          <For each={props.steps ?? []}>
            {(s) => {
              const pos = () => toPercent(props.profile[s.i], scale());
              return (
                <span class="profile-step" style={{ left: `${pos().x}%`, top: `${pos().y}%` }} aria-hidden="true">
                  {s.n}
                </span>
              );
            }}
          </For>

          <Show when={point()}>
            {(p) => {
              const pos = () => toPercent(p(), scale());
              // The label stays inside the plot: left-aligned near the start, right-aligned near the end.
              const align = () => (pos().x < 20 ? 'start' : pos().x > 80 ? 'end' : 'middle');
              return (
                <>
                  <div class="profile-cursor" style={{ left: `${pos().x}%` }} />
                  <div class="profile-dot" style={{ left: `${pos().x}%`, top: `${pos().y}%` }} />
                  <div class="profile-tip" data-align={align()} style={{ left: `${pos().x}%` }} aria-hidden="true">
                    {formatKm(p()[0])} · {p()[1]} m
                  </div>
                </>
              );
            }}
          </Show>
        </div>

        <div class="profile-x" aria-hidden="true">
          <For each={scale().xTicks}>
            {(km, i) => (
              <span
                style={{ left: `${(km / scale().xMax) * 100}%` }}
                data-align={i() === 0 ? 'start' : i() === scale().xTicks.length - 1 ? 'end' : 'middle'}
                data-minor={isMinorTick(i(), scale()) ? '' : undefined}
              >
                {fmtKmTick(km, i() === scale().xTicks.length - 1)}
              </span>
            )}
          </For>
        </div>
      </div>
    </figure>
  );
}
