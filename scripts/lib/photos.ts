import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import sharp from 'sharp';
import type { Photo } from '../../src/lib/types.ts';

/** Widths made for every photo. A photo is never made larger than its original. */
export const WIDTHS = [480, 960, 1600];
const QUALITY = 72;
const CACHE = new URL('../../node_modules/.cache/photos/', import.meta.url).pathname;

/** The widths to make for an original of this width: the smaller standard ones, plus the original width if it is smaller than the largest. */
export function widthsFor(original: number): number[] {
  const out = WIDTHS.filter((w) => w < original);
  if (original < WIDTHS[WIDTHS.length - 1]) out.push(original);
  else out.push(WIDTHS[WIDTHS.length - 1]);
  return [...new Set(out)].sort((a, b) => a - b);
}

/** The width used for `src`: the one closest to 960. */
export function pickSrc(widths: number[]): number {
  return widths.reduce((best, w) => (Math.abs(w - 960) < Math.abs(best - 960) ? w : best));
}

interface CacheEntry {
  width: number;
  height: number;
  color: string;
  widths: number[];
}

/**
 * Makes the WebP sizes of one photo into `outDir` and returns its description.
 * `urlBase` is the public folder of `outDir`, for example "routes/circuit-a/photos".
 */
export async function processPhoto(file: string, outDir: string, urlBase: string, caption: string, quality = QUALITY): Promise<Photo> {
  const stem = basename(file, extname(file));
  const key = createHash('sha1').update(readFileSync(file)).update(`${WIDTHS.join(',')}q${quality}`).digest('hex').slice(0, 16);
  const cacheDir = join(CACHE, key);
  const metaFile = join(cacheDir, 'meta.json');
  mkdirSync(outDir, { recursive: true });

  let meta: CacheEntry;
  if (existsSync(metaFile)) {
    meta = JSON.parse(readFileSync(metaFile, 'utf8'));
  } else {
    mkdirSync(cacheDir, { recursive: true });
    // rotate(): apply the EXIF orientation of phone photos.
    const img = sharp(file).rotate();
    const { width = 0, height = 0 } = await img.metadata().then((m) =>
      (m.orientation ?? 1) >= 5 ? { width: m.height, height: m.width } : m,
    );
    const { dominant } = await img.clone().stats();
    const color = `#${[dominant.r, dominant.g, dominant.b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    const widths = widthsFor(width);
    await Promise.all(
      widths.map((w) => img.clone().resize({ width: w }).webp({ quality }).toFile(join(cacheDir, `${w}.webp`))),
    );
    meta = { width, height, color, widths };
    writeFileSync(metaFile, JSON.stringify(meta));
  }

  for (const w of meta.widths) copyFileSync(join(cacheDir, `${w}.webp`), join(outDir, `${stem}-${w}.webp`));
  const url = (w: number) => `${urlBase}/${stem}-${w}.webp`;
  return {
    src: url(pickSrc(meta.widths)),
    srcset: meta.widths.map((w) => `${url(w)} ${w}w`).join(', '),
    width: meta.width,
    height: meta.height,
    color: meta.color,
    caption,
  };
}
