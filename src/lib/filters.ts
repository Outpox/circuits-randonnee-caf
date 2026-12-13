import type { Level, RouteSummary } from './types';

/**
 * Filters are "facets": each facet has options that the visitor toggles.
 * Inside one facet the selected options combine with OR, and between
 * facets with AND. The text search and the loop switch add to that.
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

export const FACETS: Facet[] = [
  { key: 'km', label: 'Distance', options: ranges('km', [0, 8, 12, 16, Infinity], (r) => r.distanceKm) },
  { key: 'dplus', label: 'Dénivelé positif', options: ranges('m', [0, 200, 400, 700, Infinity], (r) => r.gain) },
  { key: 'duree', label: 'Durée', options: ranges('h', [0, 120, 180, 240, Infinity], (r) => r.duration, (m) => String(m / 60)) },
  { key: 'effort', label: 'Effort', options: levels((r) => r.ffrando?.effort) },
  { key: 'tech', label: 'Technicité', options: levels((r) => r.ffrando?.technicite) },
  { key: 'risque', label: 'Risque', options: levels((r) => r.ffrando?.risque) },
];

export interface FilterState {
  q: string;
  loop: boolean;
  commune: string[];
  /** Selected option ids per facet key. */
  facets: Record<string, string[]>;
}

export const emptyFilters = (): FilterState => ({ q: '', loop: false, commune: [], facets: {} });

/** Lower case, no accents, single spaces: "Cité d'Affrique" -> "cite d'affrique". */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function matchesText(r: RouteSummary, q: string): boolean {
  if (!q) return true;
  const hay = normalize([r.title, r.summary, r.commune, r.start.label, ...r.tags].join(' '));
  return normalize(q).split(' ').every((word) => hay.includes(word));
}

/** True when the route passes every filter except the facet named in `skip`. */
function matches(r: RouteSummary, f: FilterState, skip?: string): boolean {
  if (!matchesText(r, f.q)) return false;
  if (f.loop && !r.loop) return false;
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
  return routes.filter((r) => matches(r, f));
}

/**
 * How many routes each option would show if the visitor ticked it, with
 * every other facet as it is. An option with 0 can be greyed out.
 */
export function optionCounts(routes: RouteSummary[], f: FilterState): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const facet of FACETS) {
    const pool = routes.filter((r) => matches(r, f, facet.key));
    out[facet.key] = Object.fromEntries(facet.options.map((o) => [o.id, pool.filter(o.test).length]));
  }
  const pool = routes.filter((r) => matches(r, f, 'commune'));
  out.commune = {};
  for (const r of pool) out.commune[r.commune] = (out.commune[r.commune] ?? 0) + 1;
  return out;
}

/** Number of active filters, for the "Filtres (n)" button. The text search is not counted. */
export function activeCount(f: FilterState): number {
  return (f.loop ? 1 : 0) + f.commune.length + Object.values(f.facets).reduce((n, v) => n + v.length, 0);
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
  f.commune = list('commune');
  for (const key of FACET_KEYS) {
    const valid = new Set(FACETS.find((x) => x.key === key)!.options.map((o) => o.id));
    const v = list(key).filter((id) => valid.has(id));
    if (v.length) f.facets[key] = v;
  }
  return f;
}
