import { Show } from 'solid-js';
import { formatDuration, formatKm, formatMeters } from '../lib/format';
import type { RouteSummary } from '../lib/types';
import { asset, paths } from '../router';
import Ffrando from './Ffrando';

export default function RouteTile(props: {
  route: RouteSummary;
  highlighted: boolean;
  onHover: (slug: string | null) => void;
}) {
  return (
    <li class="tile" data-highlighted={props.highlighted ? '' : undefined}>
      <a
        href={paths.circuits(props.route.slug)}
        onMouseEnter={() => props.onHover(props.route.slug)}
        onMouseLeave={() => props.onHover(null)}
        onFocus={() => props.onHover(props.route.slug)}
        onBlur={() => props.onHover(null)}
      >
        <div class="tile-cover">
          <Show when={props.route.cover} fallback={<span aria-hidden="true">{props.route.commune}</span>}>
            {(src) => <img src={asset(src())} alt="" loading="lazy" decoding="async" />}
          </Show>
          <Show when={props.route.loop}>
            <span class="tile-badge">Boucle</span>
          </Show>
        </div>
        <div class="tile-body">
          <h2>{props.route.title}</h2>
          <p class="tile-commune">{props.route.commune}</p>
          <dl class="tile-stats">
            <div><dt>Distance</dt><dd>{formatKm(props.route.distanceKm)}</dd></div>
            <div><dt>D+</dt><dd>{formatMeters(props.route.gain)}</dd></div>
            <div><dt>Durée</dt><dd>{formatDuration(props.route.duration)}</dd></div>
          </dl>
          <Ffrando rating={props.route.ffrando} compact />
        </div>
      </a>
    </li>
  );
}
