import { createSignal, For, Show } from 'solid-js';
import type { Photo } from '../lib/types';
import { asset, srcset } from '../router';

const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');

/** Index of the slide shown in a scroll-snap row. */
const slideIndex = (track: HTMLElement) => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));

/**
 * Photo carousel: a row of slides with native scroll snapping, so a swipe
 * on a phone works with no script. The script only follows the position
 * (counter, dots) and moves the row for the buttons.
 *
 * A tap on a photo opens it full screen in an overlay (a <dialog>), with
 * the same swipe between photos.
 */
export default function Carousel(props: { photos: Photo[]; label: string }) {
  let track!: HTMLUListElement;
  let viewer!: HTMLDialogElement;
  let viewerTrack!: HTMLUListElement;
  const [index, setIndex] = createSignal(0);
  const [viewerIndex, setViewerIndex] = createSignal(0);
  let frame = 0;

  // Reads the row from the event: the refs are not set yet when the JSX runs.
  const follow = (set: (i: number) => void) => (e: Event) => {
    const el = e.currentTarget as HTMLElement;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => set(slideIndex(el)));
  };
  const go = (row: HTMLElement, i: number, behavior: ScrollBehavior = smooth()) => {
    const n = props.photos.length;
    row.scrollTo({ left: ((i + n) % n) * row.clientWidth, behavior });
  };

  const openViewer = (i: number) => {
    viewer.showModal();
    setViewerIndex(i);
    go(viewerTrack, i, 'instant');
  };
  // On close, the carousel shows the last photo seen in the viewer.
  const onViewerClose = () => go(track, viewerIndex(), 'instant');

  return (
    <section class="carousel" aria-roledescription="carrousel" aria-label={props.label}>
      <ul class="carousel-track" ref={track} onScroll={follow(setIndex)} tabindex="0">
        <For each={props.photos}>
          {(p, i) => (
            <li
              class="carousel-slide"
              aria-roledescription="diapositive"
              aria-label={`${i() + 1} sur ${props.photos.length}`}
              style={{ 'background-color': p.color }}
            >
              <button type="button" class="carousel-open" onClick={() => openViewer(i())} aria-label="Voir la photo en plein écran">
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
              </button>
              <Show when={p.caption}>
                <span class="carousel-caption">{p.caption}</span>
              </Show>
            </li>
          )}
        </For>
      </ul>

      <Show when={props.photos.length > 1}>
        <button type="button" class="carousel-btn carousel-prev" aria-label="Photo précédente" onClick={() => go(track, index() - 1)}>
          ‹
        </button>
        <button type="button" class="carousel-btn carousel-next" aria-label="Photo suivante" onClick={() => go(track, index() + 1)}>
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
                onClick={() => go(track, i())}
              />
            )}
          </For>
        </div>
      </Show>

      <dialog class="viewer" ref={viewer} aria-label={props.label} onClose={onViewerClose}>
        <ul class="viewer-track" ref={viewerTrack} onScroll={follow(setViewerIndex)}>
          <For each={props.photos}>
            {(p) => (
              <li class="viewer-slide">
                <img src={asset(p.src)} srcset={srcset(p)} sizes="100vw" alt={p.caption} loading="lazy" decoding="async" />
                <Show when={p.caption}>
                  <span class="viewer-caption">{p.caption}</span>
                </Show>
              </li>
            )}
          </For>
        </ul>
        <span class="viewer-count" aria-hidden="true">
          {viewerIndex() + 1} / {props.photos.length}
        </span>
        <button type="button" class="viewer-close" aria-label="Fermer" onClick={() => viewer.close()}>
          ×
        </button>
        <Show when={props.photos.length > 1}>
          <button type="button" class="carousel-btn viewer-prev" aria-label="Photo précédente" onClick={() => go(viewerTrack, viewerIndex() - 1)}>
            ‹
          </button>
          <button type="button" class="carousel-btn viewer-next" aria-label="Photo suivante" onClick={() => go(viewerTrack, viewerIndex() + 1)}>
            ›
          </button>
        </Show>
      </dialog>
    </section>
  );
}
