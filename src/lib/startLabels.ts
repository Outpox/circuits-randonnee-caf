import type { RouteSummary } from './types';

/** Starts closer than this share one place on the overview map. */
const SAME_START_M = 300;

/** "Circuit D1" -> "D1". Another kind of title gives its first letter. */
export const shortName = (title: string) => /^circuit\s+(\S{1,3})$/i.exec(title.trim())?.[1] ?? title.trim().charAt(0).toUpperCase();

export interface StartLabel {
  slug: string;
  text: string;
  /** Place in the row of labels of one start: 0 is the middle, -1 one label to the left, 0.5 half a label to the right. */
  offset: number;
}

type Start = Pick<RouteSummary, 'slug' | 'title' | 'start'>;

function meters(a: Start['start'], b: Start['start']): number {
  const k = Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lon - b.lon) * k, a.lat - b.lat) * 111_320;
}

/** A label for each start point. Routes that start at the same place stand in a row, centred on it. */
export function startLabels(routes: Start[]): StartLabel[] {
  const groups: Start[][] = [];
  for (const r of routes) {
    const g = groups.find((x) => meters(x[0].start, r.start) < SAME_START_M);
    if (g) g.push(r);
    else groups.push([r]);
  }
  return groups.flatMap((g) => g.map((r, i) => ({ slug: r.slug, text: shortName(r.title), offset: i - (g.length - 1) / 2 })));
}
