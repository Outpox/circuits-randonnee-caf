/** A point in screen pixels. */
export type Pt = [number, number];

/**
 * Arrows along a line, to show the walking direction: one every `spacing`
 * pixels, the first at half a spacing from the start. The result is a list of
 * polylines to draw.
 * - A chevron (">") is 3 points: left wing, tip, right wing. The tip points to
 *   the next point of the line, so the order of the GPX points sets the direction.
 * - On an out-and-back section (`twoWay`), one double arrow ("↔") replaces the
 *   chevrons of both ways: a shaft and a head at each end (3 polylines). The way
 *   back adds no arrow near a double arrow that is already there.
 */
export function chevrons(line: Pt[], spacing: number, len = 4, half = 5, twoWay?: TwoWay): Pt[][] {
  const out: Pt[][] = [];
  const doubles: Pt[] = []; // centres of the double arrows
  const head = (tx: number, ty: number, ux: number, uy: number): Pt[] => [
    [tx - ux * len - uy * half, ty - uy * len + ux * half],
    [tx, ty],
    [tx - ux * len + uy * half, ty - uy * len - ux * half],
  ];
  let next = spacing / 2; // distance of the next arrow from the start
  let done = 0; // distance at line[i - 1]
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const d = Math.hypot(bx - ax, by - ay);
    if (d === 0) continue;
    const ux = (bx - ax) / d, uy = (by - ay) / d; // direction
    while (next <= done + d) {
      const t = next - done;
      const px = ax + ux * t, py = ay + uy * t;
      next += spacing;
      if (twoWay && isTwoWay(line, px, py, ux, uy, twoWay)) {
        if (doubles.some(([x, y]) => Math.hypot(x - px, y - py) < spacing / 2)) continue;
        doubles.push([px, py]);
        const r = twoWay.half; // half length of the double arrow
        out.push(head(px + ux * r, py + uy * r, ux, uy), [[px - ux * r, py - uy * r], [px + ux * r, py + uy * r]], head(px - ux * r, py - uy * r, -ux, -uy));
        continue;
      }
      out.push([
        [px - ux * len - uy * half, py - uy * len + ux * half],
        [px + ux * len, py + uy * len],
        [px - ux * len + uy * half, py - uy * len - ux * half],
      ]);
    }
    done += d;
  }
  return out;
}

/**
 * Two-way sections: the other way must be within `near` px, at the arrow and
 * `reach` px before and after it. `half`: half length of the double arrow, in px.
 */
export interface TwoWay {
  near: number;
  reach: number;
  half: number;
}

/**
 * True on an out-and-back section. A line that only crosses the arrow's way is
 * not one: it is near at the crossing point only, not before and after it.
 */
export function isTwoWay(line: Pt[], px: number, py: number, ux: number, uy: number, tw: TwoWay): boolean {
  return [-tw.reach, 0, tw.reach].every((k) => oppositeNear(line, px + ux * k, py + uy * k, ux, uy, tw.near));
}

/** Opposite: at most 30° from the reverse direction. */
const OPPOSITE = -Math.cos(Math.PI / 6);

/** True if a segment of the line that goes the opposite way (within 30°) passes within `near` px of the point. */
export function oppositeNear(line: Pt[], px: number, py: number, ux: number, uy: number, near: number): boolean {
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const dx = bx - ax, dy = by - ay;
    const d2 = dx * dx + dy * dy;
    if (d2 === 0) continue;
    if ((dx * ux + dy * uy) / Math.sqrt(d2) > OPPOSITE) continue; // not the opposite way
    // Distance from the point to the segment.
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / d2));
    if (Math.hypot(ax + dx * t - px, ay + dy * t - py) <= near) return true;
  }
  return false;
}
