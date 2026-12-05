# ZKR Atelier — Architectural Planning Instrument

**Live demo:** [https://zkr-atelier.vercel.app](https://zkr-atelier.vercel.app)
**Repository:** [Zakariaa-Adli/ZKR-Atelier](https://github.com/Zakariaa-Adli/ZKR-Atelier)

ZKR Atelier is a browser-native architectural planning instrument for **concept-stage interior layout**. It combines a 3D workspace, a furniture catalog, spatial-clearance analysis, cost estimation and client-ready PDF export in one local-first application. It is designed for quick spatial experiments and presentations — **it is not a BIM or CAD replacement** and its compliance outputs are advisory, not certified building-code verification.

## Problems it solves

- Test an interior layout without installing CAD or creating an account.
- See clearance, capacity and cost consequences while moving furniture in 3D.
- Produce a shareable HTML/PDF report directly in the browser.
- Keep project data local: no backend, no account, no telemetry.

## What actually works

| Capability | Where it lives | Notes |
|---|---|---|
| 3D interior workspace | `js/app.js` (renderer, room, lighting) | Procedural room, orbit/first-person cameras, day/night presets, quality tiers, ACES tone mapping, soft shadows, postprocessing. |
| Furniture placement and editing | `js/app.js` (placement, drag, duplicate, delete, rotate) | Click an item, then click the floor; drag to move; context toolbar for rotate/duplicate/delete. |
| Boundary and collision checks | `js/app.js`, `js/spatial-analysis.js` | Oriented-rectangle / circle footprints with separating-axis tests and a clearance buffer. A planning approximation, not a survey. |
| Scenario templates and catalog | `js/app.js` | Category tabs, template layouts and a furniture catalog. Template placement uses a legacy boundary path. |
| Undo / redo | `js/app.js` | History of add/remove/move/rotate actions; not persisted across reload. |
| Measurement tool | `js/measure.js` | Click two floor points for a live distance label; measurements persist locally. |
| Capacity, clearance and accessibility analysis | `js/spatial-analysis.js`, `js/app.js` | Heuristic checks with documented thresholds (for example 0.90 m turning clearance); advisory only. |
| Fire-egress status | `js/app.js`, `js/report.js` | Seat count against the template capacity limit. **Drawn egress paths are illustrative and are not measured.** |
| Cost estimation | `js/app.js`, `js/cost-delta.js` | Furniture subtotal plus 12% delivery/install and 8% contingency; live delta pill. |
| Exports | `js/report.js`, `js/app.js` | HTML report, vector PDF report, layout-sheet PDF and quote PDF, generated in the browser. |
| Design / Inspect / Present modes | `js/modes.js` | Mode-aware UI driven mostly by CSS classes and a small controller. |
| Command palette and shortcuts | `js/command-palette.js`, `js/app.js` | Ctrl/⌘K palette, single-key tools, contextual commands, Escape precedence. |
| City visualization | `js/app.js` | Static procedural buildings, roads and greenery. **There is no moving traffic or pedestrian simulation**; the activity percentage is a time-based display value. |
| Local persistence | `js/app.js` | Saves to `localStorage` under `zkr-atelier-session-v1`; state is validated on load. |
| Responsive panels | `css/*.css`, `js/ui-enhancements.js` | Collapsible side panels, bottom-sheet inspector on small screens, command palette access to hidden tools. |
| 2D interactive drafter | `index.html` (inline script) | Landing-page canvas with a draggable island. It uses a simpler 12 × 5 m model and is **not synchronized** with the 3D workspace. |

## Technology stack

- **Language/runtime:** vanilla JavaScript ES modules; no build step.
- **3D:** Three.js r160 and addons, loaded locally through an import map in `app.html`.
- **PDF:** jsPDF 2.5.1, vendored locally.
- **UI:** local Tailwind CSS browser build, Font Awesome 6.4.0 (local), Google Fonts (the only remote dependency).
- **Hosting:** static site on Vercel; `vercel.json` sets `outputDirectory: "."`.
- **Tooling:** dev-only npm scripts in `package.json` / `package-lock.json` for tests and syntax checking; no bundler, framework or runtime dependencies.

## Architecture and important modules

The application has two entry points: `index.html` (marketing page with inline CSS and a 2D drafter) and `app.html` (the 3D workspace).

`js/app.js` is the orchestration layer and currently contains most of the application logic (scene, city, furniture factories, analytics, persistence, export and boot). It communicates with smaller feature modules through a small event bus and a shared context object:

| Module | Responsibility |
|---|---|
| `js/app.js` | Scene/renderer, state, templates, placement, analytics, export, boot. |
| `js/bus.js` | Minimal `Map`-based event emitter (`on`/`emit`) with guarded dispatch. |
| `js/ws.js` | Shared workspace state (`ctx`, `mode`, `overlay`, `issue`). |
| `js/workspace.js` | Receives the `ctx` bridge from `app.js`, wires feature modules, returns a per-frame callback. |
| `js/spatial-analysis.js` | Pure footprint geometry, clearance and analysis helpers. |
| `js/inspector.js` | Contextual selection inspector; moves between panel and bottom sheet. |
| `js/measure.js` | Measurement tool and DOM label projection. |
| `js/modes.js` | Design / Inspect / Present mode controller. |
| `js/report.js` | Report data builder and HTML/PDF generation. |
| `js/cost-delta.js` | Live cost-delta pill. |
| `js/command-palette.js` | Keyboard command registry and palette UI. |
| `js/spatial-overlay.js` | In-scene compliance overlay. |
| `js/ui-enhancements.js` | Additive panel collapse/resize and accordion behavior. |

Data flow: `app.js` owns the mutable project state, emits events on `bus.js`, and feature modules subscribe. `workspace.js` receives a `ctx` object containing scene handles and existing actions, so feature modules do not re-implement core behavior.

A detailed, unmodified copy of the previous implementation notes and QA history is preserved in [`docs/DEVELOPMENT_HISTORY.md`](./docs/DEVELOPMENT_HISTORY.md). A technical audit and phased improvement plan are available in `ZKR_ATELIER_TECHNICAL_AUDIT.md` and `ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md`.

## Installation and local development

No package installation is required. Because the app uses native ES modules and an import map, it must be served over HTTP(S), not opened with `file://`.

```bash
# Python
python3 -m http.server 8080

# or Node
npx serve .
```

Then open:

- `http://localhost:8080/` — landing page and 2D drafter.
- `http://localhost:8080/app.html` — 3D workspace.

All three.js addons, jsPDF, Tailwind and Font Awesome files are vendored locally. Google Fonts is fetched from the network; without it, fallback fonts are used.

## Testing

Requirements: **Node.js 20 or newer** (CI uses Node 24). The application itself needs no installation; the test tooling does:

```bash
npm install           # or: npm ci  (clean, lockfile-based install)
npm test              # unit tests
npm run test:unit     # unit tests only
npm run test:browser  # browser tests (requires local Chrome/Chromium)
npm run check:syntax  # syntax check for all app and test JS files
```

Browser tests use `playwright-core` with an installed Chrome/Chromium. Set `CHROME_PATH` to override detection; otherwise standard Windows, macOS and Linux paths are checked. GitHub Actions uses the Chrome preinstalled on `ubuntu-latest`. No browser binaries are downloaded locally and no external network services are used during tests.

Currently covered:

- **Unit (`tests/unit/`):** wall-gap reporting, rotated footprints, safe presentation-summary rendering (XSS payloads), cost-delta fee consistency, and asset-manifest dedupe/status/disposal behavior.
- **Browser (`tests/browser/`):** workspace smoke, template area consistency, rotation validation and undo/redo, stored-project validation, export animation lifecycle, PDF-library failure/normal paths, accessibility (skip link, `aria-pressed`, modal focus, keyboard drafter), HDRI/PMREM lifecycle, PBR quality transitions and fallback, GLB caching/footprints/fallback, AO/GTAO/SMAA tier gating and resource cycles, and city facade/instanced greenery lifecycle.
- **Verification at `08b747d`:** syntax 57 files / 0 failed; 24 unit tests passed; 38 browser tests passed (sequential); `git diff --check` clean.

GitHub Actions (`.github/workflows/ci.yml`) validates syntax, unit tests and sequential browser tests on `push` to `main`, `pull_request` targeting `main`, and manual `workflow_dispatch`, using Node 24 and `npm ci`.

Known testing limitations: no coverage measurement, no Firefox/Safari or physical-device matrix, and no rigorous GPU/frame-time benchmark; browser tests depend on the installed Chrome/Chromium version. The workflow is committed, but no GitHub Actions result was observed locally — CI execution on GitHub remains unverified.

## How to use the application

1. From the landing page, choose **Enter Workspace** to open `app.html`.
2. Pick a scenario template on the left, or click a furniture item and then click the floor to place it.
3. Drag items to move them; use the floating toolbar to rotate, duplicate or delete.
4. Use the top controls to switch between 3D perspective, city and floor-plan views.
5. Use the right panel to inspect compliance analytics, capacity and cost.
6. Press `Ctrl/⌘ + K` for the command palette, or `?` for keyboard shortcuts.
7. Use **Export PDF** to generate a client report or layout sheet.
8. Work is saved automatically in the browser's local storage.

## Screenshots

![Landing page](./new_index_hero.png)
![Workspace](./new_app_workspace.png)
![City view](./screens/optimized/cityoverview-1200.webp)
![Floor plan](./screens/optimized/floorplan-1200.webp)

Additional verification captures are in [`verification-screenshots/`](./verification-screenshots/) with a short index in [`verification-screenshots/README.md`](./verification-screenshots/README.md).

## Known limitations

- **No traffic or pedestrian simulation.** The city scene is static; the activity percentage is a formula, not agent-based simulation.
- **Fire-egress paths are illustrative**, not measured; egress status is a seat-count comparison against template capacity.
- **Compliance and accessibility results are heuristics**, not legal code verification. Thresholds are documented in `js/spatial-analysis.js`.
- **Area is consistent:** room geometry and reports both use 120 m² from `ROOM_W × ROOM_D`; template `area` values are scenario sizes in ft² and are shown separately.
- **Rotation is validated** against room boundaries and furniture collisions; invalid rotations are rejected with a toast.
- **The landing-page 2D drafter is a separate simplified model** (12 × 5 m) and is not synchronized with the 3D workspace.
- **Automated unit and browser tests exist** (see "Testing"), and CI runs them on push/PR to `main`; GitHub Actions execution has not been observed locally.
- **Accessibility basics are in place:** skip links, a keyboard-operable landing drafter, help-modal focus trapping and improved contrast tokens. A full WCAG 2.2 AA audit, dropdown keyboard semantics, tiny-label legibility and RTL completeness remain open.
- **Landing and workspace pages include favicon, canonical, theme-color, Open Graph and Twitter metadata** using existing project branding and screenshots.
- **No rigorous GPU benchmark is published.** Historical HP EliteBook smoke measurements (~2 s per tier, DPR 1) are recorded in `OPENCODE_HANDOFF.md` and are indicative only; DPR > 1 is unmeasured.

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
