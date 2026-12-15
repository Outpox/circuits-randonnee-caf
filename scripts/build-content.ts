/**
 * Reads content/routes/<slug>/ and writes:
 *   src/generated/routes.json          summaries for the home page (small, loaded up front)
 *   src/generated/routes/<slug>.json   full data for one route page (code-split, loaded on demand)
 *   src/generated/site.json            site-wide data (hero photo)
 *   public/routes/<slug>/...           files to download (GPX without timestamps, PDF) and photo sizes
 *   public/site/...                    site-wide photo sizes
 *
 * Run: node scripts/build-content.ts
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { marked } from 'marked';
import { ContentError, splitFrontMatter, validateFrontMatter } from './lib/content.ts';
import { GAIN_THRESHOLD, officialFigures, scaleProfile } from './lib/figures.ts';
import { computeStats, elevationProfile, parseGpx, round, simplify, stripTimes } from './lib/gpx.ts';
import { processPhoto } from './lib/photos.ts';
import type { Download, Photo, RouteDetail, RouteSummary, VariantDetail } from '../src/lib/types.ts';

const ROOT = new URL('..', import.meta.url).pathname;
const CONTENT = join(ROOT, 'content/routes');
const GEN = join(ROOT, 'src/generated');
const PUBLIC = join(ROOT, 'public/routes');
const SITE = join(ROOT, 'content/site');
const PUBLIC_SITE = join(ROOT, 'public/site');

/** Tolerances in metres for the two line simplifications. */
const OVERVIEW_TOLERANCE = 25;
const DETAIL_TOLERANCE = 3;
const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface Built {
  summary: RouteSummary;
  detail: RouteDetail;
  order: number;
  warnings: string[];
}

async function buildRoute(slug: string): Promise<Built> {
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
  const stats = computeStats(points, GAIN_THRESHOLD);
  const fig = officialFigures(stats, fm, fm.loop ?? stats.loop);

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

  const photos: Photo[] = [];
  const photoDir = join(dir, 'photos');
  if (existsSync(photoDir)) {
    const files = readdirSync(photoDir).filter((f) => PHOTO_EXT.has(extname(f).toLowerCase())).sort();
    // The cover goes first: cover.* if there is one, else the first file.
    const c = files.find((p) => p.startsWith('cover.')) ?? files[0];
    const ordered = c ? [c, ...files.filter((f) => f !== c)] : [];
    for (const f of ordered) {
      photos.push(await processPhoto(join(photoDir, f), join(out, 'photos'), `${base}/photos`, fm.captions[f] ?? ''));
    }
    for (const name of Object.keys(fm.captions)) {
      if (!files.includes(name)) throw new ContentError(`captions: no photo named "${name}" in photos/`);
    }
  }

  // Variants: variante-<id>.gpx next to trace.gpx. Without the file, the page shows the text and "GPX à venir".
  const warnings: string[] = [];
  const variants: VariantDetail[] = fm.variants.map((v) => {
    const file = join(dir, `variante-${v.id}.gpx`);
    if (!existsSync(file)) {
      warnings.push(`variant "${v.id}": variante-${v.id}.gpx is missing (page shows "GPX à venir")`);
      return {
        id: v.id,
        title: v.title,
        summary: v.summary,
        line: null,
        distanceKm: v.distanceKm ?? null,
        gain: v.gain ?? null,
        loss: null,
        minEle: null,
        maxEle: null,
        duration: v.duration ?? null,
        track: null,
        profile: null,
        download: null,
      };
    }
    const xml = readFileSync(file, 'utf8');
    const pts = parseGpx(xml).points;
    const st = computeStats(pts, GAIN_THRESHOLD);
    const vf = officialFigures(st, v, fm.loop ?? stats.loop);
    const name = `caf-nancy-${slug}-variante-${v.id}.gpx`;
    const pub = stripTimes(xml);
    writeFileSync(join(out, name), pub);
    return {
      id: v.id,
      title: v.title,
      summary: v.summary,
      line: simplify(pts, OVERVIEW_TOLERANCE),
      distanceKm: vf.distanceKm,
      gain: vf.gain,
      loss: vf.loss,
      minEle: st.minEle,
      maxEle: st.maxEle,
      duration: v.duration ?? null,
      track: simplify(pts, DETAIL_TOLERANCE),
      profile: scaleProfile(elevationProfile(pts), vf.kmScale),
      download: { kind: 'gpx', label: `GPX ${v.title}`, href: `${base}/${name}`, bytes: Buffer.byteLength(pub) },
    };
  });
  for (const f of readdirSync(dir)) {
    const m = /^variante-(.+)\.gpx$/.exec(f);
    if (m && !fm.variants.some((v) => v.id === m[1])) warnings.push(`${f} has no entry in "variants:" and is not used`);
  }

  const first = points[0];
  const summary: RouteSummary = {
    slug,
    title: fm.title,
    summary: fm.summary,
    commune: fm.commune,
    duration: fm.duration,
    loop: fm.loop ?? stats.loop,
    distanceKm: fig.distanceKm,
    gain: fig.gain,
    loss: fig.loss,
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
    cover: photos[0] ?? null,
    variants: variants.map((v) => ({ id: v.id, title: v.title, line: v.line })),
  };

  const detail: RouteDetail = {
    ...summary,
    html: marked.parse(body, { async: false }),
    profile: scaleProfile(elevationProfile(points), fig.kmScale),
    track: simplify(points, DETAIL_TOLERANCE),
    downloads,
    photos,
    variants,
  };

  return { summary, detail, order: fm.order ?? Infinity, warnings };
}

async function buildSite(): Promise<{ hero: Photo | null }> {
  const hero = ['hero.jpg', 'hero.jpeg', 'hero.png', 'hero.webp'].map((f) => join(SITE, f)).find(existsSync);
  // Low quality is fine: the hero sits under a dark gradient and text.
  return { hero: hero ? await processPhoto(hero, PUBLIC_SITE, 'site', '', 45) : null };
}

async function main() {
  // src/generated is overwritten in place, not deleted first: a running dev
  // server would otherwise see the files missing for a moment.
  rmSync(PUBLIC, { recursive: true, force: true });
  rmSync(PUBLIC_SITE, { recursive: true, force: true });
  mkdirSync(join(GEN, 'routes'), { recursive: true });

  const slugs = readdirSync(CONTENT).filter((f) => statSync(join(CONTENT, f)).isDirectory());
  const built: Built[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const slug of slugs) {
    try {
      const r = await buildRoute(slug);
      built.push(r);
      for (const w of r.warnings) warnings.push(`${slug}: ${w}`);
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
  const keep = new Set(built.map((b) => `${b.summary.slug}.json`));
  for (const f of readdirSync(join(GEN, 'routes'))) if (!keep.has(f)) rmSync(join(GEN, 'routes', f));
  writeFileSync(join(GEN, 'site.json'), JSON.stringify(await buildSite()));

  const size = statSync(join(GEN, 'routes.json')).size;
  console.log(`content: ${built.length} routes, routes.json ${(size / 1024).toFixed(1)} KiB`);
}

await main();
