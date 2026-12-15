import { For, Show } from 'solid-js';
import { SHOW_FFRANDO } from '../lib/features';
import { FACETS, toggle, type FilterState } from '../lib/filters';
import { LEVEL_COLORS } from '../lib/format';

export interface FilterPanelProps {
  state: FilterState;
  counts: Record<string, Record<string, number>>;
  communes: string[];
  resultCount: number;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  /** Set in the mobile sheet: shows the "Voir n circuits" button. */
  onClose?: () => void;
}

const pressed = (on: boolean) => (on ? 'true' : 'false');

/** Filter chips. Each chip shows how many routes it would leave. */
export default function FilterPanel(props: FilterPanelProps) {
  const setFacet = (key: string, id: string) =>
    props.onChange({ ...props.state, facets: { ...props.state.facets, [key]: toggle(props.state.facets[key], id) } });

  return (
    <div class="filter-panel">
      <fieldset class="facet">
        <legend>Type de parcours</legend>
        <div class="chips">
          <button
            type="button"
            class="chip"
            aria-pressed={pressed(props.state.loop)}
            onClick={() => props.onChange({ ...props.state, loop: !props.state.loop })}
          >
            Boucle uniquement
          </button>
          <button
            type="button"
            class="chip"
            aria-pressed={pressed(props.state.variants)}
            onClick={() => props.onChange({ ...props.state, variants: !props.state.variants })}
          >
            Avec variantes
          </button>
        </div>
      </fieldset>

      <For each={FACETS}>
        {(facet) => (
          <fieldset class="facet">
            <legend>{facet.label}</legend>
            <div class="chips">
              <For each={facet.options}>
                {(o) => (
                  <button
                    type="button"
                    class={['chip', o.level && `chip-level ffr-${LEVEL_COLORS[o.level]}`]}
                    aria-pressed={pressed(!!props.state.facets[facet.key]?.includes(o.id))}
                    disabled={!props.state.facets[facet.key]?.includes(o.id) && !props.counts[facet.key]?.[o.id]}
                    onClick={() => setFacet(facet.key, o.id)}
                  >
                    {o.label}
                    <span class="chip-count">{props.counts[facet.key]?.[o.id] ?? 0}</span>
                  </button>
                )}
              </For>
            </div>
          </fieldset>
        )}
      </For>

      <Show when={props.communes.length > 1}>
        <fieldset class="facet">
          <legend>Commune de départ</legend>
          <div class="chips">
            <For each={props.communes}>
              {(c) => (
                <button
                  type="button"
                  class="chip"
                  aria-pressed={pressed(props.state.commune.includes(c))}
                  disabled={!props.state.commune.includes(c) && !props.counts.commune?.[c]}
                  onClick={() => props.onChange({ ...props.state, commune: toggle(props.state.commune, c) })}
                >
                  {c}
                  <span class="chip-count">{props.counts.commune?.[c] ?? 0}</span>
                </button>
              )}
            </For>
          </div>
        </fieldset>
      </Show>

      <Show when={SHOW_FFRANDO}>
        <p class="filter-note">Cotation FFRandonnée de 1 (facile) à 5 (très difficile).</p>
      </Show>

      <div class="filter-actions">
        <button type="button" class="btn-ghost" onClick={() => props.onReset()}>
          Effacer les filtres
        </button>
        <Show when={props.onClose}>
          <button type="button" class="btn" onClick={() => props.onClose?.()}>
            Voir {props.resultCount} circuit{props.resultCount > 1 ? 's' : ''}
          </button>
        </Show>
      </div>
    </div>
  );
}
