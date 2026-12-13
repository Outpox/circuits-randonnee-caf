# CAF Nancy hiking routes site: plan

Status: phase 2 done (2026-12-13).

## Decisions

- Stack: Solid 2.0 + `@solidjs/vite-plugin` (start mode, `ssr: true`) + `@solidjs/router` 2 with
  file routes. SolidStart 2.x still targets Solid 1.9, so it is not used. The plugin has no
  built-in static generation: `scripts/prerender.ts` renders each route with the built
  handler. GitHub Pages via Actions.
- About 30 routes, rarely changed, maintained by the repo owner. Content is Markdown + files in the repo. No CMS.
- No pagination. Lazy-load images and per-route geometry.
- Difficulty: FFRandonnée scale. Three criteria, each 1 to 5: effort, technicité, risque (blue, green, orange, red, black).
  Effort comes from IBP Index (formula not public): enter it by hand per route.
- Photo and GPX rights: cleared.
- Integration in the CAF site: probably an iframe (to confirm). Domain later.

## Content layout

```
content/routes/<slug>/
  index.md      front matter + body (steps, heritage notes)
  trace.gpx
  guide.pdf     optional topoguide sheet
  photos/       cover.jpg first
```

Front matter:

```yaml
title: Circuit A
summary: Une promenade en forêt aux portes de Nancy...
commune: Houdemont
start: { label: "Parking place du Souvenir Français", lat: 48.6453, lon: 6.1734 } # lat/lon default from GPX
duration: "3h30"
ffrando: { effort: 2, technicite: 1, risque: 1 }
loop: true
months: [3,4,5,6,7,8,9,10]
tags: [patrimoine, forêt, panorama]
variants: [{ title: Variante, gpx: variante.gpx }]
macarte: https://macarte.ign.fr/carte/pCe1uR/Sentiers-CAF-NANCY-V2  # optional
```

## Build pipeline (script, runs before vite build)

Per GPX: distance, D+, D- (3 m hysteresis), min/max altitude, bbox, start point,
simplified line (for overview map), elevation profile (about 200 samples).
Outputs:
- `routes.json`: summary for list + filters (small, loaded with the home page).
- `geo/<slug>.json`: full-detail line + profile (lazy, loaded by the route page).
- Copies GPX/PDF to `public/` with stable names for download. Strip timestamps from public GPX.

## Pages

1. Home: overview map (all traces, simplified lines), filters, tile grid, list/map toggle.
2. Route: map with trace, elevation profile (hover syncs a marker on map), key figures,
   FFRando badges, downloads (GPX, PDF), steps, start/parking, heritage, practical info, safety.
3. Info: FFRando scale explained, waymarks, contact, credits (IGN attribution).

Filters (client side, state in URL query): distance range, D+ range, duration,
effort / technicité / risque, loop, commune, tags, text search.

## Map

Leaflet or MapLibre. IGN Géoplateforme tiles: Plan IGN v2 + orthophotos (no key).
SCAN 25 is restricted (key needed). Check with IGN before use.

## Iframe constraints

- GitHub Pages sends no frame-blocking header: OK.
- Auto height: post the document height to the parent with `postMessage`. Give the CAF webmaster a small snippet that resizes the iframe.
- Map: no scroll-wheel zoom until click (avoid trapping page scroll), fullscreen button.
- Routes open inside the iframe. Add "Ouvrir en plein écran" (target=_blank) and shareable URLs.
- Downloads: `download` attribute on same-origin links works inside iframes.

## Phases

1. Done: scaffold + GPX pipeline with Circuits A, B, C, photos, plain route pages.
   Still missing: real FFRando ratings for A, B, C (dummy values now, marked
   `placeholder: true`), and the Circuit C variant GPX.
2. Done: home page, mobile first. Hero, search, filter chips (distance, D+, duration,
   FFRando effort/technicite/risque, loop, commune) with counts, list/map switch on a
   phone, three columns from 1024px. Leaflet overview map with IGN Plan v2 and aerial
   photos, loaded only when shown. Filters, search and view are kept in the URL.
3. Route page.
4. Iframe resizer + embed snippet.
5. Deploy to GitHub Pages (ask before).

## Research artifacts

- `drive-files/`: GPX and PDF guides from the Google Site (Drive).
- Club Vosgien reference: WordPress (DN Consultants) + Outdooractive API for map, GPX/KML, PDF.
