import { Title } from '@solidjs/meta';
import { useNavigate, type RouteDefinition, type RouteProps } from '@solidjs/router';
import { httpStatus } from '@solidjs/web';
import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import Carousel from '../../components/Carousel';
import Icon from '../../components/Icon';
import DownloadLink from '../../components/DownloadLink';
import ElevationProfile from '../../components/ElevationProfile';
import DifficultyBadge from '../../components/DifficultyBadge';
import WaymarkIcon from '../../components/WaymarkIcon';
import PathChoice from '../../components/PathChoice';
import RouteMap from '../../components/RouteMap';
import { formatDuration, formatKm, formatMeters } from '../../lib/format';
import { cameFromHome } from '../../lib/nav';
import { findPath, MAIN_PATH, routePaths } from '../../lib/paths';
import { stepsOnProfile } from '../../lib/profile';
import { getRouteDetail, showLoops } from '../../lib/routes';
import { paths } from '../../router';

export const route = {
  preload: ({ params }) => void getRouteDetail(params.slug!),
} satisfies RouteDefinition;

export default function Circuit(props: RouteProps<'/circuits/:slug'>) {
  const route = createMemo(() => getRouteDetail(props.params.slug));
  const navigate = useNavigate();
  // Main route and variants; one is shown at a time (map, profile, figures).
  const routeList = createMemo(() => {
    const r = route();
    return r ? routePaths(r) : [];
  });
  const [selectedId, setSelectedId] = createSignal(MAIN_PATH);
  const selected = createMemo(() => findPath(routeList(), selectedId()));
  // Point shared by the map and the elevation profile (index in the selected path's profile).
  const [cursor, setCursor] = createSignal<number | null>(null);
  const select = (id: string) => {
    setSelectedId(id);
    setCursor(null);
    // The link keeps the choice: ?variante=<id> (nothing for the main route).
    const url = new URL(location.href);
    if (id) url.searchParams.set('variante', id);
    else url.searchParams.delete('variante');
    history.replaceState(history.state, '', url);
  };
  // The prerendered page shows the main route; a link with ?variante=<id> switches after hydration.
  onSettled(() => {
    const id = new URLSearchParams(location.search).get('variante');
    if (id) setSelectedId(findPath(routeList(), id).id);
  });
  // Steps of the itinerary <-> numbered circles on the map.
  const [focus, setFocus] = createSignal<{ n: number; seq: number } | null>(null);
  let focusSeq = 0;
  const onProseClick = (e: MouseEvent) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button.step-num');
    if (!btn) return;
    setFocus({ n: Number(btn.dataset.step), seq: ++focusSeq });
    document.querySelector('.route-map-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const showStep = (n: number) => {
    const li = document.getElementById(`etape-${n}`);
    if (!li) return;
    li.scrollIntoView({ behavior: 'smooth', block: 'center' });
    li.classList.remove('is-flash');
    void li.offsetWidth; // restart the animation
    li.classList.add('is-flash');
  };
  const showMap = () => {
    document.querySelector('.path-choice, .route-map-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // Back in history keeps the home page as the visitor left it; after a direct visit, open the home page.
  const back = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (cameFromHome()) history.back();
    else navigate(paths()); // with the base: navigate never adds it to a path that starts with "/"
  };

  return (
    <Show when={route()} fallback={<NotFound />}>
      {(r) => (
        <main class="page route">
          <Title>{`${r().title} - Sentiers du CAF Nancy`}</Title>
          {/* Desktop: a plain link at the top. Touch screens: a round button at the bottom right, under the thumb (CSS). */}
          <p class="back">
            <a href={paths()} onClick={back}>
              <Icon name="arrow-left" /> Tous les circuits
            </a>
          </p>
          <a class="back-fab" href={paths()} onClick={back} aria-label="Tous les circuits" title="Tous les circuits">
            <Icon name="chevron-left" />
          </a>
          <Show when={r().photos.length > 0}>
            <Carousel photos={r().photos} label={`Photos du ${r().title}`} />
          </Show>
          <h1>{r().title}</h1>
          <p class="lead">{r().summary}</p>

          <section class="facts" aria-label="Chiffres clés">
            <dl class="stats stats-large">
              <Show when={r().difficulty}>
                {(d) => <div><dt>Difficulté</dt><dd><DifficultyBadge level={d()} /></dd></div>}
              </Show>
              <div><dt>Distance</dt><dd>{formatKm(selected().distanceKm)}</dd></div>
              <Show when={selected().duration}>
                {(d) => <div><dt>Durée</dt><dd>{formatDuration(d())}</dd></div>}
              </Show>
              <div><dt>Dénivelé positif</dt><dd>{formatMeters(selected().gain)}</dd></div>
              <div><dt>Dénivelé négatif</dt><dd>{formatMeters(selected().loss)}</dd></div>
              <div><dt>Altitude</dt><dd>{selected().minEle}–{selected().maxEle} m</dd></div>
              <Show when={showLoops}>
                <div><dt>Boucle</dt><dd>{r().loop ? 'Oui' : 'Non'}</dd></div>
              </Show>
            </dl>
            <p class="start"><strong>Départ :</strong> {r().start.label}</p>
            <Show when={r().waymark}>
              {(w) => (
                <p class="waymark-line">
                  <strong>Balisage :</strong> <WaymarkIcon waymark={w()} decorative /> {w().label}
                </p>
              )}
            </Show>
          </section>

          <Show when={routeList().length > 1}>
            <PathChoice paths={routeList()} selected={selected().id} onSelect={select} />
          </Show>
          <RouteMap
            route={r()}
            paths={routeList()}
            selected={selected().id}
            onSelect={select}
            cursor={cursor()}
            onCursor={setCursor}
            focus={focus()}
            onStep={showStep}
          />
          <Show when={selected().profile.length > 1}>
            <ElevationProfile
              profile={selected().profile}
              index={cursor()}
              onIndex={setCursor}
              steps={stepsOnProfile(selected().profile, r().steps)}
            />
          </Show>

          <section class="downloads" aria-label="Téléchargements">
            <h2>Téléchargements</h2>
            <ul>
              <For each={r().downloads}>
                {(d) => (
                  <li>
                    <DownloadLink download={d} />
                  </li>
                )}
              </For>
            </ul>
          </section>

          <Show when={r().variants.length > 0}>
            <section class="variants" aria-label="Variantes">
              <h2>Variante{r().variants.length > 1 ? 's' : ''}</h2>
              <ul>
                <For each={r().variants}>
                  {(v) => (
                    <li class="variant">
                      <h3>{v.title}</h3>
                      <p>{v.summary}</p>
                      <Show when={v.distanceKm != null || v.gain != null}>
                        <p class="variant-stats">
                          <Show when={v.distanceKm != null}>{formatKm(v.distanceKm!)}</Show>
                          <Show when={v.distanceKm != null && v.gain != null}> · </Show>
                          <Show when={v.gain != null}>D+ {formatMeters(v.gain!)}</Show>
                        </p>
                      </Show>
                      <Show when={v.download} fallback={<p class="variant-missing">Trace GPX à venir</p>}>
                        {(d) => (
                          <div class="variant-actions">
                            <button
                              type="button"
                              class="btn-ghost"
                              onClick={() => {
                                select(v.id);
                                showMap();
                              }}
                            >
                              Voir sur la carte
                            </button>
                            <DownloadLink download={d()} class="btn-ghost" />
                          </div>
                        )}
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          </Show>

          {/* Our own Markdown from content/, rendered at build time: no visitor input. */}
          {/* oxlint-disable-next-line solid/no-innerhtml */}
          <article class="prose" innerHTML={r().html} onClick={onProseClick} />

        </main>
      )}
    </Show>
  );
}

function NotFound() {
  httpStatus(404);
  return (
    <main class="page">
      <Title>Circuit introuvable - Sentiers du CAF Nancy</Title>
      <h1>Circuit introuvable</h1>
      <p><a href={paths()}>Voir tous les circuits</a></p>
    </main>
  );
}
