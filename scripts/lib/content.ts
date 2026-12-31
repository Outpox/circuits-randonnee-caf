import { parse as parseYaml } from 'yaml';
import { parseDifficulty, type Difficulty } from '../../src/lib/difficulty.ts';
import { parseWaymark, type Waymark } from '../../src/lib/waymark.ts';

export interface FrontMatter {
  title: string;
  summary: string;
  commune: string;
  duration: number;
  /** Figures from the club guide: they replace the values computed from the GPX. */
  distanceKm?: number;
  gain?: number;
  loss?: number;
  loop?: boolean;
  start?: StartFrontMatter;
  /** Club list, column "Difficulté": facile, modérée or difficile. */
  difficulty: Difficulty | null;
  tags: string[];
  months: number[];
  order?: number;
  variants: VariantFrontMatter[];
  /** Link paths from another start point. */
  access: AccessFrontMatter[];
  /** Waymark of the main route, for example "anneau bleu" (club list, column "Balisage"). */
  waymark: Waymark | null;
  /** Photo file name -> caption, for example "lavoir-chaligny.jpg": "Le lavoir de Chaligny". */
  captions: Record<string, string>;
}

export interface StartFrontMatter {
  label: string;
  /** Default: the first point of the GPX. */
  lat?: number;
  lon?: number;
}

/** A link path in index.md. Its trace is acces-<id>.gpx, from the other start point to the route (one way). */
export interface AccessFrontMatter {
  id: string;
  /** Name of the other start point. */
  label: string;
  /** Where it joins the route, for example "rejoint le circuit à l'étape 7". */
  summary: string;
  /** One way; replaces the value computed from the GPX. */
  distanceKm?: number;
}

/** A variant in index.md. Its trace is variante-<id>.gpx, next to trace.gpx. */
export interface VariantFrontMatter {
  id: string;
  title: string;
  summary: string;
  /** Figures from the club guide: they replace the values computed from the GPX. */
  distanceKm?: number;
  gain?: number;
  loss?: number;
  /** Walking time in minutes, if the guide gives one (no estimate). */
  duration?: number;
  /** Waymark of the variant (club list, column "Variante"). */
  waymark: Waymark | null;
  /** Only for a variant that does not start where the route starts. */
  start?: StartFrontMatter;
}

function captions(v: unknown): Record<string, string> {
  if (v == null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new ContentError('captions: expected "file.jpg: text" lines');
  for (const [k, t] of Object.entries(v)) {
    if (typeof t !== 'string') throw new ContentError(`captions.${k}: expected text`);
  }
  return v as Record<string, string>;
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function variants(v: unknown): VariantFrontMatter[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new ContentError('variants: expected a list');
  const seen = new Set<string>();
  return v.map((raw, i) => {
    const d = (raw ?? {}) as Record<string, unknown>;
    const where = `variants[${i}]`;
    if (typeof d.id !== 'string' || !ID.test(d.id)) throw new ContentError(`${where}.id: use lower-case letters, digits and dashes`);
    if (seen.has(d.id)) throw new ContentError(`${where}.id: "${d.id}" is used twice`);
    seen.add(d.id);
    for (const k of ['title', 'summary']) {
      if (typeof d[k] !== 'string' || !(d[k] as string).trim()) throw new ContentError(`${where}.${k}: required text`);
    }
    figures(d, `${where}.`);
    return {
      id: d.id,
      title: (d.title as string).trim(),
      summary: (d.summary as string).trim(),
      distanceKm: d.distance_km as number | undefined,
      gain: d.gain as number | undefined,
      loss: d.loss as number | undefined,
      duration: d.duration == null ? undefined : parseDuration(d.duration),
      waymark: waymark(d.waymark, `${where}.`),
      start: start(d.start, `${where}.`),
    };
  });
}

function access(v: unknown): AccessFrontMatter[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new ContentError('access: expected a list');
  const seen = new Set<string>();
  return v.map((raw, i) => {
    const d = (raw ?? {}) as Record<string, unknown>;
    const where = `access[${i}]`;
    if (typeof d.id !== 'string' || !ID.test(d.id)) throw new ContentError(`${where}.id: use lower-case letters, digits and dashes`);
    if (seen.has(d.id)) throw new ContentError(`${where}.id: "${d.id}" is used twice`);
    seen.add(d.id);
    for (const k of ['label', 'summary']) {
      if (typeof d[k] !== 'string' || !(d[k] as string).trim()) throw new ContentError(`${where}.${k}: required text`);
    }
    figures(d, `${where}.`);
    return { id: d.id, label: (d.label as string).trim(), summary: (d.summary as string).trim(), distanceKm: d.distance_km as number | undefined };
  });
}

function start(v: unknown, where: string): StartFrontMatter | undefined {
  if (v == null) return undefined;
  const s = v as Record<string, unknown>;
  if (typeof s.label !== 'string') throw new ContentError(`${where}start.label: required text`);
  return { label: s.label, lat: s.lat as number | undefined, lon: s.lon as number | undefined };
}

export class ContentError extends Error {}

function waymark(v: unknown, where: string): Waymark | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new ContentError(`${where}waymark: expected text like "anneau bleu"`);
  try {
    return parseWaymark(v);
  } catch (e) {
    throw new ContentError(where + (e as Error).message);
  }
}

/** distance_km, gain and loss: optional positive numbers (the figures of the club guide). */
function figures(d: Record<string, unknown>, where: string): void {
  for (const k of ['distance_km', 'gain', 'loss']) {
    if (d[k] != null && (typeof d[k] !== 'number' || (d[k] as number) <= 0)) throw new ContentError(`${where}${k}: expected a positive number`);
  }
}

/** Splits `---\nyaml\n---\nbody` into its two parts. */
export function splitFrontMatter(source: string): { data: unknown; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!m) throw new ContentError('Missing front matter (the file must start with ---)');
  return { data: parseYaml(m[1]), body: m[2] };
}

/** "3h30", "3 h 30", "2h", "45min", "1:15" -> minutes. */
export function parseDuration(v: unknown): number {
  if (typeof v === 'number' && v > 0) return Math.round(v);
  if (typeof v !== 'string') throw new ContentError(`duration: expected text like "3h30", got ${JSON.stringify(v)}`);
  const s = v.trim().toLowerCase().replace(/\s+/g, '');
  let m = /^(\d+)h(\d{1,2})?(?:min)?$/.exec(s);
  if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
  m = /^(\d+):(\d{2})$/.exec(s);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d+)min$/.exec(s);
  if (m) return Number(m[1]);
  throw new ContentError(`duration: cannot read "${v}" (use "3h30")`);
}

function requiredString(d: Record<string, unknown>, key: string): string {
  const v = d[key];
  if (typeof v !== 'string' || !v.trim()) throw new ContentError(`${key}: required text`);
  return v.trim();
}

export function validateFrontMatter(data: unknown): FrontMatter {
  if (!data || typeof data !== 'object') throw new ContentError('Front matter is empty');
  const d = data as Record<string, unknown>;

  let difficulty: Difficulty | null = null;
  if (d.difficulty != null) {
    if (typeof d.difficulty !== 'string') throw new ContentError('difficulty: expected facile, modérée or difficile');
    try {
      difficulty = parseDifficulty(d.difficulty);
    } catch (e) {
      throw new ContentError((e as Error).message);
    }
  }
  if (d.ffrando != null) throw new ContentError('ffrando: the FFRandonnée rating is gone, use "difficulty: facile | modérée | difficile"');

  const months = (d.months ?? []) as unknown[];
  if (!Array.isArray(months) || months.some((m) => !Number.isInteger(m) || (m as number) < 1 || (m as number) > 12)) {
    throw new ContentError('months: expected a list of numbers from 1 to 12');
  }
  const tags = (d.tags ?? []) as unknown[];
  if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) throw new ContentError('tags: expected a list of words');

  if (d.loop != null && typeof d.loop !== 'boolean') throw new ContentError('loop: expected true or false');
  figures(d, '');
  if (d.order != null && typeof d.order !== 'number') throw new ContentError('order: expected a number');

  return {
    title: requiredString(d, 'title'),
    summary: requiredString(d, 'summary'),
    commune: requiredString(d, 'commune'),
    duration: parseDuration(d.duration),
    distanceKm: d.distance_km as number | undefined,
    gain: d.gain as number | undefined,
    loss: d.loss as number | undefined,
    loop: d.loop as boolean | undefined,
    start: start(d.start, ''),
    difficulty,
    tags: tags as string[],
    months: (months as number[]).slice().sort((a, b) => a - b),
    order: d.order as number | undefined,
    variants: variants(d.variants),
    access: access(d.access),
    waymark: waymark(d.waymark, ''),
    captions: captions(d.captions),
  };
}
