/**
 * Zoom of a photo in the viewer. The photo is centred in a box; its zoom is
 * `translate(x, y) scale(s)` around its centre. All points are relative to
 * the centre of the box, in CSS pixels.
 */
export interface Zoom {
  s: number;
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}

export const NO_ZOOM: Zoom = { s: 1, x: 0, y: 0 };
export const MAX_SCALE = 4;
export const TAP_SCALE = 2.5;

// "+ 0" turns -0 into 0.
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)) + 0;

/** Keeps the zoomed photo over the box: no empty edge where the photo is larger than the box, centred where it is smaller. */
export function clampPan(z: Zoom, photo: Size, box: Size): Zoom {
  const mx = Math.max(0, (photo.w * z.s - box.w) / 2);
  const my = Math.max(0, (photo.h * z.s - box.h) / 2);
  return { s: z.s, x: clamp(z.x, -mx, mx), y: clamp(z.y, -my, my) };
}

/**
 * Zoom to scale `s` with the photo point under `at` (before the zoom) kept
 * under `to` (after it). For a pinch: `at` is the first midpoint of the two
 * fingers, `to` the current one.
 */
export function zoomAt(z: Zoom, s: number, at: { x: number; y: number }, to = at): Zoom {
  const scale = clamp(s, 1, MAX_SCALE);
  // The photo point under `at`, in photo pixels from its centre.
  const px = (at.x - z.x) / z.s;
  const py = (at.y - z.y) / z.s;
  return { s: scale, x: to.x - px * scale, y: to.y - py * scale };
}
