/** A point in screen pixels. */
export type Pt = [number, number];

/**
 * Chevrons (">") along a line, to show the walking direction: one every
 * `spacing` pixels, the first at half a spacing from the start. Each chevron
 * is 3 points: left wing, tip, right wing. The tip points to the next point of
 * the line, so the order of the GPX points sets the direction.
 */
export function chevrons(line: Pt[], spacing: number, len = 4, half = 5): Pt[][] {
  const out: Pt[][] = [];
  let next = spacing / 2; // distance of the next chevron from the start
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
      out.push([
        [px - ux * len - uy * half, py - uy * len + ux * half],
        [px + ux * len, py + uy * len],
        [px - ux * len + uy * half, py - uy * len - ux * half],
      ]);
      next += spacing;
    }
    done += d;
  }
  return out;
}
