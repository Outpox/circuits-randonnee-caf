/**
 * Reads content/routes/<slug>/ and writes:
 *   src/generated/routes.json          summaries for the home page (small, loaded up front)
 *   src/generated/routes/<slug>.json   full data for one route page (code-split, loaded on demand)
 *   public/routes/<slug>/...           files to download (GPX without timestamps, PDF, photos)
 *
 * Run: node scripts/build-content.ts
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { marked } from 'marked';
import { ContentError, splitFrontMatter, validateFrontMatter } from './lib/content.ts';
import { computeStats, elevationProfile, parseGpx, round, simplify, stripTimes } from './lib/gpx.ts';
import type { Download, RouteDetail, RouteSummary } from '../src/lib/types.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const CONTENT = join(ROOT, 'content/routes');
const GEN = join(ROOT, 'src/generated');
const PUBLIC = join(ROOT, 'public/routes');

/** Tolerances in metres for the two line simplifications. */
const OVERVIEW_TOLERANCE = 25;
const DETAIL_TOLERANCE = 3;
const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function buildRoute(slug: string): { summary: RouteSummary; detail: RouteDetail; order: number } {
  const dir = join(CONTENT, slug);
  if (!SLUG.test(slug)) throw new ContentError(`folder name "${slug}": use lower-case letters, digits and dashes`);

  const mdPath = join(dir, 'index.md');
  const gpxPath = join(dir, 'trace.gpx');
  if (!existsSync(mdPath)) throw new ContentError('index.md is missing');
  if (!existsSync(gpxPath)) throw new ContentError('trace.gpx is missing');

  const { data, body } = splitFrontMatter(readFileSync(mdPath, 'utf8'));
  const fm = validateFrontMatter(data);
  const gpxXml = readFileSync(gpxPath, 'utf8');
  const { points } = parseGpx(gpxXml);
  const stats = computeStats(points);

  // Public files
  const out = join(PUBLIC, slug);
  mkdirSync(out, { recursive: true });
  const base = `routes/${slug}`;
  const downloads: Download[] = [];

  const gpxName = `caf-nancy-${slug}.gpx`;
  const publicGpx = stripTimes(gpxXml);
  writeFileSync(join(out, gpxName), publicGpx);
  downloads.push({ kind: 'gpx', label: 'Trace GPX', href: `${base}/${gpxName}`, bytes: Buffer.byteLength(publicGpx) });

  const guidePath = join(dir, 'guide.pdf');
  if (existsSync(guidePath)) {
    const pdfName = `caf-nancy-${slug}-topoguide.pdf`;
    copyFileSync(guidePath, join(out, pdfName));
    downloads.push({ kind: 'pdf', label: 'Topoguide (PDF)', href: `${base}/${pdfName}`, bytes: statSync(guidePath).size });
  }

  let cover: string | null = null;
  let gallery: string[] = [];
  const photoDir = join(dir, 'photos');
  if (existsSync(photoDir)) {
    const photos = readdirSync(photoDir).filter((f) => PHOTO_EXT.has(extname(f).toLowerCase())).sort();
    mkdirSync(join(out, 'photos'), { recursive: true });
    for (const p of photos) copyFileSync(join(photoDir, p), join(out, 'photos', p));
    const c = photos.find((p) => p.startsWith('cover.')) ?? photos[0];
    if (c) cover = `${base}/photos/${c}`;
    gallery = photos.filter((p) => p !== c).map((p) => `${base}/photos/${p}`);
  }

  const first = points[0];
  const summary: RouteSummary = {
    slug,
    title: fm.title,
    summary: fm.summary,
    commune: fm.commune,
    duration: fm.duration,
    loop: fm.loop ?? stats.loop,
    distanceKm: round(stats.distance / 1000, 1),
    gain: stats.gain,
    loss: stats.loss,
    minEle: stats.minEle,
    maxEle: stats.maxEle,
    ffrando: fm.ffrando,
    tags: fm.tags,
    months: fm.months,
    start: {
      lat: round(fm.start?.lat ?? first.lat, 5),
      lon: round(fm.start?.lon ?? first.lon, 5),
      label: fm.start?.label ?? fm.commune,
    },
    bbox: stats.bbox.map((v) => round(v, 5)) as RouteSummary['bbox'],
    line: simplify(points, OVERVIEW_TOLERANCE),
    cover,
  };

  const detail: RouteDetail = {
    ...summary,
    html: marked.parse(body, { async: false }),
    profile: elevationProfile(points),
    track: simplify(points, DETAIL_TOLERANCE),
    downloads,
    photos: gallery,
  };

  return { summary, detail, order: fm.order ?? Infinity };
}

function main() {
  rmSync(GEN, { recursive: true, force: true });
  rmSync(PUBLIC, { recursive: true, force: true });
  mkdirSync(join(GEN, 'routes'), { recursive: true });

  const slugs = readdirSync(CONTENT).filter((f) => statSync(join(CONTENT, f)).isDirectory());
  const built: ReturnType<typeof buildRoute>[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const slug of slugs) {
    try {
      const r = buildRoute(slug);
      built.push(r);
      if (!r.summary.ffrando) warnings.push(`${slug}: no FFRando rating (ffrando: effort/technicite/risque)`);
      else if (r.summary.ffrando.placeholder) warnings.push(`${slug}: FFRando rating is a placeholder (remove "placeholder: true" once real)`);
      if (!r.summary.cover) warnings.push(`${slug}: no photo (add photos/cover.jpg)`);
    } catch (e) {
      errors.push(`${slug}: ${(e as Error).message}`);
    }
  }

  for (const w of warnings) console.warn(`  warning  ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`  error    ${e}`);
    process.exit(1);
  }

  built.sort((a, b) => a.order - b.order || a.summary.title.localeCompare(b.summary.title, 'fr'));
  writeFileSync(join(GEN, 'routes.json'), JSON.stringify(built.map((b) => b.summary)));
  for (const b of built) writeFileSync(join(GEN, 'routes', `${b.summary.slug}.json`), JSON.stringify(b.detail));

  const size = statSync(join(GEN, 'routes.json')).size;
  console.log(`content: ${built.length} routes, routes.json ${(size / 1024).toFixed(1)} KiB`);
}

main();
