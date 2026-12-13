import { createSignal, For, Show } from 'solid-js';
import type { Photo } from '../lib/types';
import { asset, srcset } from '../router';

/**
 * Photo carousel: a row of slides with native scroll snapping, so a swipe
 * on a phone works with no script. The script only follows the position
 * (counter, dots) and moves the row for the buttons.
 */
export default function Carousel(props: { photos: Photo[]; label: string }) {
  let track!: HTMLUListElement;
  const [index, setIndex] = createSignal(0);
  let frame = 0;

  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => setIndex(Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
  };
  const go = (i: number) => {
    const n = props.photos.length;
    const to = (i + n) % n;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: to * track.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  };

  return (
    <section class="carousel" aria-roledescription="carrousel" aria-label={props.label}>
      <ul class="carousel-track" ref={track} onScroll={onScroll} tabindex="0">
        <For each={props.photos}>
          {(p, i) => (
            <li
              class="carousel-slide"
              aria-roledescription="diapositive"
              aria-label={`${i() + 1} sur ${props.photos.length}`}
              style={{ 'background-color': p.color }}
            >
              <img
                src={asset(p.src)}
                srcset={srcset(p)}
                sizes="(min-width: 72rem) 72rem, 100vw"
                width={p.width}
                height={p.height}
                alt={p.caption}
                loading={i() === 0 ? 'eager' : 'lazy'}
                fetchpriority={i() === 0 ? 'high' : 'auto'}
                decoding="async"
              />
              <Show when={p.caption}>
                <span class="carousel-caption">{p.caption}</span>
              </Show>
            </li>
          )}
        </For>
      </ul>

      <Show when={props.photos.length > 1}>
        <button type="button" class="carousel-btn carousel-prev" aria-label="Photo précédente" onClick={() => go(index() - 1)}>
          ‹
        </button>
        <button type="button" class="carousel-btn carousel-next" aria-label="Photo suivante" onClick={() => go(index() + 1)}>
          ›
        </button>
        <span class="carousel-count" aria-hidden="true">
          {index() + 1} / {props.photos.length}
        </span>
        <div class="carousel-dots">
          <For each={props.photos}>
            {(_, i) => (
              <button
                type="button"
                aria-label={`Photo ${i() + 1}`}
                aria-current={index() === i() ? 'true' : undefined}
                onClick={() => go(i())}
              />
            )}
          </For>
        </div>
      </Show>
    </section>
  );
}
