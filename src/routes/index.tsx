import { Title } from '@solidjs/meta';
import { useNavigate } from '@solidjs/router';
import { createEffect, createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import FilterPanel from '../components/FilterPanel';
import OverviewMap from '../components/OverviewMap';
import RouteTile from '../components/RouteTile';
import { activeCount, applyFilters, emptyFilters, fromQuery, optionCounts, toQuery, type FilterState } from '../lib/filters';
import { routes } from '../lib/routes';
import { asset } from '../router';

/** Width from which filters, list and map show side by side (keep in step with App.css). */
const WIDE = '(min-width: 64rem)';

export default function Home() {
  const navigate = useNavigate();

  // The prerendered page shows every route. The URL filters apply only
  // after hydration (in onSettled), so the first client render matches the HTML.
  const [filters, setFilters] = createSignal<FilterState>(emptyFilters());
  const [hydrated, setHydrated] = createSignal(false);
  const [view, setView] = createSignal<'list' | 'map'>('list');
  const [wide, setWide] = createSignal(false);
  const [highlight, setHighlight] = createSignal<string | null>(null);
  let sheet!: HTMLDialogElement;
  let layout!: HTMLDivElement;
  let toolbar!: HTMLDivElement;

  const results = createMemo(() => applyFilters(routes, filters()));
  const visible = createMemo(() => new Set(results().map((r) => r.slug)));
  const counts = createMemo(() => optionCounts(routes, filters()));
  const active = createMemo(() => activeCount(filters()));
  const communes = [...new Set(routes.map((r) => r.commune))].sort((a, b) => a.localeCompare(b, 'fr'));
  // Leaflet and the map tiles load only once the map is on screen.
  const showMap = createMemo(() => hydrated() && (wide() || view() === 'map'));

  onSettled(() => {
    setFilters(fromQuery(location.search));
    if (new URLSearchParams(location.search).get('vue') === 'carte') setView('map');
    setHydrated(true);
    const mq = window.matchMedia(WIDE);
    setWide(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  });

  // Keep the URL in step with the filters and the view, so Back, a reload or a shared link restore them.
  createEffect(
    () => {
      if (!hydrated()) return null;
      const q = toQuery(filters());
      const v = view() === 'map' ? 'vue=carte' : '';
      return [q, v].filter(Boolean).join('&');
    },
    (query) => {
      if (query === null) return;
      const url = `${location.pathname}${query ? `?${query}` : ''}${location.hash}`;
      if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(history.state, '', url);
    },
  );

  const reset = () => setFilters({ ...emptyFilters(), q: filters().q });
  const open = (slug: string) => navigate(`/circuits/${slug}`);

  // On a phone the map fills the screen under the toolbar: scroll the hero away.
  const showMapView = () => {
    setView('map');
    // After the DOM update: before it, the map is hidden and the page is too short to scroll.
    onSettled(() => {
      const top = layout.getBoundingClientRect().top + window.scrollY - toolbar.offsetHeight;
      if (window.scrollY < top) window.scrollTo({ top, behavior: 'instant' });
    });
  };

  const panel = (onClose?: () => void) => (
    <FilterPanel
      state={filters()}
      counts={counts()}
      communes={communes}
      resultCount={results().length}
      onChange={setFilters}
      onReset={reset}
      onClose={onClose}
    />
  );

  return (
    <main class="home">
      <Title>Sentiers du CAF Nancy</Title>

      <section class="hero">
        <img src={asset('images/hero.jpg')} alt="" fetchpriority="high" />
        <div class="hero-text">
          <h1>Sentiers du Club Alpin de Nancy</h1>
          <p>
            {routes.length} circuits balisés et entretenus par les bénévoles du CAF Nancy, avec traces GPX et
            topoguides.
          </p>
        </div>
      </section>

      <div class="toolbar" ref={toolbar}>
        <label class="search">
          <span class="visually-hidden">Rechercher un circuit</span>
          <input
            type="search"
            placeholder="Rechercher (commune, lieu…)"
            value={filters().q}
            onInput={(e) => setFilters({ ...filters(), q: e.currentTarget.value })}
          />
        </label>
        <button type="button" class="btn-filters" onClick={() => sheet.showModal()}>
          Filtres
          <Show when={active() > 0}>
            <span class="btn-count">{active()}</span>
          </Show>
        </button>
        <div class="view-switch" role="group" aria-label="Affichage">
          <button type="button" aria-pressed={view() === 'list' ? 'true' : 'false'} onClick={() => setView('list')}>
            Liste
          </button>
          <button type="button" aria-pressed={view() === 'map' ? 'true' : 'false'} onClick={showMapView}>
            Carte
          </button>
        </div>
      </div>

      <div class="layout" ref={layout} data-view={view()}>
        <aside class="filters-side" aria-label="Filtres">
          {panel()}
        </aside>

        <section class="results" aria-live="polite">
          <p class="results-count">
            {results().length} circuit{results().length > 1 ? 's' : ''}
            <Show when={active() > 0 || filters().q}>
              {' '}
              <button type="button" class="link" onClick={() => setFilters(emptyFilters())}>
                tout afficher
              </button>
            </Show>
          </p>
          <Show
            when={results().length > 0}
            fallback={<p class="empty">Aucun circuit ne correspond. Essayez d'enlever un filtre.</p>}
          >
            <ul class="tiles">
              <For each={results()}>
                {(r) => <RouteTile route={r} highlighted={highlight() === r.slug} onHover={setHighlight} />}
              </For>
            </ul>
          </Show>
        </section>

        <section class="map-pane" aria-label="Carte">
          <Show when={showMap()} fallback={<div class="overview-map map-placeholder" />}>
            <OverviewMap
              routes={routes}
              visible={visible()}
              highlight={highlight()}
              onHighlight={setHighlight}
              onOpen={open}
            />
          </Show>
        </section>
      </div>

      <dialog class="filters-sheet" ref={sheet} aria-label="Filtres" onClick={(e) => e.target === sheet && sheet.close()}>
        <div class="sheet-head">
          <h2>Filtres</h2>
          <button type="button" class="sheet-close" aria-label="Fermer" onClick={() => sheet.close()}>
            ×
          </button>
        </div>
        {panel(() => sheet.close())}
      </dialog>
    </main>
  );
}
