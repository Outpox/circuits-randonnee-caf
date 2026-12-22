import { Title } from '@solidjs/meta';
import { useNavigate } from '@solidjs/router';
import { createEffect, createMemo, createSignal, flush, For, onSettled, Show } from 'solid-js';
import FilterPanel from '../components/FilterPanel';
import OverviewMap from '../components/OverviewMap';
import Icon from '../components/Icon';
import ShareTags from '../components/ShareTags';
import RouteTile from '../components/RouteTile';
import { activeCount, applyFilters, emptyFilters, fromQuery, optionCounts, toQuery, type FilterState } from '../lib/filters';
import { routes, showLoops, site } from '../lib/routes';
import { markLeftHome } from '../lib/nav';
import { FOOTER_TEXT } from '../lib/copy';
import { asset, paths, srcset } from '../router';

/** Width from which filters, list and map show side by side (keep in step with App.css). */
const WIDE = '(min-width: 64rem)';

/** Under the title, and in the preview of a shared link. */
const intro = `${routes.length} circuits balisés et entretenus par les bénévoles du CAF Nancy, avec traces GPX et topoguides.`;

/** localStorage: "1" when the visitor opened the filter column (wide screens). */
const FILTERS_OPEN_KEY = 'caf-filters-open';

export default function Home() {
  const navigate = useNavigate();

  // The prerendered page shows every route. The URL filters apply only
  // after hydration (in onSettled), so the first client render matches the HTML.
  const [filters, setFilters] = createSignal<FilterState>(emptyFilters());
  const [hydrated, setHydrated] = createSignal(false);
  const [view, setView] = createSignal<'list' | 'map'>('list');
  const [wide, setWide] = createSignal(false);
  const [highlight, setHighlight] = createSignal<string | null>(null);
  // Wide screens: the filter column, hidden by default so the map has more room. The choice is kept.
  const [filtersOpen, setFiltersOpen] = createSignal(false);
  const toggleFilters = () => {
    const open = !filtersOpen();
    setFiltersOpen(open);
    try {
      localStorage.setItem(FILTERS_OPEN_KEY, open ? '1' : '0');
    } catch {
      /* private mode: the choice is not kept */
    }
  };
  let sheet!: HTMLDialogElement;
  let layout!: HTMLDivElement;
  let toolbar!: HTMLDivElement;

  const results = createMemo(() => applyFilters(routes, filters()));
  const visible = createMemo(() => new Set(results().map((r) => r.slug)));
  const counts = createMemo(() => optionCounts(routes, filters()));
  const active = createMemo(() => activeCount(filters()));
  const communes = [...new Set(routes.map((r) => r.commune))].sort((a, b) => a.localeCompare(b, 'fr'));
  // Leaflet and the map tiles load only once the map is on screen. After
  // that the map stays loaded (hidden in list view), so a switch back is instant.
  const [mapWanted, setMapWanted] = createSignal(false);
  const showMap = createMemo(() => hydrated() && (wide() || mapWanted()));

  onSettled(() => {
    const fromUrl = fromQuery(location.search);
    // An old link with ?boucle=1: no active filter without its button.
    setFilters({ ...fromUrl, loop: showLoops && fromUrl.loop });
    if (new URLSearchParams(location.search).get('vue') === 'carte') {
      setView('map');
      setMapWanted(true);
      // A shared map link on a phone: show the map, not the hero. Only from the
      // top of the page, so a scroll position that Back restores is kept.
      if (!window.matchMedia(WIDE).matches && window.scrollY === 0) {
        // After the DOM shows the map, or the page is too short to scroll.
        // (flush() is not allowed inside onSettled: wait for the microtask after it.)
        queueMicrotask(scrollToMap);
      }
    }
    setHydrated(true);
    try {
      setFiltersOpen(localStorage.getItem(FILTERS_OPEN_KEY) === '1');
    } catch {
      /* no storage: closed */
    }
    const mq = window.matchMedia(WIDE);
    setWide(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
      markLeftHome(); // the home page closes: the visitor goes to another page of the site
    };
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
  // paths() adds the base ("/circuits-randonnee-caf" on GitHub Pages): navigate never adds it to a path that starts with "/".
  const open = (slug: string) => navigate(paths.circuits(slug)());

  const scrollToMap = () => {
    const top = layout.getBoundingClientRect().top + window.scrollY - toolbar.offsetHeight;
    // Also from below (the list was scrolled further): Firefox for Android then keeps the page
    // too low and shifts its visible area, and the toolbar shows below an empty band.
    if (Math.round(window.scrollY) !== Math.round(top)) window.scrollTo({ top, behavior: 'instant' });
  };

  /**
   * List <-> map switch on a phone: the strip slides sideways (CSS). For the
   * map, the page scrolls so the map fills the screen under the toolbar.
   */
  const switchView = (next: 'list' | 'map') => {
    if (next === view()) return;
    setView(next);
    if (next === 'map') {
      setMapWanted(true);
      flush(); // the map pane must be in the DOM before the scroll
      scrollToMap();
    }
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
      <ShareTags
        title="Sentiers du Club Alpin Français de Nancy"
        description={intro}
        path=""
        image="site/share.jpg"
        imageAlt="Vue sur la vallée de la Moselle"
      />

      <section class="hero">
        <Show when={site.hero}>
          {(p) => (
            <img
              src={asset(p().src)}
              srcset={srcset(p())}
              // On a phone the hero is small and dark: a smaller file is enough.
              sizes="(max-width: 40rem) 80vw, 100vw"
              alt=""
              fetchpriority="high"
              style={{ 'background-color': p().color }}
            />
          )}
        </Show>
        <div class="hero-text">
          <h1>Sentiers du Club Alpin Français de Nancy</h1>
          <p>
            {intro}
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
        <button
          type="button"
          class="btn-filters"
          aria-controls={wide() ? 'filters-side' : undefined}
          aria-expanded={wide() ? (filtersOpen() ? 'true' : 'false') : undefined}
          onClick={() => (wide() ? toggleFilters() : sheet.showModal())}
        >
          Filtres
          <Show when={active() > 0}>
            <span class="btn-count">{active()}</span>
          </Show>
        </button>
        <div class="view-switch" role="group" aria-label="Affichage" data-view={view()}>
          <button type="button" aria-pressed={view() === 'list' ? 'true' : 'false'} onClick={() => switchView('list')}>
            Liste
          </button>
          <button type="button" aria-pressed={view() === 'map' ? 'true' : 'false'} onClick={() => switchView('map')}>
            Carte
          </button>
        </div>
      </div>

      <div class="layout" ref={layout} data-view={view()} data-filters={filtersOpen() ? 'open' : undefined}>
        <aside class="filters-side" id="filters-side" aria-label="Filtres">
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
          <p class="results-footer">{FOOTER_TEXT}</p>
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
            <Icon name="close" />
          </button>
        </div>
        {panel(() => sheet.close())}
      </dialog>
    </main>
  );
}
