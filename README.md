# ZKR Atelier

**Browser-native architectural planning instrument for concept-stage interior layout.**

[Live demo](https://zkr-atelier.vercel.app) · [Repository](https://github.com/Zakariaa-Adli/ZKR-Atelier)

ZKR Atelier is a local-first workspace for testing interior layouts in 3D. It combines furniture placement, geometry-derived space and clearance checks, measured advisory egress routes, cost estimation, multi-floor plan layers, project files, and in-browser HTML/PDF export in a single static application.

It is intended for quick spatial experiments, early-stage client conversations, and portfolio presentation. **It is not a BIM or CAD replacement**, and its compliance outputs are planning heuristics, not certified building-code verification.

## Overview

The application runs entirely in the browser. There is no backend, account system, build step, or runtime package installation. Project data stays local unless the user explicitly exports a file or opens the hosted demo.

The workspace supports two entry points:

- `index.html` — landing page with a small standalone 2D drafter.
- `app.html` — the main 3D planning workspace.

## Who it is for

- Designers and architects exploring concept-stage interior layouts.
- Students and educators demonstrating spatial reasoning and accessibility trade-offs.
- Developers reviewing a complete, test-backed vanilla JavaScript/Three.js application.

## Capabilities

| Area | Implemented behaviour | Main modules |
|---|---|---|
| 3D workspace | Procedural room, orbit and first-person cameras, day/night presets, quality tiers, ACES tone mapping, shadows, and post-processing. | `js/app.js`, `js/environment.js` |
| Furniture catalog | 24 procedural furniture factories, category tabs, scenario templates, click-to-place placement, drag-to-move, rotate, duplicate, and delete. | `js/furniture.js`, `js/app.js` |
| Precision placement | 0.25 m grid snapping and nearby-wall snapping for placement and drag, with the same boundary/collision validation as free placement. | `js/app.js`, `tests/unit/spatial-analysis.test.js` |
| Collision and boundary checks | Rotated rectangle and circle footprints with clearance buffers. Results are planning approximations, not surveys. | `js/spatial-analysis.js`, `js/app.js` |
| Undo / redo | Add, remove, move, and rotate history within the current session. Floor add/remove is intentionally outside this history. | `js/app.js` |
| Measurement tool | Two-click floor measurements with live distance labels, floor-tagged and saved in project files. | `js/measure.js` |
| Capacity, clearance and accessibility analysis | Heuristic capacity, clearance, density, efficiency, and accessibility checks with documented thresholds. Advisory only. | `js/spatial-analysis.js`, `js/analytics.js` |
| Measured egress | Multi-source Dijkstra routes on a 0.10 m occupancy grid with obstacle inflation and string-pulling; reports advisory distances, reachable counts, and blocked exits. **Not a fire-safety approval.** | `js/egress.js`, `js/report.js` |
| Cost estimation | Furniture subtotal plus 12% delivery/installation and 8% contingency, with a live cost-delta pill. Totals are project-wide. | `js/analytics.js`, `js/cost-delta.js` |
| Multi-floor plans | Up to four plan layers backed by one room shell; per-floor visibility, selection, measurements, analysis, and exports. See [Multi-floor model](#multi-floor-model-and-limits). | `js/floors.js`, `js/app.js` |
| Project files | Validated JSON save/load (schema v2), atomic import with rollback, schema v1 migration, and local session autosave. | `js/project-file.js`, `js/project-io.js` |
| Exports | HTML compliance report, vector PDF report, layout-sheet PDF, and quote PDF, generated in the browser. | `js/export.js`, `js/report.js` |
| Modes and commands | Design / Inspect / Present modes, Ctrl/⌘K command palette, single-key tools, contextual commands, and Escape precedence. | `js/modes.js`, `js/command-palette.js` |
| City context | Procedural buildings, roads, four arterial spurs, a bypass around the Atelier parcel, and instanced traffic/pedestrian agents with quality-tier counts. | `js/app.js`, `js/city-agents.js`, `js/city-geometry.js`, `js/city-visuals.js`, `js/city-textures.js` |
| Local assets | Studio Small 08 HDRI, stone/wood PBR map sets, cached chair/table GLBs with procedural fallback, and locally generated facade textures. | `js/environment.js`, `js/pbr.js`, `js/glb.js`, `js/asset-manifest.js` |
| Onboarding and mobile | Accessible one-time welcome dialog, collapsible panels, bottom-sheet inspector, and palette access to quality/post-processing controls. | `app.html`, `js/app.js`, `js/command-palette.js` |
| Accessibility | Skip links, dialog semantics, keyboard-operable dropdowns, RTL layout, reduced-motion handling, and minimum small-label sizing. A full WCAG audit has not been performed. | `app.html`, `js/app.js`, `tests/browser/accessibility.test.js` |

The landing-page 2D drafter is a separate, simplified 12 × 5 m model. It is **not synchronized** with the 3D workspace.

## Multi-floor model and limits

Floors are **plan layers**, not stacked building geometry. A project has one fixed 12 × 10 × 3.4 m room shell at `y = 0`, plus:

- `state.floorCount` — 1 to 4 floors.
- `state.activeFloor` — the 0-based floor currently being edited.
- A `floor` field on every placed item and measurement; legacy data reads as floor `0`.

Only the active floor is visible, selectable, measurable, and included in layout analysis. Money totals — cost pill, cost panel, cost delta, live total, and quote PDF — remain project-wide so the budget reflects the whole project.

Floor controls live in the canvas toolbar and the command palette. Adding or removing a floor is deliberately **not undoable**: additions start empty, and removal is refused while the top floor still contains furniture or measurements. Undo/redo switches to the floor where an edit occurred so the changed object is visible.

What this model does **not** provide:

- Stacked 3D slabs, stairs, voids, or cross-floor geometry.
- Cross-floor egress or vertical circulation analysis.
- Per-floor cost separation; cost is project-wide by design.

Schema v2 adds `project.floorCount` and per-item/per-measurement `floor` fields. Schema v1 files migrate losslessly to a single-floor project.

## Technology

- **Runtime:** vanilla JavaScript ES modules; no framework, bundler, or build step.
- **3D:** vendored Three.js r160 and addons, loaded through the import map in `app.html` (`three` → `js/vendor/three/three.module.min.js`, `three/addons/` → `js/vendor/three/jsm/`).
- **PDF:** jsPDF 2.5.1, vendored locally.
- **UI:** local Tailwind CSS 4.3.3 browser build, Font Awesome Free 6.4.0, and Google Fonts. Google Fonts is the only remote runtime dependency; fallback fonts are used when it is unavailable.
- **Hosting:** static site; `vercel.json` sets `outputDirectory: "."`.
- **Tooling:** Node.js 24 in CI, `playwright-core` for browser tests, and TypeScript (`tsc --noEmit`) for JSDoc checking. These are development-only dependencies.

Selected pure modules use `// @ts-check` and JSDoc annotations and are validated by `npm run check:types`. `tsconfig.json` leaves `checkJs` disabled, so only explicitly annotated files are checked. This is incremental JSDoc typing, not a TypeScript rewrite.

## Architecture

`js/app.js` remains the application entry point and orchestrator. It owns mutable state, the scene and render loop, room and city construction, placement, templates, persistence hooks, and boot order. Feature modules receive the state and actions they need through the `ctx` bridge assembled in `js/workspace.js`; events travel through the small `js/bus.js` emitter. Extracted modules do not import `app.js`, so there are no circular imports.

| Module group | Responsibility |
|---|---|
| `js/app.js` | Orchestration, state, scene, placement, templates, history, floor controls, and boot. |
| `js/floors.js` | Pure floor helpers: `MAX_FLOORS`, `floorOf`, `activeFloorIndex`, `activeFloorItems`. |
| `js/furniture.js` | 24 procedural furniture factories with injected Three.js, materials, and brand color. |
| `js/project-file.js`, `js/project-io.js` | Pure schema/validation/migration, plus file capture, import, download, and rollback. |
| `js/analytics.js`, `js/cost-delta.js` | Insights, placed-item list, cost math, cost panel, and live cost delta. |
| `js/export.js`, `js/report.js` | Export-sheet drawing, report generation, and PDF entry points. |
| `js/egress.js` | Pure occupancy-grid route analysis and advisory basis text. |
| `js/spatial-analysis.js`, `js/spatial-overlay.js` | Footprint geometry, clearance/collision helpers, and the in-scene analysis overlay. |
| `js/inspector.js`, `js/measure.js`, `js/modes.js` | Selection inspector, measurement tool, and mode controller. |
| `js/command-palette.js`, `js/ui-enhancements.js` | Command palette, keyboard commands, and panel/accordion enhancements. |
| `js/city-agents.js`, `js/city-geometry.js`, `js/city-visuals.js`, `js/city-textures.js` | Traffic data and routes, shared geometry, instanced greenery/facades, and procedural textures. |
| `js/environment.js`, `js/pbr.js`, `js/glb.js`, `js/asset-manifest.js` | HDRI/PMREM, PBR maps, GLB caching/fallback, and lazy-load coordination. |
| `js/bus.js`, `js/ws.js`, `js/workspace.js`, `js/brand.js` | Events, shared workspace helpers, `ctx` wiring, and branding. |

Resource ownership is explicit. Per-item furniture meshes and the city-agent controller are owned by `app.js`; shared facade and greenery resources by `city-visuals.js`; the export animation handle by `export.js`. PBR, GLB, and environment resources are disposed by their owning modules and are never disposed by per-item cleanup.

## Repository layout

```text
.
├── index.html                  Landing page and standalone 2D drafter
├── app.html                    Main 3D workspace and import map
├── css/                        Workspace, polish, enhancement, and main styles
├── js/                         Application modules (31 files) and vendored libraries
│   ├── app.js                  Orchestrator and mutable application state
│   ├── floors.js               Multi-floor pure helpers
│   ├── project-file.js         Project schema, validation, and migration
│   ├── project-io.js           Project file capture/import and rollback
│   ├── egress.js               Occupancy-grid egress analysis
│   ├── vendor/                 Vendored Three.js, jsPDF, and Tailwind
│   └── ...
├── assets/                     HDRI, PBR map sets, and GLB models
├── tests/
│   ├── unit/                   node:test unit suite
│   └── browser/                Playwright-driven browser suite
├── scripts/check-syntax.mjs    Syntax checker used by CI
├── docs/                       Development history and phase records
├── screens/                    Optimized presentation captures
├── verification-screenshots/   Verification captures and index
├── .github/workflows/ci.yml    Syntax, types, unit, and browser CI
├── package.json                Development scripts and dev dependencies
├── tsconfig.json               JSDoc/type-check configuration
├── vercel.json                 Static deployment configuration
├── ZKR_ATELIER_COMPLETE_ROADMAP.md
└── AI_WORK_LOG.md
```

## Getting started

The application requires no runtime package installation, but native ES modules and the import map require an HTTP(S) server. Do not open `app.html` through `file://`.

```bash
python3 -m http.server 8080
# or any static server, for example: npx serve .
```

Open:

- `http://localhost:8080/` — landing page and 2D drafter.
- `http://localhost:8080/app.html` — 3D workspace.

Three.js, jsPDF, Tailwind, and Font Awesome are vendored locally. Google Fonts is fetched from the network; the application falls back to system fonts when it is blocked.

For test tooling:

```bash
npm ci
```

## Testing and quality

| Command | Purpose |
|---|---|
| `npm test` | Unit tests only (alias of `npm run test:unit`). |
| `npm run test:unit` | `node:test` unit suite. |
| `npm run test:browser` | Browser suite using the installed Chrome/Chromium. |
| `npm run check:syntax` | Syntax check for application and test JavaScript. |
| `npm run check:types` | `tsc --noEmit` over JSDoc-annotated modules. |
| `npm run lint` | ESLint over application, test and tooling files. |
| `npm run format:check` | Prettier check for the scoped tooling and documentation files. |

Browser tests create a local static server and drive Chrome/Chromium through `playwright-core`. Set `CHROME_PATH` to override browser detection. Run the browser suite sequentially, as CI does:

```bash
node --test --test-concurrency=1 "tests/browser/*.test.js"
```

**Latest verified state — release `v1.0.0` (2026-12-14):**

- `npm run check:syntax`: **92 files, 0 failed**
- `npm run check:types`: **clean (exit 0)**
- `npm run test:unit`: **118 passed, 0 failed**
- `npm run lint`: **0 errors, 12 warnings**
- `npm run format:check`: **pass**
- Sequential browser suite: **99 passed, 0 failed, 0 cancelled, 0 skipped** (GitHub Actions run `49262891503` on the finalization code, attempt 2 after two runner-timeout clicks in existing tests)
- `git diff --check`: clean (LF/CRLF notices only)
- `npm audit`: **0 vulnerabilities**

The v1.0.0 finalization batch also hardened imported project rendering: notification messages and imported item ids are displayed as inert text, with browser regressions for both attack paths.

The unit suite covers egress pathfinding, city-agent routes and geometry, furniture factories, project schema and migration, floor helpers, analytics and cost math, export lifecycle, snapping, clearance, and XSS-safe rendering. The browser suite covers workspace boot, templates, rotation/undo/redo, project round trips, floor visibility and import/export, egress overlays and reports, export/PDF paths, city agents and quality tiers, HDRI/PBR/GLB lifecycles, snapping, custom sky-shader compilation, mobile controls, and accessibility.

GitHub Actions runs lint/format, syntax, type, unit, and sequential browser checks on pushes and pull requests to `main`, plus manual dispatch, using Node.js 24 and `npm ci`.

Known testing limitations: no coverage measurement, no Firefox/Safari or physical-device matrix, and no rigorous GPU/frame-time benchmark.

## Project files and schema compatibility

Exported projects use the format ID `zkr-atelier-project` and the current schema version **2**:

```json
{
  "format": "zkr-atelier-project",
  "version": 2,
  "project": { "floorCount": 1, "...": "..." },
  "items": [{ "id": "…", "type": "…", "x": 0, "z": 0, "rotation": 0, "floor": 0 }],
  "measurements": []
}
```

- Validation rejects malformed documents, unknown future versions, and oversized input before the scene is changed.
- Imports are atomic: a failed import leaves the current project intact.
- Limits: 2 MB file size, 500 items, 100 measurements, 120-character project name.
- Schema v1 files (pre-floor) migrate to v2 by adding `floorCount: 1` and `floor: 0`; the migrated scene is identical.
- The local autosave session remains under the `zkr-atelier-session-v1` storage key and is validated on load.
- Project files are an application-specific JSON format, not IFC, BIM, or a CAD interchange standard.

## Screenshots

![Landing page](./new_index_hero.png)
![3D workspace](./new_app_workspace.png)
![City view](./screens/optimized/cityoverview-1200.webp)
![Floor plan](./screens/optimized/floorplan-1200.webp)

Additional verification captures are indexed in [`verification-screenshots/README.md`](./verification-screenshots/README.md).

## Known limitations

- **Advisory analysis.** Compliance, accessibility, capacity, and egress results are heuristics. They are not legal-code verification or a certified fire-safety approval.
- **Plan layers, not stacked architecture.** Multi-floor projects do not model slabs, stairs, voids, or cross-floor circulation, and cost remains project-wide.
- **Floor structure is outside undo.** Adding or removing a floor is not undoable. Removal is refused while the top floor is occupied.
- **The landing-page drafter is separate.** Its simplified 12 × 5 m model is not connected to the 3D workspace.
- **No complete accessibility audit.** Keyboard, RTL, reduced-motion, and legibility work is implemented, but no full WCAG 2.2 AA or screen-reader audit has been performed.
- **`js/app.js` is still large.** City construction remains coupled to scene ownership and disposal, and the codebase is not a TypeScript project; typing is incremental JSDoc.
- **No rigorous GPU benchmark.** Historical smoke measurements are indicative only. Physical-GPU frame rates and DPR > 1 performance are unmeasured.
- **No coverage or cross-browser matrix.** Browser tests depend on the installed Chrome/Chromium version.
- **Static deployment only.** There is no backend, cloud storage, account system, or collaboration service.

## Documentation

- [`ZKR_ATELIER_COMPLETE_ROADMAP.md`](./ZKR_ATELIER_COMPLETE_ROADMAP.md) — phase inventory, verified status, remaining work, and engineering risks.
- [`AI_WORK_LOG.md`](./AI_WORK_LOG.md) — chronological implementation and verification record.
- [`docs/DEVELOPMENT_HISTORY.md`](./docs/DEVELOPMENT_HISTORY.md) — preserved development and QA history.
- [`ZKR_ATELIER_TECHNICAL_AUDIT.md`](./ZKR_ATELIER_TECHNICAL_AUDIT.md) — technical audit.
- [`ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md`](./ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md) — original product evolution plan.

## License and attribution

ZKR Atelier is designed, developed, and maintained by Zakariaa Adli ([Zakariaa-Adli](https://github.com/Zakariaa-Adli)). Official website: [https://zkr-atelier.vercel.app](https://zkr-atelier.vercel.app).

Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli)

The original application code, interface design, documentation, spatial-analysis logic, screenshots, and logo are the work of ZKR Atelier unless stated otherwise. This notice does not claim ownership of third-party libraries, fonts, or vendor files.

### Third-party components

- **Three.js r160** and addons (`js/vendor/three/`) — MIT License. Copyright 2010–2023 Three.js Authors. https://threejs.org/
- **jsPDF 2.5.1** (`js/vendor/jspdf.umd.min.js`) — MIT License. Copyright (c) 2010–2021 James Hall and contributors; the original notice is preserved in the file header. https://github.com/parallax/jsPDF
- **Tailwind CSS 4.3.3 browser build** (`js/vendor/tailwind-browser.js`) — MIT License, Tailwind Labs, Inc. https://tailwindcss.com/
- **Font Awesome Free 6.4.0** (`css/vendor/fontawesome/`, `css/vendor/webfonts/`) — Icons CC BY 4.0; fonts SIL OFL 1.1; code MIT. Copyright 2023 Fonticons, Inc. The original notice is preserved in `css/vendor/fontawesome/all.min.css`. https://fontawesome.com/license/free
- **Google Fonts** (JetBrains Mono, Plus Jakarta Sans, Syne) — SIL Open Font License 1.1; rights remain with their authors. Loaded remotely from fonts.googleapis.com.

Vendored third-party files retain their original license headers and are kept as shipped, apart from whitespace-only normalization applied to two Three.js r160 shader files. They are not covered by this project's LICENSE.

## License

The original ZKR Atelier code, interface design, documentation, and project assets are distributed under the MIT License. See [LICENSE](./LICENSE) for the full text. Copyright (c) 2026 Zakariaa Adli.

This license applies to the original work of ZKR Atelier only. Third-party libraries, fonts, and vendored files listed above remain under their own licenses and copyright holders.
