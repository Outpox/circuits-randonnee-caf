import { parse as parseYaml } from 'yaml';
import type { FfrRating, Level } from '../../src/lib/types.ts';

export interface FrontMatter {
  title: string;
  summary: string;
  commune: string;
  duration: number;
  loop?: boolean;
  start?: { label: string; lat?: number; lon?: number };
  ffrando: FfrRating | null;
  tags: string[];
  months: number[];
  order?: number;
}

export class ContentError extends Error {}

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

function level(v: unknown, name: string): Level {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5) return v as Level;
  throw new ContentError(`ffrando.${name}: expected a whole number from 1 to 5, got ${JSON.stringify(v)}`);
}

function requiredString(d: Record<string, unknown>, key: string): string {
  const v = d[key];
  if (typeof v !== 'string' || !v.trim()) throw new ContentError(`${key}: required text`);
  return v.trim();
}

export function validateFrontMatter(data: unknown): FrontMatter {
  if (!data || typeof data !== 'object') throw new ContentError('Front matter is empty');
  const d = data as Record<string, unknown>;

  let ffrando: FfrRating | null = null;
  if (d.ffrando != null) {
    const f = d.ffrando as Record<string, unknown>;
    ffrando = { effort: level(f.effort, 'effort'), technicite: level(f.technicite, 'technicite'), risque: level(f.risque, 'risque') };
    if (f.placeholder != null && typeof f.placeholder !== 'boolean') throw new ContentError('ffrando.placeholder: expected true or false');
    if (f.placeholder) ffrando.placeholder = true;
  }

  const months = (d.months ?? []) as unknown[];
  if (!Array.isArray(months) || months.some((m) => !Number.isInteger(m) || (m as number) < 1 || (m as number) > 12)) {
    throw new ContentError('months: expected a list of numbers from 1 to 12');
  }
  const tags = (d.tags ?? []) as unknown[];
  if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) throw new ContentError('tags: expected a list of words');

  let start: FrontMatter['start'];
  if (d.start != null) {
    const s = d.start as Record<string, unknown>;
    if (typeof s.label !== 'string') throw new ContentError('start.label: required text');
    start = { label: s.label, lat: s.lat as number | undefined, lon: s.lon as number | undefined };
  }

  if (d.loop != null && typeof d.loop !== 'boolean') throw new ContentError('loop: expected true or false');
  if (d.order != null && typeof d.order !== 'number') throw new ContentError('order: expected a number');

  return {
    title: requiredString(d, 'title'),
    summary: requiredString(d, 'summary'),
    commune: requiredString(d, 'commune'),
    duration: parseDuration(d.duration),
    loop: d.loop as boolean | undefined,
    start,
    ffrando,
    tags: tags as string[],
    months: (months as number[]).slice().sort((a, b) => a - b),
    order: d.order as number | undefined,
  };
}
