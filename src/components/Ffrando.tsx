import { For, Show } from 'solid-js';
import { CRITERIA, LEVEL_COLORS } from '../lib/format';
import type { FfrRating } from '../lib/types';

/** The three FFRandonnée criteria as coloured badges, or a note when the route has no rating yet. */
export default function Ffrando(props: { rating: FfrRating | null }) {
  return (
    <Show when={props.rating} fallback={<span class="ffr-missing">Cotation à venir</span>}>
      {(r) => (
        <ul class="ffr" aria-label="Cotation FFRandonnée">
          <For each={CRITERIA}>
            {(c) => (
              <li class={`ffr-badge ffr-${LEVEL_COLORS[r()[c.key]]}`}>
                {c.label} <strong>{r()[c.key]}</strong>/5
              </li>
            )}
          </For>
        </ul>
      )}
    </Show>
  );
}
