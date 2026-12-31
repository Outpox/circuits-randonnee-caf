# Sentiers du CAF Nancy

Static website for the hiking routes waymarked by the Club Alpin Français de Nancy.
Built with [Solid 2.0](https://v2.solidjs.com) and `@solidjs/vite-plugin`, prerendered to
plain HTML, hosted on GitHub Pages.

## Commands

```sh
pnpm install
pnpm dev          # content build + dev server on http://localhost:3000
                  # (content changes need a restart of pnpm dev)
pnpm build        # content build + vite build + prerender -> dist/client
pnpm preview      # serve dist/client on http://localhost:4173
pnpm test         # unit tests (GPX maths, front matter, filters)
pnpm typecheck
pnpm lint
```

## Club files from Drive

The club keeps the source files (GPX, PDF guides, photos) in a shared Google Drive
folder. `pnpm fetch-drive` copies it to `research/drive/Site internet/` with
[rclone](https://rclone.org). This copy is not versioned (`/research` is gitignored).
Only new or changed files are downloaded, and local files are never deleted.

One-time setup (read-only access, starting at the shared folder):

```sh
brew install rclone
rclone config create caf-drive drive scope=drive.readonly root_folder_id=1x1AhzfViobkF6ngA93A_vqWvAxyHnCZD
```

The second command opens the Google sign-in page. The token stays in
`~/.config/rclone/rclone.conf`, outside the project.

For a GitHub Pages project site, build with the repository sub-path:

```sh
BASE_PATH=/<repo>/ pnpm build
```

## Icons

One SVG file per icon in `src/icons/` (24 x 24 grid, `stroke="currentColor"`, so an
icon takes the colour of the text around it; `layers.svg` is the exception, with its
own grey fills). To add one: put `<name>.svg` there,
add the name to `IconName` in `src/lib/icons.ts`, then use `<Icon name="<name>" />`
(or `iconSvg('<name>')` in Leaflet code). A test checks that each file has a name.

## Deploy

Each push to `main` publishes the site on GitHub Pages
(`.github/workflows/deploy.yml`): install, build with `BASE_PATH=/<repo>/`,
typecheck, lint, tests, then deploy. A failed check stops the deploy.
The workflow can also run by hand (Actions > Deploy > Run workflow).

One-time setup: repository Settings > Pages > Source = "GitHub Actions".

Site: https://outpox.github.io/circuits-randonnee-caf/

## Add or change a route

One folder per route in `content/routes/<slug>/`. The folder name becomes the URL
(`/circuits/<slug>`): lower-case letters, digits and dashes only.

```
content/routes/circuit-a/
  index.md      front matter + text
  trace.gpx     required
  guide.pdf     optional, offered as "Topoguide (PDF)"
  photos/       optional, cover.jpg is the tile image and the first carousel photo
  variante-<id>.gpx   optional, one file per entry in "variants:"
  acces-<id>.gpx      one file per entry in "access:"
```

Site-wide: `content/site/hero.jpg` is the home page header photo.

Front matter:

```yaml
---
title: Circuit A
order: 1                       # optional, sort order on the home page
summary: One or two sentences for the tile and the page header.
commune: Houdemont
duration: 3h30                 # also "2h", "45min", "1:15"
distance_km: 12.9              # optional, from the club guide (else from the GPX)
gain: 248                      # optional, guide D+ (else from the GPX)
loss: 248                      # optional; on a loop, default is the guide D+
start:
  label: Parking de la place du Souvenir Français, Houdemont
  # lat/lon: optional, default is the first GPX point
tags: [forêt, patrimoine]
waymark: anneau bleu           # optional, painted signs to follow, also on the tile (club list, column "Balisage")
                               # shapes: anneau, disque, croix, chevalet (X), rectangle;
                               # colours: bleu, jaune, vert, rouge; two signs: "chevalet vert et disque vert"
months: [4, 5, 6, 7, 8, 9, 10] # optional, recommended months
loop: true                     # optional, default is computed from the GPX (the site shows it only when a route is not a loop)
difficulty: modérée           # optional: facile, modérée or difficile (club list, column "Difficulté")
captions:                      # optional, photo file name -> caption (also the alt text)
  cover.jpg: Sentier en forêt de Haye
variants:                      # optional, alternative ways
  - id: haut-de-la-taye        # trace file: variante-haut-de-la-taye.gpx
    title: Variante par le Haut de la Taye
    summary: Retour direct à Chaligny par le sentier du Haut de la Taye.
    duration: 3h00             # optional, only if the guide gives it
    distance_km: 10.7          # optional, guide figures (as for the route)
    gain: 255
    waymark: anneau jaune      # optional, the variant's signs (club list, column "Variante")
    start:                     # only if the variant starts at another place than the route
      label: Carrefour des Siphons (D 32)
access:                        # optional, link paths from another start point
  - id: bouxieres-aux-dames    # trace file: acces-bouxieres-aux-dames.gpx
    label: Lieu-dit « La Pelouse », Bouxières-aux-Dames
    summary: rejoint le circuit complet à l'étape 7
    distance_km: 2.7           # optional, one way (else from the GPX)
---
Markdown text: route steps, points of interest, history.
```

The build computes distance, elevation gain and loss, lowest and highest point,
the elevation profile and the map lines from `trace.gpx`. The guide figures in the
front matter (`distance_km`, `gain`, `loss`) replace the computed ones, so the site
and the PDF agree; the profile distances are scaled to end at the guide distance.

Elevations come from the IGN terrain model (RGE ALTI), not from the GPX: the build
samples each trace every 20 m and asks the IGN elevation service. The answers stay
in `content/elevation-cache.json` (commit it): a build calls IGN only for a new or
changed trace, and a build without network uses the cache. If the service fails for
a trace that has no cache entry, the build uses the GPX elevations and shows a
warning. Without guide figures, gain and loss ignore changes under 2 m with IGN
elevations, under 5 m with GPX elevations. The public GPX copy has
its timestamps removed.

Steps: the waypoints of `trace.gpx` named with a number (1, 2, 3...) are the steps of
the guide. The map shows them as numbered circles (layer "Étapes"), and each item of
the first numbered list under the "Itinéraire" heading gets the same number: a tap on
one shows the other. The build warns if the waypoints and the list do not have the
same number of steps.

Variants: a route can have any number. Each `variante-<id>.gpx` is a full route of
its own, from the start to the end (not only the part that differs). With the file,
the route page shows a "Parcours" choice above the map, with the GPX of each path and
the text of each variant (the GPX button in the facts box follows the choice): the selected path is solid
green on the map, the others dashed grey (a click on one selects it), and the
figures and the elevation profile follow the choice. The link keeps it
(`?variante=<id>`). The overview map shows the variants as dashed lines,
and the letter of each circuit at its start point. Without the
file, the page shows the text, the figures from the front matter and
"Trace GPX à venir".

A variant can have its own start point (`start:` in the variant): the "Départ" line and
the start marker follow the choice. The build warns when a variant starts more than
150 m from the route's start and has no `start:`.

The coordinates under "Départ" open in a map application: on Android the phone offers
its own list, elsewhere a menu gives a few applications and a copy button
(`src/lib/mapLinks.ts`). They are the first point of the GPX; `lat` and `lon` under
`start:` replace it, for example to give the exact car park.

Link paths (`access:`): a way from another start point to the route. `acces-<id>.gpx`
goes one way, from that start point to the route. The facts box shows an "Autre
départ" line with the return distance and the GPX, and the map a dotted line. It is not
a choice in "Parcours", and the figures of the route do not change.

Photos: the build makes WebP copies 480, 960 and 1600 px wide (never wider than
the original), and the page lets the browser pick one. The copies are kept in
`node_modules/.cache/photos`, so only new or changed photos are encoded again.

Difficulty: one level from the club list (Facile, Modérée or Difficile). The site
shows it in the facts box, on each route tile and as the first filter. The build
warns when a route has none. The old FFRandonnée rating (`ffrando:`) is gone: the
build stops if a route still has it.

`pnpm content` checks every route and stops on an error (for example a missing
field or a bad duration). It prints a warning for a route without a rating, with a placeholder rating, or
without a photo.

## Previews of shared links

WhatsApp, Signal, Facebook and the others read the `og:` tags of each page
(`src/components/ShareTags.tsx`). The build makes the image of each circuit,
`share.jpg` (1200 x 630): the cover photo with the trace and the waymark. The home page
uses `content/site/hero.jpg`. The prerender stops if a page misses a tag or its image.

The tags need full addresses. If the site moves, change `origin` in `vite.config.ts`
(or set `SITE_ORIGIN` for the build).

The apps keep a preview for some time: after a change, an old link can still show the
old one.

## How the build works

1. `scripts/build-content.ts` reads `content/` and writes:
   - `src/generated/routes.json`: summaries for the home page (about 1.3 KiB per route).
   - `src/generated/routes/<slug>.json`: everything for one route page. Vite makes
     one chunk per route, so a visitor loads only the route that they open.
   - `public/routes/<slug>/`: the files to download, and the photo sizes.
   - `public/site/` and `src/generated/site.json`: the header photo.
2. `vite build` (SSR start mode) emits the client assets and a server handler.
3. `scripts/prerender.ts` calls the handler for `/`, each route and a 404 page, and
   writes the HTML into `dist/client`. The server bundle is then removed.
   Each page is complete HTML and hydrates on the client.

## Cache

- GitHub Pages sends `Cache-Control: max-age=600` for every file. `pnpm preview`
  sends the same headers.
- The IGN tile server sends no cache headers, so `public/sw.js` (a service worker,
  production build only) keeps up to 3000 tiles on the device. It also keeps the
  built files and the photos. Pages always come from the network.
- A service worker needs HTTPS or `localhost`: it does not run over a plain
  `http://<ip>` address.
