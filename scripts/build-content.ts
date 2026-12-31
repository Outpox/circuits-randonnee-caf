/**
 * Reads content/routes/<slug>/ and writes:
 *   src/generated/routes.json          summaries for the home page (small, loaded up front)
 *   src/generated/routes/<slug>.json   full data for one route page (code-split, loaded on demand)
 *   src/generated/site.json            site-wide data (hero photo)
 *   public/routes/<slug>/...           files to download (GPX without timestamps, PDF), photo sizes and share.jpg (link preview)
 *   public/site/...                    site-wide photo sizes and share.jpg
 *
 * Run: node scripts/build-content.ts
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { marked } from 'marked';
import { ContentError, splitFrontMatter, validateFrontMatter, type StartFrontMatter } from './lib/content.ts';
import { GAIN_THRESHOLD, officialFigures, scaleProfile } from './lib/figures.ts';
import { ElevationCache, IGN_GAIN_THRESHOLD } from './lib/elevation.ts';
import { computeStats, cumulativeDistances, elevationProfile, haversine, parseGpx, round, simplify, stepsFrom, stripTimes, type TrackPoint, type TrackStats } from './lib/gpx.ts';
import { numberSteps } from './lib/steps.ts';
import { boxHistory } from './lib/history.ts';
import { processPhoto } from './lib/photos.ts';
import { shareOverlay, writeShareImage } from './lib/shareImage.ts';
import type { AccessPath, Download, Photo, ProfilePoint, RouteDetail, RouteSummary, StartPoint, VariantDetail } from '../src/lib/types.ts';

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

/** IGN elevations of each trace, kept in the repository (see scripts/lib/elevation.ts). */
const elevation = new ElevationCache(join(ROOT, 'content/elevation-cache.json'));

/**
 * Stats and elevation profile of a trace. Distance, bounding box and loop come
 * from the GPX; elevations from the IGN terrain model, or from the GPX if the
 * IGN service fails (with a warning).
 */
async function terrain(points: TrackPoint[], what: string, warnings: string[]): Promise<{ stats: TrackStats; profile: ProfilePoint[] }> {
  const gpx = computeStats(points, GAIN_THRESHOLD);
  const r = await elevation.elevate(points);
  if ('error' in r) {
    warnings.push(`${what}: ${r.error}; the GPX elevations are used`);
    return { stats: gpx, profile: elevationProfile(points) };
  }
  const ign = computeStats(r.points, IGN_GAIN_THRESHOLD);
  // The 20 m chords cut the corners: the resampled line is about 1 % shorter. Stretch to the GPX distance.
  const profile = scaleProfile(elevationProfile(r.points), gpx.distance / ign.distance);
  return { stats: { ...gpx, gain: ign.gain, loss: ign.loss, minEle: ign.minEle, maxEle: ign.maxEle }, profile };
}

interface Built {
  summary: RouteSummary;
  detail: RouteDetail;
  order: number;
  warnings: string[];
}

/** A variant that starts farther than this from the route's start needs its own "start:"; a link path must end this close to the route. */
const FAR_START_M = 150;

/** Coordinates default to the first point of the trace. */
function startPoint(s: StartFrontMatter, first: TrackPoint): StartPoint {
  return { lat: round(s.lat ?? first.lat, 5), lon: round(s.lon ?? first.lon, 5), label: s.label };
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
  const { points, waypoints } = parseGpx(gpxXml);
  // The guide's steps: waypoints named 1, 2, 3... in trace.gpx.
  const steps = stepsFrom(waypoints);
  const warnings: string[] = [];
  const { stats, profile } = await terrain(points, 'trace.gpx', warnings);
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
  let coverFile: string | null = null;
  if (existsSync(photoDir)) {
    const files = readdirSync(photoDir).filter((f) => PHOTO_EXT.has(extname(f).toLowerCase())).sort();
    // The cover goes first: cover.* if there is one, else the first file.
    const c = files.find((p) => p.startsWith('cover.')) ?? files[0];
    coverFile = c ? join(photoDir, c) : null;
    const ordered = c ? [c, ...files.filter((f) => f !== c)] : [];
    for (const f of ordered) {
      photos.push(await processPhoto(join(photoDir, f), join(out, 'photos'), `${base}/photos`, fm.captions[f] ?? ''));
    }
    for (const name of Object.keys(fm.captions)) {
      if (!files.includes(name)) throw new ContentError(`captions: no photo named "${name}" in photos/`);
    }
  }

  // The image of a shared link (ShareTags.tsx).
  await writeShareImage(coverFile, join(out, 'share.jpg'), shareOverlay(simplify(points, DETAIL_TOLERANCE), fm.waymark));

  // Variants: variante-<id>.gpx next to trace.gpx. Without the file, the page shows the text and "GPX à venir".
  const variants: VariantDetail[] = [];
  for (const v of fm.variants) {
    const file = join(dir, `variante-${v.id}.gpx`);
    if (!existsSync(file)) {
      warnings.push(`variant "${v.id}": variante-${v.id}.gpx is missing (page shows "GPX à venir")`);
      variants.push({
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
        waymark: v.waymark,
        start: null,
      });
      continue;
    }
    const xml = readFileSync(file, 'utf8');
    const pts = parseGpx(xml).points;
    const { stats: st, profile: vp } = await terrain(pts, `variante-${v.id}.gpx`, warnings);
    const vf = officialFigures(st, v, fm.loop ?? stats.loop);
    const name = `caf-nancy-${slug}-variante-${v.id}.gpx`;
    const pub = stripTimes(xml);
    writeFileSync(join(out, name), pub);
    variants.push({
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
      profile: scaleProfile(vp, vf.kmScale),
      download: { kind: 'gpx', label: `GPX ${v.title}`, href: `${base}/${name}`, bytes: Buffer.byteLength(pub) },
      waymark: v.waymark,
      start: v.start ? startPoint(v.start, pts[0]) : null,
    });
    const offset = Math.round(haversine(pts[0], points[0]));
    if (!v.start && offset > FAR_START_M) warnings.push(`variant "${v.id}": starts ${offset} m from the route's start, add "start:" with a label`);
  }

  // Link paths from another start point: acces-<id>.gpx.
  const access: AccessPath[] = [];
  for (const a of fm.access) {
    const file = join(dir, `acces-${a.id}.gpx`);
    if (!existsSync(file)) throw new ContentError(`access "${a.id}": acces-${a.id}.gpx is missing`);
    const xml = readFileSync(file, 'utf8');
    const pts = parseGpx(xml).points;
    const end = pts[pts.length - 1];
    const gap = Math.round(Math.min(...points.map((p) => haversine(p, end))));
    if (gap > FAR_START_M) warnings.push(`access "${a.id}": its end is ${gap} m from the route, check the direction of the trace`);
    const name = `caf-nancy-${slug}-acces-${a.id}.gpx`;
    const pub = stripTimes(xml);
    writeFileSync(join(out, name), pub);
    access.push({
      id: a.id,
      start: startPoint({ label: a.label }, pts[0]),
      summary: a.summary,
      distanceKm: a.distanceKm ?? round(cumulativeDistances(pts)[pts.length - 1] / 1000, 1),
      track: simplify(pts, DETAIL_TOLERANCE),
      download: { kind: 'gpx', label: `GPX liaison depuis ${a.label}`, href: `${base}/${name}`, bytes: Buffer.byteLength(pub) },
    });
  }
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
    difficulty: fm.difficulty,
    waymark: fm.waymark,
    tags: fm.tags,
    months: fm.months,
    start: startPoint({ ...fm.start, label: fm.start?.label ?? fm.commune }, first),
    bbox: stats.bbox.map((v) => round(v, 5)) as RouteSummary['bbox'],
    line: simplify(points, OVERVIEW_TOLERANCE),
    cover: photos[0] ?? null,
    variants: variants.map((v) => ({ id: v.id, title: v.title, line: v.line })),
  };

  const numbered = numberSteps(boxHistory(marked.parse(body, { async: false })), new Set(steps.map((s) => s.n)));
  if (steps.length && numbered.count !== steps.length) {
    warnings.push(`trace.gpx has ${steps.length} step waypoints, the "Itinéraire" list has ${numbered.count} steps`);
  }
  const detail: RouteDetail = {
    ...summary,
    html: numbered.html,
    steps,
    profile: scaleProfile(profile, fig.kmScale),
    track: simplify(points, DETAIL_TOLERANCE),
    downloads,
    photos,
    variants,
    access,
  };

  if (!fm.waymark) warnings.push('no waymark (add "waymark: anneau bleu" to index.md)');
  return { summary, detail, order: fm.order ?? Infinity, warnings };
}

async function buildSite(): Promise<{ hero: Photo | null }> {
  const hero = ['hero.jpg', 'hero.jpeg', 'hero.png', 'hero.webp'].map((f) => join(SITE, f)).find(existsSync);
  mkdirSync(PUBLIC_SITE, { recursive: true });
  await writeShareImage(hero ?? null, join(PUBLIC_SITE, 'share.jpg'));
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
      if (!r.summary.difficulty) warnings.push(`${slug}: no difficulty (add "difficulty: facile", "modérée" or "difficile")`);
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

  elevation.save();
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
