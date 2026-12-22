import { Show } from 'solid-js';
import { formatDuration, formatKm, formatMeters } from '../lib/format';
import { showLoops } from '../lib/routes';
import type { RouteSummary } from '../lib/types';
import { asset, paths, srcset } from '../router';
import Icon from './Icon';
import WaymarkIcon from './WaymarkIcon';
import DifficultyBadge from './DifficultyBadge';

/**
 * Hover links the card and its trace on the map. Only a real mouse counts:
 * a phone sends fake mouse events on touch and never "leaves", so the
 * highlight would stay on.
 */
const isMouse = (e: PointerEvent) => e.pointerType === 'mouse';

export default function RouteTile(props: {
  route: RouteSummary;
  highlighted: boolean;
  onHover: (slug: string | null) => void;
}) {
  return (
    <li class="tile" data-highlighted={props.highlighted ? '' : undefined}>
      <a
        href={paths.circuits(props.route.slug)()}
        onPointerEnter={(e) => isMouse(e) && props.onHover(props.route.slug)}
        onPointerLeave={(e) => isMouse(e) && props.onHover(null)}
        onFocus={() => props.onHover(props.route.slug)}
        onBlur={() => props.onHover(null)}
      >
        <div class="tile-cover" style={{ 'background-color': props.route.cover?.color }}>
          <Show when={props.route.cover} fallback={<span aria-hidden="true">{props.route.commune}</span>}>
            {(p) => (
              <img
                src={asset(p().src)}
                srcset={srcset(p())}
                // Phone: a 7.5rem column. Tablet: 2 columns. Desktop: 9rem column, then 2 columns from 90rem.
                sizes="(min-width: 90rem) 30vw, (min-width: 64rem) 9rem, (min-width: 40rem) 50vw, 7.5rem"
                width={p().width}
                height={p().height}
                alt=""
                loading="lazy"
                decoding="async"
              />
            )}
          </Show>
          <Show when={props.route.waymark}>{(w) => <WaymarkIcon waymark={w()} class="tile-waymark" />}</Show>
          <Show when={showLoops && props.route.loop}>
            <span class="tile-badge">Boucle</span>
          </Show>
        </div>
        <div class="tile-body">
          <h2>
            {props.route.title}
            {/* After the title: a line of its own would make the tile taller. */}
            <Show when={props.route.variants.length > 0}>
              <span class="tile-variants"> · {props.route.variants.length + 1} parcours</span>
            </Show>
          </h2>
          <p class="tile-commune">{props.route.commune}</p>
          <p class="tile-summary">{props.route.summary}</p>
          <dl class="tile-stats">
            <div><dt>Distance</dt><dd>{formatKm(props.route.distanceKm)}</dd></div>
            <div><dt>D+</dt><dd><Icon name="ascent" />{formatMeters(props.route.gain)}</dd></div>
            <div><dt>Durée</dt><dd><Icon name="clock" />{formatDuration(props.route.duration)}</dd></div>
          </dl>
          <Show when={props.route.difficulty}>{(d) => <DifficultyBadge level={d()} class="tile-difficulty" />}</Show>
        </div>
      </a>
    </li>
  );
}
