import { clampPan, NO_ZOOM, TAP_SCALE, zoomAt, type Zoom } from './zoom';

/**
 * Pinch zoom for the photos of the viewer. The page itself has no browser
 * zoom (it is off for the maps), so the viewer does its own:
 * - two fingers: zoom around the point between them, and move the photo;
 * - one finger on a zoomed photo: move the photo (no swipe to the next one);
 * - double tap (double click with a mouse): zoom in at that point, or back to 1x;
 * - mouse drag on a zoomed photo: move the photo.
 *
 * Touch events and not pointer events: only touch events can stop the
 * browser scroll (preventDefault) once a finger moves.
 */
export function createPinchZoom() {
  let track: HTMLElement | undefined;
  let img: HTMLImageElement | null = null;
  let z: Zoom = NO_ZOOM;
  type Gesture =
    | { kind: 'pinch'; z0: Zoom; m0: Pt; d0: number }
    | { kind: 'pan'; z0: Zoom; p0: Pt; moved: boolean };
  let gesture: Gesture | null = null;
  let lastTap = { t: 0, x: 0, y: 0 };

  type Pt = { x: number; y: number };
  const slideOf = (target: EventTarget | null) => (target as Element | null)?.closest?.('.viewer-slide') as HTMLElement | null;
  /** A point relative to the centre of the slide. */
  const local = (slide: HTMLElement, cx: number, cy: number): Pt => {
    const r = slide.getBoundingClientRect();
    return { x: cx - (r.left + r.width / 2), y: cy - (r.top + r.height / 2) };
  };
  const sizes = (i: HTMLImageElement) => {
    const slide = i.parentElement!;
    return { photo: { w: i.offsetWidth, h: i.offsetHeight }, box: { w: slide.clientWidth, h: slide.clientHeight } };
  };

  const apply = (next: Zoom, animate: boolean) => {
    if (!img) return;
    const { photo, box } = sizes(img);
    z = clampPan(next, photo, box);
    img.style.transition = animate ? 'transform 0.22s ease-out' : 'none';
    img.style.transform = z.s === 1 ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
    track?.classList.toggle('is-zoomed', z.s > 1);
  };
  /** Back to 1x (on another photo, on close, or after a pinch that ends near 1x). */
  const reset = (animate = false) => {
    gesture = null;
    apply(NO_ZOOM, animate);
    img = null;
  };
  /** The photo of the slide that is in view (not the one under a finger that slid). */
  const currentImg = () => {
    if (!track) return null;
    const w = Math.max(1, track.clientWidth);
    const i = Math.round(track.scrollLeft / w);
    // Stop a swipe that has started: the pinch takes over on a photo that is fully in view.
    track.scrollLeft = i * w;
    return (track.children[i]?.querySelector('img') as HTMLImageElement | null) ?? null;
  };
  const use = (i: HTMLImageElement | null) => {
    if (i !== img) {
      if (img) reset();
      img = i;
      z = NO_ZOOM;
    }
    return i;
  };
  const toggleAt = (slide: HTMLElement, cx: number, cy: number) => {
    if (!use(slide.querySelector('img'))) return;
    const p = local(slide, cx, cy);
    if (z.s > 1) apply(NO_ZOOM, true);
    else apply(zoomAt(NO_ZOOM, TAP_SCALE, p), true);
  };

  const mid = (t: TouchList): Pt => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;

  const startPan = (cx: number, cy: number) => {
    if (!img) return;
    const slide = img.parentElement!;
    gesture = { kind: 'pan', z0: z, p0: local(slide, cx, cy), moved: false };
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const i = use(currentImg());
      if (!i) return;
      track?.classList.add('is-zoomed'); // no swipe while the fingers are down
      gesture = { kind: 'pinch', z0: z, m0: local(i.parentElement!, mid(e.touches).x, mid(e.touches).y), d0: dist(e.touches) };
    } else if (e.touches.length === 1 && z.s > 1 && img && slideOf(e.target) === img.parentElement) {
      startPan(e.touches[0].clientX, e.touches[0].clientY);
    }
  };
  const onTouchMove = (e: TouchEvent) => {
    if (!gesture || !img) return;
    if (e.cancelable) e.preventDefault();
    const slide = img.parentElement!;
    if (gesture.kind === 'pinch' && e.touches.length >= 2) {
      const m = mid(e.touches);
      apply(zoomAt(gesture.z0, (gesture.z0.s * dist(e.touches)) / gesture.d0, gesture.m0, local(slide, m.x, m.y)), false);
    } else if (gesture.kind === 'pan') {
      const p = local(slide, e.touches[0].clientX, e.touches[0].clientY);
      const dx = p.x - gesture.p0.x;
      const dy = p.y - gesture.p0.y;
      if (Math.hypot(dx, dy) > 8) gesture.moved = true;
      apply({ s: gesture.z0.s, x: gesture.z0.x + dx, y: gesture.z0.y + dy }, false);
    }
  };
  const onTouchEnd = (e: TouchEvent) => {
    const g = gesture;
    if (e.touches.length === 1 && g?.kind === 'pinch') {
      // One finger left after a pinch: it moves the photo from here.
      if (z.s > 1) startPan(e.touches[0].clientX, e.touches[0].clientY);
      else gesture = null;
      return;
    }
    if (e.touches.length > 0) return;
    gesture = null;
    if (g?.kind === 'pinch' && z.s < 1.05) reset(true);
    else track?.classList.toggle('is-zoomed', z.s > 1);

    // Double tap: two short taps near each other, with no pinch and no move.
    const t = e.changedTouches[0];
    const slide = slideOf(e.target);
    if (!t || !slide || g?.kind === 'pinch' || (g?.kind === 'pan' && g.moved)) return;
    const now = e.timeStamp;
    if (now - lastTap.t < 300 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
      lastTap = { t: 0, x: 0, y: 0 };
      e.preventDefault(); // no click from the second tap
      toggleAt(slide, t.clientX, t.clientY);
    } else {
      lastTap = { t: now, x: t.clientX, y: t.clientY };
    }
  };

  // Mouse: double click zooms, drag moves the zoomed photo.
  let mouse: { z0: Zoom; x: number; y: number } | null = null;
  const onDblClick = (e: MouseEvent) => {
    const slide = slideOf(e.target);
    if (slide) toggleAt(slide, e.clientX, e.clientY);
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || z.s <= 1 || !img) return;
    // Capture phase: the photo row must not take this drag for a swipe.
    e.stopPropagation();
    e.preventDefault();
    mouse = { z0: z, x: e.clientX, y: e.clientY };
    track?.setPointerCapture(e.pointerId);
    track?.classList.add('is-panning');
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!mouse) return;
    e.stopPropagation();
    apply({ s: mouse.z0.s, x: mouse.z0.x + e.clientX - mouse.x, y: mouse.z0.y + e.clientY - mouse.y }, false);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!mouse) return;
    e.stopPropagation();
    mouse = null;
    track?.classList.remove('is-panning');
  };

  const ref = (el: HTMLElement) => {
    track = el;
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: false });
    el.addEventListener('touchcancel', onTouchEnd, { passive: false });
    el.addEventListener('dblclick', onDblClick);
    el.addEventListener('pointerdown', onPointerDown, { capture: true });
    el.addEventListener('pointermove', onPointerMove, { capture: true });
    el.addEventListener('pointerup', onPointerUp, { capture: true });
    el.addEventListener('pointercancel', onPointerUp, { capture: true });
  };
  return { ref, reset };
}
