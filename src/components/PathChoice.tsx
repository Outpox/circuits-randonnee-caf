import { For, Show } from 'solid-js';
import { formatKm, formatMeters } from '../lib/format';
import type { RoutePath } from '../lib/paths';
import WaymarkIcon from './WaymarkIcon';

/**
 * Choice between the main route and its variants (radio buttons). The map,
 * the profile and the figures follow the choice.
 */
export default function PathChoice(props: { paths: RoutePath[]; selected: string; onSelect: (id: string) => void }) {
  return (
    <fieldset class="path-choice">
      <legend>Parcours</legend>
      <div class="path-options">
        <For each={props.paths}>
          {(p) => (
            <label class={['path-option', { 'is-selected': p.id === props.selected }]}>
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
          )}
        </For>
      </div>
    </fieldset>
  );
}
