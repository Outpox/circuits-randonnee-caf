import { For, Show } from 'solid-js';
import { formatKm, formatMeters } from '../lib/format';
import type { RoutePath } from '../lib/paths';
import type { VariantDetail } from '../lib/types';
import DownloadLink from './DownloadLink';
import WaymarkIcon from './WaymarkIcon';

/**
 * Choice between the main route and its variants (radio buttons). The map,
 * the profile and the figures follow the choice. Each variant has its text and
 * its GPX here, so the page says each thing about it once.
 */
export default function PathChoice(props: {
  paths: RoutePath[];
  selected: string;
  onSelect: (id: string) => void;
  /** Variants without a GPX: nothing to select, only the text. */
  missing: VariantDetail[];
}) {
  return (
    <fieldset class="path-choice">
      <legend>Parcours</legend>
      <div class="path-options">
        <For each={props.paths}>
          {(p) => (
            // The label covers the whole card (CSS); the download link sits above it.
            <div class={['path-option', { 'is-selected': p.id === props.selected }]}>
              <label class="path-label">
                <input
                  type="radio"
                  name="parcours"
                  value={p.id}
                  checked={p.id === props.selected}
                  onChange={() => props.onSelect(p.id)}
                />
                <span class="path-swatch" aria-hidden="true" />
                <span class="path-text">
                  <span class="path-title">{p.title}</span>
                  <span class="path-stats">
                    {formatKm(p.distanceKm)} · D+ {formatMeters(p.gain)}
                  </span>
                </span>
                <Show when={p.waymark}>{(w) => <WaymarkIcon waymark={w()} class="path-waymark" />}</Show>
              </label>
              <Show when={p.summary}>
                <p class="path-summary">{p.summary}</p>
                <Show when={p.download}>{(d) => <DownloadLink download={d()} class="path-gpx" label="Trace GPX" />}</Show>
              </Show>
            </div>
          )}
        </For>
        <For each={props.missing}>
          {(v) => (
            <div class="path-option is-missing">
              <span class="path-title">{v.title}</span>
              <p class="path-summary">{v.summary}</p>
              <Show when={v.distanceKm != null || v.gain != null}>
                <p class="path-stats">
                  {[v.distanceKm != null && formatKm(v.distanceKm), v.gain != null && `D+ ${formatMeters(v.gain)}`].filter(Boolean).join(' · ')}
                </p>
              </Show>
              <p class="path-stats">Trace GPX à venir</p>
            </div>
          )}
        </For>
      </div>
    </fieldset>
  );
}
