import { Title } from '@solidjs/meta';
import type { RouteDefinition, RouteProps } from '@solidjs/router';
import { httpStatus } from '@solidjs/web';
import { createMemo, For, Show } from 'solid-js';
import Ffrando from '../../components/Ffrando';
import { formatBytes, formatDuration, formatKm, formatMeters } from '../../lib/format';
import { getRouteDetail } from '../../lib/routes';
import { asset, paths } from '../../router';

export const route = {
  preload: ({ params }) => void getRouteDetail(params.slug!),
} satisfies RouteDefinition;

export default function Circuit(props: RouteProps<'/circuits/:slug'>) {
  const route = createMemo(() => getRouteDetail(props.params.slug));

  return (
    <Show when={route()} fallback={<NotFound />}>
      {(r) => (
        <main class="page route">
          <Title>{`${r().title} - Sentiers du CAF Nancy`}</Title>
          <p class="back"><a href={paths()}>← Tous les circuits</a></p>
          <h1>{r().title}</h1>
          <p class="lead">{r().summary}</p>
          <Show when={r().cover}>
            {(src) => <img class="route-cover" src={asset(src())} alt="" />}
          </Show>

          <section class="facts" aria-label="Chiffres clés">
            <dl class="stats stats-large">
              <div><dt>Distance</dt><dd>{formatKm(r().distanceKm)}</dd></div>
              <div><dt>Durée</dt><dd>{formatDuration(r().duration)}</dd></div>
              <div><dt>Dénivelé positif</dt><dd>{formatMeters(r().gain)}</dd></div>
              <div><dt>Dénivelé négatif</dt><dd>{formatMeters(r().loss)}</dd></div>
              <div><dt>Altitude</dt><dd>{r().minEle}–{r().maxEle} m</dd></div>
              <div><dt>Boucle</dt><dd>{r().loop ? 'Oui' : 'Non'}</dd></div>
            </dl>
            <Ffrando rating={r().ffrando} />
            <p class="start"><strong>Départ :</strong> {r().start.label}</p>
          </section>

          <section class="downloads" aria-label="Téléchargements">
            <h2>Téléchargements</h2>
            <ul>
              <For each={r().downloads}>
                {(d) => (
                  <li>
                    <a class={`btn btn-${d.kind}`} href={asset(d.href)} download>
                      {d.label} <small>({formatBytes(d.bytes)})</small>
                    </a>
                  </li>
                )}
              </For>
            </ul>
          </section>

          {/* Our own Markdown from content/, rendered at build time: no visitor input. */}
          {/* oxlint-disable-next-line solid/no-innerhtml */}
          <article class="prose" innerHTML={r().html} />

          <Show when={r().photos.length > 0}>
            <section class="gallery" aria-label="Photos">
              <h2>Photos</h2>
              <ul>
                <For each={r().photos}>
                  {(p) => (
                    <li>
                      <a href={asset(p)}>
                        <img src={asset(p)} alt="" loading="lazy" />
                      </a>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          </Show>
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
