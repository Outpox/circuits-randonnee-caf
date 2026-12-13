import { Title } from '@solidjs/meta';
import { For } from 'solid-js';
import Ffrando from '../components/Ffrando';
import { formatDuration, formatKm, formatMeters } from '../lib/format';
import { routes } from '../lib/routes';
import { asset, paths } from '../router';

export default function Home() {
  return (
    <main class="page">
      <Title>Sentiers du CAF Nancy</Title>
      <h1>Nos circuits de randonnée</h1>
      <p class="lead">
        {routes.length} circuits balisés autour de Nancy. Filtres et carte : à venir.
      </p>
      <ul class="tiles">
        <For each={routes}>
          {(r) => (
            <li class="tile">
              <a href={paths.circuits(r.slug)}>
                <div class="tile-cover">
                  {r.cover ? <img src={asset(r.cover)} alt="" loading="lazy" /> : <span aria-hidden="true">{r.commune}</span>}
                </div>
                <div class="tile-body">
                  <h2>{r.title}</h2>
                  <p class="tile-commune">{r.commune}</p>
                  <dl class="stats">
                    <div><dt>Distance</dt><dd>{formatKm(r.distanceKm)}</dd></div>
                    <div><dt>D+</dt><dd>{formatMeters(r.gain)}</dd></div>
                    <div><dt>Durée</dt><dd>{formatDuration(r.duration)}</dd></div>
                  </dl>
                  <Ffrando rating={r.ffrando} />
                </div>
              </a>
            </li>
          )}
        </For>
      </ul>
    </main>
  );
}
