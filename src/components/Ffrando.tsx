import { For, Show } from 'solid-js';
import { CRITERIA, LEVEL_COLORS } from '../lib/format';
import type { FfrRating } from '../lib/types';

/**
 * The three FFRandonnée criteria as coloured badges, or a note when the
 * route has no rating yet. `compact` shows "E 2" instead of "Effort 2/5".
 */
export default function Ffrando(props: { rating: FfrRating | null; compact?: boolean }) {
  return (
    <Show when={props.rating} fallback={<span class="ffr-missing">Cotation à venir</span>}>
      {(r) => (
        <div class="ffr-wrap">
          <ul class={['ffr', { 'ffr-compact': props.compact }]} aria-label="Cotation FFRandonnée">
            <For each={CRITERIA}>
              {(c) => (
                <li class={`ffr-badge ffr-${LEVEL_COLORS[r()[c.key]]}`} title={`${c.label} ${r()[c.key]}/5`}>
                  <Show when={props.compact} fallback={<>{c.label} <strong>{r()[c.key]}</strong>/5</>}>
                    <span aria-hidden="true">{c.label[0]}</span>
                    <span class="visually-hidden">{c.label}</span> <strong>{r()[c.key]}</strong>
                  </Show>
                </li>
              )}
            </For>
          </ul>
          <Show when={r().placeholder}>
            <span class="ffr-placeholder">provisoire</span>
          </Show>
        </div>
      )}
    </Show>
  );
}
