/**
 * Renders every page to static HTML with the SSR handler from `vite build`,
 * then writes it into dist/client. The result is a static site: each page
 * is complete HTML and hydrates on the client.
 *
 * Run after `vite build`: node scripts/prerender.ts
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('..', import.meta.url).pathname;
const CLIENT = join(ROOT, 'dist/client');
const SERVER = join(ROOT, 'dist/server/server.js');
const BASE = process.env.BASE_PATH ?? '/';

const { handleRequest } = (await import(pathToFileURL(SERVER).href)) as {
  handleRequest: (req: Request) => Promise<Response>;
};

const slugs = (JSON.parse(readFileSync(join(ROOT, 'src/generated/routes.json'), 'utf8')) as { slug: string }[]).map(
  (r) => r.slug,
);

/** [URL path under the base, output file under dist/client, expected status] */
const pages: [string, string, number][] = [
  ['', 'index.html', 200],
  ...slugs.map((s): [string, string, number] => [`circuits/${s}`, `circuits/${s}/index.html`, 200]),
  // GitHub Pages serves 404.html for unknown paths.
  ['__not-found__', '404.html', 404],
];

/**
 * What a page misses for the preview of a shared link (src/components/ShareTags.tsx).
 * Nobody sees a missing tag in the browser, so the build must stop on it.
 */
function previewErrors(html: string): string[] {
  const og = (name: string) => new RegExp(`<meta[^>]*property="og:${name}"[^>]*content="([^"]+)"`).exec(html)?.[1];
  const errors = ['title', 'description', 'url', 'image'].filter((name) => !og(name)).map((name) => `no og:${name}`);
  const image = og('image');
  if (image) {
    const path = new URL(image).pathname;
    if (!path.startsWith(BASE) || !existsSync(join(CLIENT, path.slice(BASE.length)))) errors.push(`og:image: no file for ${image}`);
  }
  return errors;
}

let failed = 0;
for (const [path, file, expected] of pages) {
  const url = `http://localhost${BASE}${path}`;
  const res = await handleRequest(new Request(url));
  const html = await res.text();
  if (res.status !== expected) {
    console.error(`  error    ${url}: status ${res.status}, expected ${expected}`);
    failed++;
    continue;
  }
  for (const e of expected === 200 ? previewErrors(html) : []) {
    console.error(`  error    ${url}: ${e}`);
    failed++;
  }
  const out = join(CLIENT, file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`  ${res.status}  ${BASE}${path} -> dist/client/${file} (${(html.length / 1024).toFixed(1)} KiB)`);
}

// The server bundle is only a build tool here: it is not published.
rmSync(join(ROOT, 'dist/server'), { recursive: true, force: true });

if (failed) process.exit(1);
console.log(`prerender: ${pages.length} pages`);
