import { createEffect, createSignal, For, onSettled, Show } from 'solid-js';
import { createPinchZoom } from '../lib/pinchZoom';
import type { Photo } from '../lib/types';
import { asset, srcset } from '../router';
import Icon from './Icon';

const smooth = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');

/**
 * A scroll-snap row of photos that loops. The row holds a copy of the last
 * photo before the first one and a copy of the first photo after the last
 * one. When the scroll stops on a copy, the row jumps (instantly) to the
 * real photo with the same image, so the visitor sees no jump.
 *
 * `looped` false: no copies (one photo, or the prerendered HTML, where the
 * copy before the first photo would show first until the script runs).
 */
function createLoopRow(count: () => number, looped: () => boolean) {
  let row: HTMLElement | undefined;
  const [pos, setPos] = createSignal(0);
  let frame = 0;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const offset = () => (looped() ? 1 : 0);
  const width = () => Math.max(1, row?.clientWidth ?? 1);
  /** Index of the real photo shown, 0 to count - 1. */
  const index = () => {
    const n = count();
    return (((pos() - offset()) % n) + n) % n;
  };

  let drag: { x: number; left: number; moved: boolean } | null = null;

  const wrap = () => {
    if (!row || drag) return;
    row.classList.remove('is-dragging'); // a mouse drag ended: snapping again
    if (!looped()) return;
    const n = count();
    const p = Math.round(row.scrollLeft / width());
    if (p === 0) row.scrollLeft = n * width();
    else if (p === n + 1) row.scrollLeft = width();
  };
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => row && setPos(Math.round(row.scrollLeft / width())));
    // Safari has no "scrollend" event: a short pause in the scroll events is the end.
    clearTimeout(settle);
    settle = setTimeout(wrap, 150);
  };
  /** Shows photo i. With the loop, i = -1 and i = count go to the copies, then wrap() jumps. */
  const go = (i: number, behavior: ScrollBehavior = smooth()) => {
    if (!row) return;
    const n = count();
    const target = looped() ? Math.max(-1, Math.min(n, i)) : ((i % n) + n) % n;
    const left = (target + offset()) * width();
    // Already there (a mouse drag that ended on the photo): no scroll, so no
    // "scrollend" either. Jump off a copy now, or the row stays on it at its
    // end and cannot go further.
    if (Math.abs(row.scrollLeft - left) < 1) {
      setPos(target + offset());
      wrap();
      return;
    }
    row.scrollTo({ left, behavior });
    if (behavior === 'instant') setPos(target + offset()); // no wait for the scroll event: the counter is right at once
  };
  /**
   * Mouse drag (a touch screen swipes natively). While the mouse moves, the
   * row follows it with no snapping; on release it goes to the next or the
   * previous photo if the drag was longer than 15 % of the width, else back.
   */
  const onPointerDown = (e: PointerEvent) => {
    if (!row || e.pointerType !== 'mouse' || e.button !== 0) return;
    // No native image drag and no text selection: the browser would take the
    // mouse moves for itself and cancel ours (pointercancel). The click still comes.
    e.preventDefault();
    drag = { x: e.clientX, left: row.scrollLeft, moved: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!row || !drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      row.classList.add('is-dragging');
      row.setPointerCapture(e.pointerId);
    }
    // At most one photo: the release then goes to the next or the previous one.
    row.scrollLeft = drag.left - Math.max(-width(), Math.min(width(), dx));
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!row || !drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    // The release must not open the photo under the mouse.
    // If no click comes (release outside the row), the next real click must still work.
    const eat = (c: Event) => c.stopPropagation();
    row.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => row?.removeEventListener('click', eat, { capture: true }), 400);
    const dx = e.clientX - d.x;
    const step = Math.abs(dx) > width() * 0.15 ? -Math.sign(dx) : 0;
    go(Math.round(d.left / width()) - offset() + step);
  };

  const ref = (el: HTMLElement) => {
    row = el;
    el.addEventListener('scrollend', wrap);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('dragstart', (e) => e.preventDefault());
  };
  return { ref, onScroll, go, index };
}

/**
 * Photo carousel: a row of slides with native scroll snapping, so a swipe
 * on a phone works with no script. The script follows the position
 * (counter, dots), moves the row for the buttons and makes the row loop.
 *
 * A tap on a photo opens it full screen in an overlay (a <dialog>), with
 * the same swipe between photos.
 */
export default function Carousel(props: { photos: Photo[]; label: string }) {
  let viewer!: HTMLDialogElement;
  const n = () => props.photos.length;
  const [hydrated, setHydrated] = createSignal(false);
  onSettled(() => {
    setHydrated(true);
  });

  const strip = createLoopRow(n, () => hydrated() && n() > 1);
  const view = createLoopRow(n, () => n() > 1);
  const zoom = createPinchZoom();
  // Another photo in the viewer: the zoomed one goes back to 1x.
  createEffect(view.index, () => zoom.reset());

  // The copies appear after hydration: keep the first photo in view.
  createEffect(hydrated, (h) => {
    if (h && n() > 1) strip.go(0, 'instant');
  });

  /** The photos in the row, with the copies at the two ends when the row loops. */
  const slides = (looped: boolean) => {
    const real = props.photos.map((p, i) => ({ p, i, copy: false }));
    if (!looped) return real;
    const last = n() - 1;
    return [{ p: props.photos[last], i: last, copy: true }, ...real, { p: props.photos[0], i: 0, copy: true }];
  };

  const openViewer = (i: number) => {
    viewer.showModal();
    view.go(i, 'instant');
  };
  // On close, the carousel shows the last photo seen in the viewer.
  const onViewerClose = () => {
    zoom.reset();
    strip.go(view.index(), 'instant');
  };

  return (
    <section class="carousel" aria-roledescription="carrousel" aria-label={props.label}>
      <ul class="carousel-track" ref={strip.ref} onScroll={strip.onScroll} tabindex="0">
        <For each={slides(hydrated() && n() > 1)}>
          {(s) => (
            <li
              class="carousel-slide"
              aria-roledescription={s.copy ? undefined : 'diapositive'}
              aria-label={s.copy ? undefined : `${s.i + 1} sur ${n()}`}
              aria-hidden={s.copy ? 'true' : undefined}
              style={{ 'background-color': s.p.color }}
            >
              <button
                type="button"
                class="carousel-open"
                onClick={() => openViewer(s.i)}
                aria-label="Voir la photo en plein écran"
                tabindex={s.copy ? -1 : undefined}
              >
                <img
                  src={asset(s.p.src)}
                  srcset={srcset(s.p)}
                  sizes="(min-width: 72rem) 72rem, 100vw"
                  width={s.p.width}
                  height={s.p.height}
                  alt={s.copy ? '' : s.p.caption}
                  loading={s.i === 0 && !s.copy ? 'eager' : 'lazy'}
                  fetchpriority={s.i === 0 && !s.copy ? 'high' : 'auto'}
                  decoding="async"
                  draggable="false"
                />
              </button>
              <Show when={s.p.caption}>
                <span class="carousel-caption">{s.p.caption}</span>
              </Show>
            </li>
          )}
        </For>
      </ul>

      <Show when={n() > 1}>
        <button type="button" class="carousel-btn carousel-prev" aria-label="Photo précédente" onClick={() => strip.go(strip.index() - 1)}>
          <Icon name="chevron-left" />
        </button>
        <button type="button" class="carousel-btn carousel-next" aria-label="Photo suivante" onClick={() => strip.go(strip.index() + 1)}>
          <Icon name="chevron-right" />
        </button>
        <span class="carousel-count" aria-hidden="true">
          {strip.index() + 1} / {n()}
        </span>
        <div class="carousel-dots">
          <For each={props.photos}>
            {(_, i) => (
              <button
                type="button"
                aria-label={`Photo ${i() + 1}`}
                aria-current={strip.index() === i() ? 'true' : undefined}
                onClick={() => strip.go(i())}
              />
            )}
          </For>
        </div>
      </Show>

      <dialog class="viewer" ref={viewer} aria-label={props.label} onClose={onViewerClose}>
        <ul
          class="viewer-track"
          ref={(el) => {
            zoom.ref(el); // first: its capture listeners see a drag of a zoomed photo before the row does
            view.ref(el);
          }}
          onScroll={view.onScroll}
        >
          <For each={slides(n() > 1)}>
            {(s) => (
              <li class="viewer-slide" aria-hidden={s.copy ? 'true' : undefined}>
                <img src={asset(s.p.src)} srcset={srcset(s.p)} sizes="100vw" alt={s.copy ? '' : s.p.caption} loading="lazy" decoding="async"
                  draggable="false" />
                <Show when={s.p.caption}>
                  <span class="viewer-caption">{s.p.caption}</span>
                </Show>
              </li>
            )}
          </For>
        </ul>
        <span class="viewer-count" aria-hidden="true">
          {view.index() + 1} / {n()}
        </span>
        <button type="button" class="viewer-close" aria-label="Fermer" onClick={() => viewer.close()}>
          <Icon name="close" />
        </button>
        <Show when={n() > 1}>
          <button type="button" class="carousel-btn viewer-prev" aria-label="Photo précédente" onClick={() => view.go(view.index() - 1)}>
            <Icon name="chevron-left" />
          </button>
          <button type="button" class="carousel-btn viewer-next" aria-label="Photo suivante" onClick={() => view.go(view.index() + 1)}>
            <Icon name="chevron-right" />
          </button>
        </Show>
      </dialog>
    </section>
  );
}
