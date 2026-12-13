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

For a GitHub Pages project site, build with the repository sub-path:

```sh
BASE_PATH=/<repo>/ pnpm build
```

## Add or change a route

One folder per route in `content/routes/<slug>/`. The folder name becomes the URL
(`/circuits/<slug>`): lower-case letters, digits and dashes only.

```
content/routes/circuit-a/
  index.md      front matter + text
  trace.gpx     required
  guide.pdf     optional, offered as "Topoguide (PDF)"
  photos/       optional, cover.jpg is the tile image
```

Front matter:

```yaml
---
title: Circuit A
order: 1                       # optional, sort order on the home page
summary: One or two sentences for the tile and the page header.
commune: Houdemont
duration: 3h30                 # also "2h", "45min", "1:15"
start:
  label: Parking de la place du Souvenir Français, Houdemont
  # lat/lon: optional, default is the first GPX point
tags: [forêt, patrimoine]
months: [4, 5, 6, 7, 8, 9, 10] # optional, recommended months
loop: true                     # optional, default is computed from the GPX
ffrando: { effort: 2, technicite: 1, risque: 1 }   # FFRandonnée rating, 1 to 5
---
Markdown text: route steps, points of interest, history.
```

The build computes distance, elevation gain and loss, lowest and highest point,
the elevation profile and the map lines from `trace.gpx`. The public GPX copy has
its timestamps removed.

FFRandonnée rating: `effort` comes from [IBP Index](https://www.ibpindex.com) for the
trace; `technicite` and `risque` follow the FFRandonnée guide. Add
`placeholder: true` to the `ffrando` block while the values are not final: the site
then shows them with the note "provisoire".

`pnpm content` checks every route and stops on an error (for example a missing
field or a bad duration). It prints a warning for a route without a rating, with a placeholder rating, or
without a photo.

## How the build works

1. `scripts/build-content.ts` reads `content/` and writes:
   - `src/generated/routes.json`: summaries for the home page (about 1.3 KiB per route).
   - `src/generated/routes/<slug>.json`: everything for one route page. Vite makes
     one chunk per route, so a visitor loads only the route that they open.
   - `public/routes/<slug>/`: the files to download.
2. `vite build` (SSR start mode) emits the client assets and a server handler.
3. `scripts/prerender.ts` calls the handler for `/`, each route and a 404 page, and
   writes the HTML into `dist/client`. The server bundle is then removed.
   Each page is complete HTML and hydrates on the client.
