import { SHOW_FFRANDO } from './features';
import type { Level, RouteSummary } from './types';

/**
 * Filters are "facets": each facet has options that the visitor toggles.
 * Inside one facet the selected options combine with OR, and between
 * facets with AND. The text search and the loop and variant switches add to that.
 */
export interface FacetOption {
  id: string;
  label: string;
  test: (r: RouteSummary) => boolean;
  /** FFRandonnée colour, for the rating facets. */
  level?: Level;
}

export interface Facet {
  key: string;
  label: string;
  options: FacetOption[];
}

const between = (v: number, min: number, max: number) => v >= min && v < max;

const ranges = (unit: string, edges: number[], get: (r: RouteSummary) => number, fmt = (n: number) => `${n}`) =>
  edges.slice(0, -1).map((min, i): FacetOption => {
    const max = edges[i + 1];
    const label = i === 0 ? `< ${fmt(max)} ${unit}` : max === Infinity ? `> ${fmt(min)} ${unit}` : `${fmt(min)}–${fmt(max)} ${unit}`;
    return { id: String(i), label, test: (r) => between(get(r), min, max) };
  });

const levels = (get: (r: RouteSummary) => Level | undefined): FacetOption[] =>
  ([1, 2, 3, 4, 5] as Level[]).map((l) => ({ id: String(l), label: String(l), level: l, test: (r) => get(r) === l }));

/** The facets; the three rating facets only with `ratings` (see SHOW_FFRANDO). */
export const facetsFor = (ratings: boolean): Facet[] => [
  { key: 'km', label: 'Distance', options: ranges('km', [0, 8, 12, 16, Infinity], (r) => r.distanceKm) },
  { key: 'dplus', label: 'Dénivelé positif', options: ranges('m', [0, 200, 400, 700, Infinity], (r) => r.gain) },
  { key: 'duree', label: 'Durée', options: ranges('h', [0, 120, 180, 240, Infinity], (r) => r.duration, (m) => String(m / 60)) },
  ...(ratings
    ? [
        { key: 'effort', label: 'Effort', options: levels((r) => r.ffrando?.effort) },
        { key: 'tech', label: 'Technicité', options: levels((r) => r.ffrando?.technicite) },
        { key: 'risque', label: 'Risque', options: levels((r) => r.ffrando?.risque) },
      ]
    : []),
];

export const FACETS: Facet[] = facetsFor(SHOW_FFRANDO);

export interface FilterState {
  q: string;
  loop: boolean;
  /** Only routes with at least one variant. */
  variants: boolean;
  commune: string[];
  /** Selected option ids per facet key. */
  facets: Record<string, string[]>;
}

export const emptyFilters = (): FilterState => ({ q: '', loop: false, variants: false, commune: [], facets: {} });

/** Lower case, no accents, single spaces: "Cité d'Affrique" -> "cite d'affrique". */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Edit distance with transpositions (optimal string alignment): the number
 * of single-letter inserts, deletes, changes or swaps of two neighbours.
 * Stops early and returns max + 1 when the distance is above `max`.
 */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
      rowMin = Math.min(rowMin, d);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Errors allowed for a query word: none under 4 letters, 1 up to 8, then 2.
 * Not 2 at 8 letters: local names are close ("chavigny" and "chaligny" are 2 edits apart).
 */
export const allowedErrors = (word: string) => (word.length < 4 ? 0 : word.length < 9 ? 1 : 2);

/**
 * True when a query word is in the text: as a part of a word, or with a few
 * typing errors against a whole word or the start of a longer word
 * ("chalig" -> "chaligny", "houdemond" -> "houdemont").
 */
export function fuzzyWordMatch(query: string, words: string[], joined: string): boolean {
  if (joined.includes(query)) return true;
  const max = allowedErrors(query);
  if (max === 0) return false;
  return words.some(
    (w) =>
      editDistance(query, w, max) <= max ||
      (w.length > query.length && editDistance(query, w.slice(0, query.length), max) <= max),
  );
}

/** Words of a text for the search: no accents, lower case, letters and digits only. */
const searchWords = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);

function matchesText(r: RouteSummary, query: string[], tolerant: boolean): boolean {
  const words = searchWords([r.title, r.summary, r.commune, r.start.label, ...r.tags].join(' '));
  const joined = words.join(' ');
  return query.every((word) => (tolerant ? fuzzyWordMatch(word, words, joined) : joined.includes(word)));
}

/**
 * Slugs that match the search text, or null when there is no text.
 * Exact matches win: the tolerant match is used only when nothing matches
 * exactly. Without this, "chalig" would also find "chavigny" (1 edit away).
 */
export function textMatches(routes: RouteSummary[], q: string): Set<string> | null {
  const query = searchWords(q);
  if (!query.length) return null;
  const exact = routes.filter((r) => matchesText(r, query, false));
  const hits = exact.length ? exact : routes.filter((r) => matchesText(r, query, true));
  return new Set(hits.map((r) => r.slug));
}

/** True when the route passes every filter except the facet named in `skip`. */
function matches(r: RouteSummary, f: FilterState, text: Set<string> | null, skip?: string): boolean {
  if (text && !text.has(r.slug)) return false;
  if (f.loop && !r.loop) return false;
  if (f.variants && !r.variants.length) return false;
  if (skip !== 'commune' && f.commune.length && !f.commune.includes(r.commune)) return false;
  for (const facet of FACETS) {
    if (facet.key === skip) continue;
    const picked = f.facets[facet.key];
    if (!picked?.length) continue;
    if (!facet.options.some((o) => picked.includes(o.id) && o.test(r))) return false;
  }
  return true;
}

export function applyFilters(routes: RouteSummary[], f: FilterState): RouteSummary[] {
  const text = textMatches(routes, f.q);
  return routes.filter((r) => matches(r, f, text));
}

/**
 * How many routes each option would show if the visitor ticked it, with
 * every other facet as it is. An option with 0 can be greyed out.
 */
export function optionCounts(routes: RouteSummary[], f: FilterState): Record<string, Record<string, number>> {
  const text = textMatches(routes, f.q);
  const out: Record<string, Record<string, number>> = {};
  for (const facet of FACETS) {
    const pool = routes.filter((r) => matches(r, f, text, facet.key));
    out[facet.key] = Object.fromEntries(facet.options.map((o) => [o.id, pool.filter(o.test).length]));
  }
  const pool = routes.filter((r) => matches(r, f, text, 'commune'));
  out.commune = {};
  for (const r of pool) out.commune[r.commune] = (out.commune[r.commune] ?? 0) + 1;
  return out;
}

/** Number of active filters, for the "Filtres (n)" button. The text search is not counted. */
export function activeCount(f: FilterState): number {
  return (f.loop ? 1 : 0) + (f.variants ? 1 : 0) + f.commune.length + Object.values(f.facets).reduce((n, v) => n + v.length, 0);
}

export function toggle(list: string[] | undefined, id: string): string[] {
  const l = list ?? [];
  return l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
}

const FACET_KEYS = new Set(FACETS.map((f) => f.key));

/** Query string (without "?") for the state; empty string for no filters. */
export function toQuery(f: FilterState): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.loop) p.set('boucle', '1');
  if (f.variants) p.set('variantes', '1');
  if (f.commune.length) p.set('commune', f.commune.join(','));
  for (const facet of FACETS) {
    const v = f.facets[facet.key];
    if (v?.length) p.set(facet.key, [...v].sort().join(','));
  }
  return p.toString();
}

export function fromQuery(search: string): FilterState {
  const p = new URLSearchParams(search);
  const list = (k: string) => (p.get(k) ?? '').split(',').filter(Boolean);
  const f = emptyFilters();
  f.q = p.get('q') ?? '';
  f.loop = p.get('boucle') === '1';
  f.variants = p.get('variantes') === '1';
  f.commune = list('commune');
  for (const key of FACET_KEYS) {
    const valid = new Set(FACETS.find((x) => x.key === key)!.options.map((o) => o.id));
    const v = list(key).filter((id) => valid.has(id));
    if (v.length) f.facets[key] = v;
  }
  return f;
}
