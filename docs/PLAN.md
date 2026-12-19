# CAF Nancy hiking routes site: plan

Status: phases 1, 2, 3, 5 and 6 done; 8 routes (2026-12-15). See "Next" below.

## Decisions

- Stack: Solid 2.0 + `@solidjs/vite-plugin` (start mode, `ssr: true`) + `@solidjs/router` 2 with
  file routes. SolidStart 2.x still targets Solid 1.9, so it is not used. The plugin has no
  built-in static generation: `scripts/prerender.ts` renders each route with the built
  handler. GitHub Pages via Actions.
- About 30 routes, rarely changed, maintained by the repo owner. Content is Markdown + files in the repo. No CMS.
- No pagination. Lazy-load images and per-route geometry.
- Figures: the club guide (PDF) is the reference. `distance_km`, `gain` and `loss` in the
  front matter replace the computed values, so the site and the PDF agree.
- Elevations: IGN terrain model (RGE ALTI), sampled every 20 m, cached in
  `content/elevation-cache.json`. The GPX elevations are only a fallback.
- Difficulty: FFRandonnée scale. Three criteria, each 1 to 5: effort, technicité, risque (blue, green, orange, red, black).
  Effort comes from IBP Index (formula not public): enter it by hand per route.
  Hidden for now (`SHOW_FFRANDO = false` in `src/lib/features.ts`, decided 2026-12-15): the
  club has no real ratings yet. The values in the front matter are placeholders.
- Variants: a route can have any number. Each variant GPX is a full route from start to
  end. The route page offers a "Parcours" choice; the map, figures and profile follow it.
- Photo and GPX rights: cleared.
- Integration: the site works on its own (no iframe in the CAF site, decided 2026-12-14). The CAF site links to it. Domain later.
- Source files: the club Drive folder, copied with `pnpm fetch-drive` (rclone, read only)
  to `research/drive/` (gitignored).

## Content layout

```
content/routes/<slug>/
  index.md                 front matter + body (steps, heritage notes)
  trace.gpx
  variante-<id>.gpx        optional, one per entry in "variants:"
  guide.pdf                optional topoguide sheet
  photos/                  cover.jpg first
content/elevation-cache.json   IGN elevations of each trace (commit it)
```

Front matter: see the README for the full list of fields. Example:

```yaml
title: Circuit C
order: 3
summary: Les hauteurs de Chaligny et le Val Fleurion.
commune: Chaligny
duration: 3h30
distance_km: 12.3          # guide figures
gain: 277
start: { label: "Parking de la mairie, Chaligny" }   # lat/lon default from GPX
tags: [forêt, patrimoine, mines]
waymark: anneau jaune          # painted signs (club list); variants have their own
ffrando: { effort: 3, technicite: 2, risque: 1, placeholder: true }
captions: { cover.jpg: Vue depuis les hauteurs de Chaligny }
variants:
  - { id: haut-de-la-taye, title: Variante par le Haut de la Taye, summary: ..., distance_km: 10.7, gain: 255 }
```

## Build pipeline (script, runs before vite build)

Per GPX: distance, bbox, start point, loop, simplified lines (overview and detail).
With the IGN elevations: D+ and D- (2 m hysteresis), min/max altitude, elevation
profile (200 samples, scaled to end at the guide distance). Guide figures win.
Outputs:
- `src/generated/routes.json`: summary for list + filters (small, loaded with the home page).
- `src/generated/routes/<slug>.json`: detail line, profile, variants (lazy, loaded by the route page).
- Copies GPX/PDF to `public/` with stable names for download. Strip timestamps from public GPX.
- WebP photo sizes 480, 960, 1600 px.

## Pages

1. Home: overview map (all traces, variants as thin dashed lines), filters, tile grid,
   list/map toggle.
2. Route: path choice (main route and variants), map with trace, elevation profile
   (hover syncs a marker on map), key figures, downloads (GPX, PDF), steps, start,
   heritage notes, variants.
3. Info (not built yet): waymarks, contact, credits (IGN attribution), FFRando scale.

Filters (client side, state in URL query): distance range, D+ range, duration, loop, with variants,
commune, text search. Effort / technicité / risque come back with the ratings. Tags: not yet.

## Map

Leaflet. IGN Géoplateforme tiles: Plan IGN v2 + orthophotos (no key), relief overlay.
SCAN 25 style map ("Carte IGN (topo)"): IGN's shared key `ign_scan_ws`, accepted for the association. A club key can replace it later.
The layer choice is kept across maps (localStorage). Each map has full-screen, locate and reset-view buttons.
The route map can show the walking direction with arrows along the selected path (the order of the GPX points, checked against the guide steps). The layers menu has a "Sens de parcours" switch, off by default because the numbered steps already show the direction (on for a route without steps); the choice is kept. On out-and-back sections, one double arrow shows both ways.
The guide's steps (numbered waypoints of the GPX) show as numbered circles (layer "Étapes"), linked both ways with the numbered steps of the itinerary text, and on the elevation profile (where the selected path passes within 150 m of them).

## Phases

1. Done: scaffold + GPX pipeline, plain route pages.
2. Done: home page, mobile first. Hero, search, filter chips with counts, list/map switch on a
   phone, three columns from 1024px. Leaflet overview map, loaded only when shown.
   Filters, search and view are kept in the URL.
3. Done: route page. Photo carousel and full-screen viewer (pinch zoom), route map,
   elevation profile linked with the map, downloads, itinerary, variants as selectable paths.
4. Dropped: iframe embedding (the site works on its own).
5. Done: deploy to GitHub Pages on each push to main (https://outpox.github.io/circuits-randonnee-caf/).
6. Done: content. Routes A, B, C, D1, D2, E, F1, F2 from the club guides, variants for C and E,
   guide figures, IGN elevations.

## Next

- Info page (waymarks, contact, credits, FFRando scale).
- Practical info and safety per route (parking, transport, water, hunting season): needs club input.
- Tag filter.
- Real FFRando ratings, then `SHOW_FFRANDO = true`. Meanwhile the guides give a
  "Difficulté" (Facile, Modérée, Difficile) that could be shown.
- Caption check: F1 chapel photo (Sainte-Anne or Notre-Dame de la Paix?).
- Club IGN key, custom domain.
- Accessibility review of the photo viewer pinch zoom.

## Research artifacts

- `research/drive/`: copy of the club Drive folder (GPX, PDF guides, photos), gitignored.
- Club Vosgien reference: WordPress (DN Consultants) + Outdooractive API for map, GPX/KML, PDF.
