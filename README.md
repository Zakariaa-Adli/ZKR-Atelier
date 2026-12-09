# ZKR Atelier — Architectural Planning Instrument

**Live demo:** [https://zkr-atelier.vercel.app](https://zkr-atelier.vercel.app)
**Repository:** [Zakariaa-Adli/ZKR-Atelier](https://github.com/Zakariaa-Adli/ZKR-Atelier)

ZKR Atelier is a browser-native architectural planning instrument for **concept-stage interior layout**. It combines a 3D workspace, a furniture catalog, geometry-derived spatial analysis, measured advisory egress routes, cost estimation, project files and in-browser PDF/HTML export in one local-first application. It is designed for quick spatial experiments and presentations — **it is not a BIM or CAD replacement**, and its compliance outputs are advisory, not certified building-code verification.

## Problems it solves

- Test an interior layout without installing CAD or creating an account.
- See clearance, capacity, cost and egress consequences while editing furniture in 3D.
- Save/load a versioned JSON project and produce shareable HTML/PDF reports in the browser.
- Keep project data local: there is no backend and no account system.

## What actually works

| Capability | Where it lives | Notes |
|---|---|---|
| 3D interior workspace | `js/app.js`, `js/city-textures.js` | Procedural room, orbit/first-person cameras, day/night presets, quality tiers, ACES tone mapping, soft shadows and postprocessing. |
| Furniture catalog and editing | `js/app.js` (placement/history), `js/furniture.js` (24 visual factories) | Click an item then the floor; drag to move; rotate, duplicate and delete. Placement snaps to a 0.25 m grid and nearby walls; imported positions are restored exactly. |
| Boundary and collision checks | `js/app.js`, `js/spatial-analysis.js` | Rotated rectangle/circle footprints with clearance buffers. A planning approximation, not a survey. |
| Scenario templates | `js/app.js` | Category tabs and predefined layouts; the active template drives capacity and report context. |
| Undo / redo | `js/app.js` | Add/remove/move/rotate history; not persisted across reload. |
| Measurement tool | `js/measure.js` | Click two floor points for a live distance label; measurements can be stored in project files. |
| Capacity, clearance and accessibility analysis | `js/spatial-analysis.js`, `js/analytics.js` | Heuristic checks with documented thresholds (for example 0.90 m turning clearance); advisory only. |
| Measured fire-egress paths | `js/egress.js`, `js/app.js`, `js/report.js` | Multi-source Dijkstra routes on a 0.10 m occupancy grid with obstacle inflation and string-pulling; reports show advisory distances, reachable counts and blocked exits. **Not a certified fire-safety approval.** |
| Cost estimation | `js/analytics.js`, `js/cost-delta.js`, `js/report.js` | Furniture subtotal plus 12% delivery/install and 8% contingency; live delta pill. |
| Exports | `js/export.js`, `js/report.js` | HTML compliance report, vector PDF report, layout-sheet PDF and quote PDF, generated in the browser. |
| Project save / load | `js/project-file.js`, `js/project-io.js`, `js/app.js` | Versioned schema v1 with validation, atomic import with rollback, and legacy `localStorage` session under `zkr-atelier-session-v1`. |
| Design / Inspect / Present modes | `js/modes.js` | Mode-aware UI driven by CSS classes and a small controller. |
| Command palette and shortcuts | `js/command-palette.js`, `js/app.js` | Ctrl/⌘K palette, single-key tools, contextual commands and Escape precedence. |
| City scene and traffic agents | `js/app.js`, `js/city-agents.js`, `js/city-geometry.js`, `js/city-visuals.js`, `js/city-textures.js` | Procedural buildings, roads, four arterial spurs and a bypass around the protected Atelier parcel; two instanced agent types follow closed routes with quality-tier counts and protected-zone guards. |
| HDRI, PBR and GLB assets | `js/environment.js`, `js/pbr.js`, `js/glb.js`, `js/asset-manifest.js`, `js/city-visuals.js` | Local Studio Small 08 HDRI, cached stone/wood PBR maps, cached chair/table GLBs with procedural fallback, and locally generated facade textures. |
| First-run onboarding | `app.html`, `js/app.js` | Accessible one-time welcome dialog with focus handling and persistence. |
| Mobile controls | `js/command-palette.js`, `css/*.css`, `js/ui-enhancements.js` | Collapsible panels, bottom-sheet inspector and palette access to quality/postFX on narrow screens. |
| Accessibility features | `app.html`, `js/app.js`, `tests/browser/accessibility.test.js` | Skip links, dialog roles, dropdown keyboard semantics, RTL layout, reduced-motion handling and 10px minimum small labels. A full WCAG audit has not been performed. |
| 2D interactive drafter | `index.html` (inline script) | Landing-page canvas with a draggable island on a simpler 12 × 5 m model; **not synchronized** with the 3D workspace. |

## Technology stack

- **Language/runtime:** vanilla JavaScript ES modules; no build step and no framework.
- **3D:** Three.js r160 and addons, loaded locally through the import map in `app.html` (`three` → `js/vendor/three/three.module.min.js`, `three/addons/` → `js/vendor/three/jsm/`).
- **PDF:** jsPDF 2.5.1, vendored locally.
- **UI:** local Tailwind CSS 4.3.3 browser build, Font Awesome Free 6.4.0 (local), Google Fonts (the only remote dependency; fallback fonts are used when blocked).
- **Hosting:** static site; `vercel.json` sets `outputDirectory: "."`.
- **Tooling:** dev-only npm scripts in `package.json` / `package-lock.json` for tests and syntax checking; `playwright-core` is the sole dev dependency. No bundler or runtime dependencies.

## Architecture and important modules

There are two entry points: `index.html` (landing page with inline CSS and a 2D drafter) and `app.html` (the 3D workspace).

`js/app.js` remains the application entry point and orchestrator: it owns mutable state, the scene/render loop, room construction, placement, templates, persistence hooks, city construction, view transitions and boot order. It is intentionally **not fully modularized** and has not been migrated to TypeScript. Focused modules are injected through `ctx` callbacks; feature modules communicate through the small `bus.js` event emitter, and `workspace.js` receives a shared `ctx` bridge containing scene handles and reusable actions.

| Module | Responsibility |
|---|---|
| `js/furniture.js` | 24 procedural furniture factories; `THREE`, shared materials, brand color and geometry helpers are injected. |
| `js/project-file.js` | Pure versioned document schema, validation, migration chain and serialization. |
| `js/project-io.js` | Project capture, file download/import, validation orchestration and rollback; DOM/state callbacks injected. |
| `js/analytics.js` | Design-intelligence tips, number animation, placed-item list, cost math and cost panel rendering. |
| `js/export.js` | Export-sheet drawing, single-RAF animation, modal state and PDF entry points. |
| `js/egress.js` | Pure occupancy-grid route analysis and advisory basis text. |
| `js/city-agents.js` | Pure traffic data, routes, counts and protected-zone geometry. |
| `js/city-geometry.js` | Pure geometry primitives shared by city agents. |
| `js/city-visuals.js` | Cached facade textures/materials and instanced greenery with explicit disposal. |
| `js/city-textures.js` | Procedural surface/window textures; `THREE`, canvas creation and facade painter injected. |
| `js/environment.js`, `js/pbr.js`, `js/glb.js`, `js/asset-manifest.js` | HDRI/PMREM, PBR maps, GLB caching/fallback and lazy-load coordination. |
| `js/spatial-analysis.js` | Pure footprint geometry, clearance and analysis helpers. |
| `js/inspector.js`, `js/measure.js`, `js/modes.js` | Selection inspector, measurement tool and mode controller. |
| `js/report.js`, `js/cost-delta.js` | Report builder/HTML/PDF generation and live cost-delta pill. |
| `js/command-palette.js`, `js/spatial-overlay.js`, `js/ui-enhancements.js` | Palette, in-scene overlay and panel/accordion enhancements. |
| `js/bus.js`, `js/ws.js`, `js/workspace.js` | Event emitter, shared workspace state and the `ctx` wiring layer. |

Data flow: `app.js` owns mutable project state, emits events on `bus.js`, and feature modules subscribe. Extracted modules receive only the state/accessors they need through `ctx`; none import `app.js`, so there are no circular imports. Resource ownership stays explicit: per-item furniture meshes and the `cityAgents` controller are owned by `app.js`, shared facade/greenery resources by `city-visuals.js`, and the export animation handle by `export.js`.

A detailed copy of earlier implementation notes and QA history is preserved in [`docs/DEVELOPMENT_HISTORY.md`](./docs/DEVELOPMENT_HISTORY.md). The technical audit and phased evolution plan are in `ZKR_ATELIER_TECHNICAL_AUDIT.md` and `ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md`; current status is tracked in `ZKR_ATELIER_COMPLETE_ROADMAP.md`.

## Installation and local development

The application itself needs no package installation, but native ES modules and the import map require an HTTP(S) server — do not open `app.html` with `file://`.

```bash
python3 -m http.server 8080
# or any static server, for example: npx serve .
```

Then open:

- `http://localhost:8080/` — landing page and 2D drafter.
- `http://localhost:8080/app.html` — 3D workspace.

All Three.js addons, jsPDF, Tailwind and Font Awesome files are vendored locally. Google Fonts is fetched from the network; without it, fallback fonts are used.

## Testing

Requirements: **Node.js 24** is used in CI; the repository does not declare an `engines` field. The application itself needs no installation; the test tooling does:

```bash
npm ci                 # or: npm install
npm test               # unit tests only (alias of test:unit)
npm run test:unit      # unit tests
npm run test:browser   # browser tests (requires local Chrome/Chromium)
npm run check:syntax   # syntax check for app and test JS files
```

For the sequential browser run used in CI, use the explicit command:

```bash
node --test --test-concurrency=1 "tests/browser/*.test.js"
```

Browser tests use `playwright-core` with an installed Chrome/Chromium. Set `CHROME_PATH` to override detection; otherwise standard Windows, macOS and Linux paths are checked. GitHub Actions uses the Chrome preinstalled on `ubuntu-latest`; tests abort Google Fonts requests and do not require other external services.

Last verified on the pre-release working tree after branding release `4cd2c3a` (not on this release commit itself): **81 syntax files / 0 failed, 104 unit tests passed, 73 browser tests passed (sequential), `git diff --check` clean**.

Covered areas include:

- **Unit (`tests/unit/`):** egress pathfinding and safety cases, city-agent routes/connectivity/swept envelopes, city geometry and textures, furniture factories, project schema and file I/O, analytics/cost math, export lifecycle, snapping, clearance/wall gaps, cost deltas, asset manifest and XSS-safe presentation rendering.
- **Browser (`tests/browser/`):** workspace smoke, templates, rotation/undo/redo, project import/export round trips, egress overlay and reports, export animation and PDF-library paths, traffic agents and quality tiers, HDRI/PBR/GLB/AO lifecycles, snapping, mobile controls and accessibility.

GitHub Actions (`.github/workflows/ci.yml`) validates syntax, unit tests and sequential browser tests on `push` to `main`, `pull_request` targeting `main`, and manual `workflow_dispatch`, using Node 24 and `npm ci`. A green run for an earlier commit is recorded in `OPENCODE_HANDOFF.md`; no new remote run was observed for the current HEAD.

Known testing limitations: no coverage measurement, no Firefox/Safari or physical-device matrix, and no rigorous GPU/frame-time benchmark.

## How to use the application

1. From the landing page, choose **Enter Workspace** to open `app.html`.
2. Pick a scenario template on the left, or click a furniture item and then click the floor to place it.
3. Drag items to move them; use the floating toolbar to rotate, duplicate or delete.
4. Use the top controls to switch between 3D perspective, city and floor-plan views; toggle **Fire Safety** to display measured advisory routes.
5. Use the right panel to inspect compliance analytics, capacity, egress and cost.
6. Press `Ctrl/⌘ + K` for the command palette, or `?` for keyboard shortcuts.
7. Export an HTML/PDF compliance report, a layout sheet, a quote or a versioned JSON project from the Export dialog.
8. Work is saved automatically in the browser's local storage; project files are an explicit, validated alternative.

## Screenshots

![Landing page](./new_index_hero.png)
![Workspace](./new_app_workspace.png)
![City view](./screens/optimized/cityoverview-1200.webp)
![Floor plan](./screens/optimized/floorplan-1200.webp)

Additional verification captures are in [`verification-screenshots/`](./verification-screenshots/) with a short index in [`verification-screenshots/README.md`](./verification-screenshots/README.md).

## Known limitations

- **Compliance and accessibility results are heuristics**, not legal-code verification. Thresholds are documented in `js/spatial-analysis.js`; egress results are advisory measurements, not a certified fire-safety approval.
- **The landing-page 2D drafter is a separate simplified model** (12 × 5 m) and is not synchronized with the 3D workspace.
- **No full WCAG 2.2 AA audit or screen-reader session has been performed**, despite implemented keyboard, RTL, reduced-motion and legibility improvements.
- **`js/app.js` is still large** and the city subsystem has not been extracted into `js/city.js`; further modularization requires an isolated ownership boundary. TypeScript, linting and formatting tooling are not yet adopted.
- **No rigorous GPU benchmark is published.** Historical HP EliteBook smoke measurements (~2 s per tier, DPR 1) are indicative only; physical-GPU frame rates and DPR > 1 performance are unmeasured.
- **No coverage measurement and no Firefox/Safari matrix**; browser tests depend on the installed Chrome/Chromium version.
- **Static deployment only.** `vercel.json` describes a static Vercel site; no deployment or remote CI result for the current HEAD is claimed here.
- All Phase 2 items (P2-1…P2-7) plus P1-R1 are implemented; remaining Phase 3–5 work is tracked in `ZKR_ATELIER_COMPLETE_ROADMAP.md`.

## Copyright & Attribution

ZKR Atelier is a personal project designed, developed and maintained by
Zakariaa Adli ([Zakariaa-Adli](https://github.com/Zakariaa-Adli)).
Official website: [https://zkr-atelier.vercel.app](https://zkr-atelier.vercel.app).

Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli)

The original application code, interface design, documentation, spatial-analysis
logic, screenshots and logo in this repository are the work of ZKR Atelier unless
stated otherwise. This notice does not claim ownership of third-party libraries,
fonts, or vendor files, which remain under their own licenses.

### Third-party components

- **Three.js r160** and its addons under `js/vendor/three/` - MIT License.
  Copyright 2010-2023 Three.js Authors (SPDX-License-Identifier: MIT).
  https://threejs.org/
- **jsPDF 2.5.1** (`js/vendor/jspdf.umd.min.js`) - MIT License. Copyright (c)
  2010-2021 James Hall and contributors; the full original notice is preserved in
  the file header. https://github.com/parallax/jsPDF
- **Tailwind CSS 4.3.3 browser build** (`js/vendor/tailwind-browser.js`) - MIT
  License, Tailwind Labs, Inc. https://tailwindcss.com/
- **Font Awesome Free 6.4.0** (`css/vendor/fontawesome/`, `css/vendor/webfonts/`)
  - Icons: CC BY 4.0; Fonts: SIL OFL 1.1; Code: MIT. Copyright 2023 Fonticons,
  Inc. The original notice is preserved in `css/vendor/fontawesome/all.min.css`.
  https://fontawesome.com/license/free
- **Google Fonts** (JetBrains Mono, Plus Jakarta Sans, Syne), loaded remotely from
  fonts.googleapis.com - SIL Open Font License 1.1; rights remain with their
  respective authors.

Vendored third-party files retain their original license headers and are kept as
shipped apart from whitespace-only normalization applied to two Three.js r160
shader files. Their licenses and copyright notices are listed above and are not
covered by this project's LICENSE.

## License

The original ZKR Atelier code, interface design, documentation and project assets
are distributed under the MIT License. See [LICENSE](./LICENSE) for the full text.
Copyright (c) 2026 Zakariaa Adli.

This license applies to the original work of ZKR Atelier only. Third-party
libraries, fonts, and vendored files listed under "Third-party components" above
remain under their own licenses and copyright holders; this project's LICENSE does
not grant rights over, or claim ownership of, those components.
