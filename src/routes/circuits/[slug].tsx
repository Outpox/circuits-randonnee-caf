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
import StartCoords from '../../components/StartCoords';
import ShareTags from '../../components/ShareTags';
import RouteMap from '../../components/RouteMap';
import { formatDuration, formatKm, formatMeters } from '../../lib/format';
import { cameFromHome } from '../../lib/nav';
import { findPath, MAIN_PATH, routePaths } from '../../lib/paths';
import { stepsOnProfile } from '../../lib/profile';
import { shareDescription, shareTitle } from '../../lib/share';
import { getRouteDetail, showLoops } from '../../lib/routes';
import { paths } from '../../router';

/** Width from which the map stays next to the text (keep in step with App.css). */
const SIDE_BY_SIDE = '(min-width: 64rem)';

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
    document.querySelector('.route-map-wrap')?.scrollIntoView({
      behavior: 'smooth',
      // Side by side, the map is already in view: the text must not move.
      block: window.matchMedia(SIDE_BY_SIDE).matches ? 'nearest' : 'center',
    });
  };
  const showStep = (n: number) => {
    const li = document.getElementById(`etape-${n}`);
    if (!li) return;
    li.scrollIntoView({ behavior: 'smooth', block: 'center' });
    li.classList.remove('is-flash');
    void li.offsetWidth; // restart the animation
    li.classList.add('is-flash');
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
          <ShareTags
            title={shareTitle(r())}
            description={shareDescription(r())}
            path={`circuits/${r().slug}/`}
            image={`routes/${r().slug}/share.jpg`}
            imageAlt={`Tracé du ${r().title}`}
          />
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
            <div class="start">
              <p><strong>Départ :</strong> {selected().start.label}</p>
              <StartCoords start={selected().start} />
            </div>
            <For each={r().access}>
              {(a) => (
                <div class="start access">
                  <p>
                    <strong>Autre départ :</strong> {a.start.label} (+{formatKm(2 * a.distanceKm)} aller-retour, {a.summary}){' '}
                    <DownloadLink download={a.download} class="access-gpx" label="GPX liaison" />
                  </p>
                  <StartCoords start={a.start} />
                </div>
              )}
            </For>
            <Show when={r().waymark}>
              {(w) => (
                <p class="waymark-line">
                  <strong>Balisage :</strong> <WaymarkIcon waymark={w()} decorative /> {w().label}
                </p>
              )}
            </Show>
            {/* The figures above follow the selected path, and so does the GPX. */}
            <div class="downloads">
              <Show when={selected().download}>
                {(d) => <DownloadLink download={d()} label={selected().id === MAIN_PATH ? 'Trace GPX' : 'GPX variante'} stacked />}
              </Show>
              <Show when={r().downloads.find((d) => d.kind === 'pdf')}>
                {(d) => <DownloadLink download={d()} class="btn-ghost" label="Topoguide" stacked />}
              </Show>
            </div>
          </section>

          {/* Wide screens: the text on the left, the map and the profile stay in view on the right (CSS). */}
          <div class="route-body">
            <Show when={r().variants.length > 0}>
              <PathChoice
                paths={routeList()}
                selected={selected().id}
                onSelect={select}
                missing={r().variants.filter((v) => !routeList().some((p) => p.id === v.id))}
              />
            </Show>
            <div class="route-visuals">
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
            </div>
            <div class="route-text">
              {/* Our own Markdown from content/, rendered at build time: no visitor input. */}
              {/* oxlint-disable-next-line solid/no-innerhtml */}
              <article class="prose" innerHTML={r().html} onClick={onProseClick} />
            </div>
          </div>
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
