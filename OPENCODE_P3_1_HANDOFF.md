# ZKR Atelier — P3-1 Modular Extraction Handoff (OpenCode)

**Date:** 2026-12-08
**Scope:** P3-1 is proceeding one module at a time. Checkpoint 1: furniture visual kit → `js/furniture.js`. Checkpoint 2: project file/persistence I/O → `js/project-io.js`. Checkpoint 3: analytics / placed-list / cost-panel rendering → `js/analytics.js`. Checkpoint 4: export subsystem → `js/export.js`. No commit or push performed. The independent Option C Traffic Fix and its connectivity audit are present in the same working tree and remain untouched by these extractions.

## A. Baseline (before changes)

- Branch `main`; HEAD `5b07a10f48008c542061f39f2cd53e70b9ba9c9b` (`Implement measured fire egress path analysis`); parent `5decc413…`; `origin/main` still `5decc413…` (P2-3 commit unpushed).
- `git status --short`: only `?? OPENCODE_MIGRATION_HANDOFF.md` (protected — read only, never modified or staged).
- `git diff --check`: exit 0.
- `npm run check:syntax`: 69 files, 0 failed.
- `npm run test:unit`: 64/64 passed.
- `js/app.js`: 6,172 lines (verified with `git show HEAD:js/app.js`).
- Sequential browser baseline: started before edits, but **source files changed while it was running**, so it is not a valid clean baseline. Its first 34 tests passed; from the egress test onward, 8 tests hit 30 s initialization timeouts caused by the in-flight extraction (`ReferenceError: roundedBoxGeometry is not defined`). That run was interrupted deliberately to free resources; it is reported as *interrupted/contaminated*, not as a baseline pass or a product failure. The post-extraction suite is the authoritative regression run (see §D).

## B. Architecture findings and extraction decision

Roadmap numbering note: §3.2 lists P3-1 as the `app.js` extraction, while §5 lists P3-1 as "Shared constants module" and P3-4 as extraction. The user's task explicitly names P3-1 as modular extraction, so this work follows §3.2 and the task instruction; no constants were changed.

Candidates evaluated against dependency complexity, shared mutable state, DOM/Three.js coupling, initialization order, circular-import risk, regression risk, and size:

| Candidate | Decision |
|---|---|
| Furniture visual factories (~550 lines) | **Chosen.** Clear boundary, no DOM/event listeners, no global state, deterministic geometry builders; catalog call sites can stay verbatim with destructured names. |
| City geometry (~1,300 lines) | Rejected: heavy shared state (`districtsBuilt`, entity registry), DOM updates, startup ordering. |
| Export sheet + PDF (~400 lines) | Rejected: DOM, canvas, jsPDF, report and state coupling. |
| I18N / toast / save-status | Rejected for first pass: small reduction, higher DOM/callback churn. |

Dependencies of the furniture kit were identified precisely: `THREE`, the shared `MATERIALS` library, `state.brandColor`, and the city `makeOutdoorBenchMesh()` builder. No DOM access, no event listeners, no `bus`, no scene mutation, no glb/report/egress imports.

## C. Change set

- **Created `js/furniture.js` (511 lines):** `createFurnitureKit(ctx)` returns the 24 catalog factories verbatim (`makeRoundTable` … `makeOutdoorUmbrellaTable`). Dependencies are injected through `ctx = { THREE, materials, getBrandColor, makeOutdoorBenchMesh, roundedBoxGeometry, roundedPanelGeometry, taperedLegGeometry, materialVariant }`. No import of `app.js`; no module-level mutable state; no static bare-specifier `three` import (so Node unit tests work with the vendored r160 module injected).
- **Modified `js/app.js` (6,172 → 5,745 lines; −427):**
  - Added `import { createFurnitureKit } from './furniture.js';`.
  - Kept the four shared geometry helpers (`roundedBoxGeometry`, `roundedPanelGeometry`, `taperedLegGeometry`, `materialVariant`) at top level and pass them via ctx. They are also used by the city `makeOutdoorBenchMesh()` during startup, which runs before the kit is created — this is why they were not moved.
  - Replaced the old inline factory section with kit construction and destructuring; `ITEM_CATALOG` and every call site are unchanged.
- **Created `tests/unit/furniture.test.js` (4 tests):** all 24 factories build real Three.js groups; injected shared materials and *live* brand color are used; the outdoor bench delegates to the injected city builder; two kits do not share brand state.
- **Modified `ZKR_ATELIER_COMPLETE_ROADMAP.md`:** P3-1 status updated to in-progress with measured line counts.

### Regression found and fixed during verification
The first move also relocated the shared geometry helpers. The city bench calls `roundedBoxGeometry()` at module startup (line ~1324), producing `ReferenceError: roundedBoxGeometry is not defined` and a blank workspace (`window.__zkr` absent). Fix: keep the helpers in `app.js` and inject them into the kit. Direct browser smoke then reported `__zkr: true` and 25 catalog cards with no page errors. This is the only regression encountered; no existing test was weakened.

### Ownership / lifecycle
Unchanged. Factories still return fresh groups with per-instance geometries/materials disposed by `app.js::disposePlacedMesh()`; `MATERIALS` stays owned by `app.js`; cached GLB (`sharedGlb`) and PBR (`pbrKind`) guards are untouched. No event listeners or disposal paths moved. Initialization order preserved: kit is created after `MATERIALS`, `state`, and city startup benches; all catalog references are bound before `renderItemLibrary()` at boot.

## D. Verification

- `npm run check:syntax`: **71 files, 0 failed** (was 69 before the two new files).
- `npm run test:unit`: **68/68 passed**, 0 failed (4 new furniture tests).
- `git diff --check`: exit 0.
- Direct browser smoke (`app.html?debug`): no page errors, `window.__zkr` present, 25 item cards.
- Full sequential browser suite (`node --test --test-concurrency=1 "tests/browser/*.test.js"`): **73/73 passed**, 0 failed, 0 skipped, 408.2 s. This includes placement/undo/redo, GLB fallback and quality cycles, egress overlay, project save/load, snapping, PBR/HDRI lifecycle and all a11y/mobile tests — confirming the real application entry point still works after the extraction. The contaminated baseline run is therefore irrelevant; the authoritative before/after browser evidence is P2-3's 73/73 and this run's 73/73.

## E. Remaining work / next extraction

1. ~~Confirm the full browser suite result~~ **Done:** 73/73 passed post-extraction.
2. Recommended next extraction, still one module at a time: **project/export I/O** (`saveProjectFile`, `requestProjectFile`, `applyProjectDocument`, `captureProjectDocument`, `projectSchemaOptions`, ~140 lines) into `js/project-io.js`, with DOM/file callbacks injected via ctx. It has a clear boundary and existing unit + browser coverage (`project-file.test.js`). Alternative: analytics/stat panel (~190 lines) if export proves too DOM-coupled. Do not start until this extraction is confirmed green and separately authorized.
3. **Exact next action (checkpoint 4 complete):** do not begin another extraction until separately authorized. `js/export.js` is now done; the only remaining roadmap P3-1 extraction target is `js/city.js`, which is high risk (shared `districtsBuilt` guard, city entity registry, startup ordering, DOM updates and disposal ownership). A safer preparatory step would be a small pure helper extraction (e.g. city facade/road geometry data from `js/city-agents.js`) but that must be separately scoped and must not touch the verified Traffic Fix. Keep P3-1 separate from P2-3 and the Traffic Fix. Stage/commit only with explicit authorization; never stage `OPENCODE_MIGRATION_HANDOFF.md`.

---

## F. Checkpoint 2 — project I/O extraction (same session)

### Rationale and API
Second focused extraction: `js/project-io.js` owns `createProjectIO(ctx)`, returning `projectSchemaOptions`, `captureProjectDocument`, `saveProjectFile`, `requestProjectFile` and `importProjectDocumentFile`. Logic was moved verbatim; only state/DOM/browser access was replaced with injected callbacks.

Injected `ctx`: `getState`, `getProjectName`, `getRoom`, `getTemplates`, `getCatalog`, `getLanguages`, `getLightPresets`, `getMeasurements`, `getStatusElement`, `getFileInput`, `showToast`, `confirmReplace`, `applyDocument`, plus optional `downloadText` (defaults to `report.js`) and `warn` (defaults to `console.warn`). Pure helpers (`LIMITS`, `createProjectDocument`, `serializeProjectDocument`, `parseProjectFile`) are imported from `js/project-file.js`. No import of `app.js`, no module-level mutable state except the `importInProgress` guard (moved with the original import logic), no event listeners registered at module load, and no circular imports.

### Functions moved vs retained
- Moved: `projectSchemaOptions`, `captureProjectDocument`, `setProjectFileStatus` (module-private), `saveProjectFile`, `importProjectDocumentFile` (including the file-size guard, `file.text()`, validation, confirm, rollback and final input reset), `requestProjectFile`.
- **Retained in `app.js`: `applyProjectDocument`.** It mutates live scene state through `loadTemplate`, `clearAll`, `placeItem` (with `exactPlacement: true`), `setBrandColor`, `applyLanguage`, `showEgressPaths`/`hideEgressPaths`, ghost/selection state, `undoStack`/`redoStack`, `renderItemLibrary`, `updateStats`, `bus.emit` and `flashSaveStatus`. Extracting it would move most of the orchestrator, so it is injected as `ctx.applyDocument` instead. The file-input `change` listener also stays in `app.js` (one listener at boot) and now calls the module's `importProjectDocumentFile`.
- `app.js` no longer imports the moved project-file helpers; it imports `createProjectIO` and destructures the five public functions, so all existing call sites (export modal, command palette, debug hook) are unchanged.

### Files changed in checkpoint 2
- Created: `js/project-io.js`, `tests/unit/project-io.test.js` (9 tests).
- Modified: `js/app.js` (**5,745 → 5,659 lines; −86**), this handoff.
- Roadmap: updated only if the P3-1 status line changes (it now records both extractions).

### Verification in checkpoint 2
- `npm run check:syntax`: **73 files, 0 failed**.
- `npm run test:unit`: **77/77 passed**, 0 failed (9 new project-I/O tests: capture/serialization, canonical schema v1, exact positions/rotations, successful import with input reset, invalid JSON/schema with no state mutation, unsupported versions, read failure/oversize, confirm cancel, rollback, request click and concurrent-import guard).
- `git diff --check`: exit 0.
- Direct browser smoke: `window.__zkr` present, 25 catalog cards, no page errors.
- Full sequential browser suite (`node --test --test-concurrency=1 "tests/browser/*.test.js"`): **73/73 passed**, 0 failed, 0 skipped, 415.4 s. This includes all four project-file browser tests (download, atomic valid import with exact positions/undo reset, malformed/future-version rejection without mutation, repeated byte-stable round trips), plus the furniture, GLB, egress, snapping, PBR/HDRI, mobility and a11y suites. No startup errors, no duplicate file-input listener (one `change` listener remains at `js/app.js:5165`), no page errors.

### No regressions so far
No startup errors after the move; the furniture module and first extraction are untouched. Two initial unit-test failures were expectation errors in the new tests (an `undefined` `dims` field added by the existing pure schema helper, and the exact version-0 error wording); both were corrected in the tests only, with no source change.

### Re-verification on 2026-12-08 (resume checkpoint)
The project-I/O extraction was re-inspected before continuing: `js/project-io.js` has a clean single responsibility (capture/serialize/file input/import orchestration), all state/DOM/browser/scene dependencies are injected through ctx, `applyProjectDocument` is correctly retained in `app.js`, no circular imports exist, all call sites still resolve, and its 9 unit tests exercise real behavior (serialization, exact positions/rotations, validation failures, rollback, input reset). No defect was found; no project-I/O rework was performed.

---

## G. Checkpoint 3 — analytics extraction (2026-12-08)

### Rationale and API
Third focused extraction, explicitly identified in §E as the next candidate: `js/analytics.js` exports `createAnalytics(ctx)` → `{ renderDesignIntelligence, animateNumber, updatePlacedList, computeCostBreakdown, updateCostPanel }`. Logic was moved verbatim; only state/DOM/RAF/translation/highlight access was replaced with injected callbacks.

Injected `ctx`: `getState`, `getCatalog`, `t`, `highlightPlacedItems`, `getElement`, `createElement`, `requestAnimationFrame`, `cancelAnimationFrame`, `now`. The module owns only the `_numberAnims` RAF map and the existing 0.12/0.08 cost rates. **Retained in `app.js`: `highlightPlacedItems` and `_insightHighlightTimer`** because `setActiveItem`/`deselectActiveItem` clear that timer and reset the outline colour (`js/app.js` lines ~3116–3135); moving it would have split a lifecycle invariant. The retained function is injected as `ctx.highlightPlacedItems`. No new listeners or RAF loops were added; the per-card click/keydown listeners are still created only on freshly rendered insight cards, exactly as before.

### Files changed in checkpoint 3
- Created: `js/analytics.js`, `tests/unit/analytics.test.js` (5 tests).
- Modified: `js/app.js` (**5,659 → 5,485 lines; −174**; cumulative 6,172 → 5,485), `OPENCODE_P3_1_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- Traffic Fix files (`js/city-agents.js`, `tests/unit/city-agents.test.js`, `tests/browser/city-agents.test.js`, its handoff/audit docs) were not edited. The `app.js` diff hunks for traffic (`buildDistricts`, debug hook, arterial roads) remain intact and separate from the analytics hunk.

### Verification in checkpoint 3
- `npm run check:syntax`: **75 files, 0 failed** (73 before the two new files).
- `npm run test:unit`: **84/84 passed**, 0 failed (79 before; 5 new analytics tests: cost rates, cost-panel totals/rows/empty state, placed-list grouping, rule-based insight tips + locate delegation, RAF number animation/cancellation). Includes the 79-test traffic-aware baseline.
- `git diff --check`: exit 0.
- Direct browser smoke: `window.__zkr` present, 25 catalog cards, no page errors.
- Full sequential browser suite (`node --test --test-concurrency=1 "tests/browser/*.test.js"`): **73/73 passed**, 0 failed, 0 skipped, 438.9 s. Includes the extended traffic/city-agent tests (arterial spurs, Hero Atelier and Canal Quarter Atelier guards) and the project-file, furniture/GLB, egress, snapping, PBR/HDRI, mobility and a11y suites. No startup errors, no console/page errors, no duplicate listeners.

### Test-harness corrections only
Initial analytics unit failures were stub/expectation errors (two different `×N` HTML formats, a tip index that had no `relatedIds`, and numeric `textContent`), corrected in the new test file only — no source or behavior change.

---

## H. Checkpoint 4 — export subsystem extraction (2026-12-08)

### Boundary and API
Fourth focused extraction: `js/export.js` exports `createExport(ctx)` → `{ getExportRef, stopExportAnimation, openExportModal, closeExportModal, runExportAnimation, drawExportSheet, getJsPDF, downloadLayoutPdf, downloadQuotePdf }`. Logic was moved verbatim; only app state, DOM lookups, canvas, jsPDF accessor, RAF, focus helpers, translation-free formatting callbacks and cost breakdown were injected.

Injected `ctx` (14 dependencies): `getState`, `getTemplates`, `getCatalog`, `getElement`, `createElement`, `getCanvas`, `getContext`, `getJsPDFLib`, `openOverlayFocus`, `closeOverlayFocus`, `showToast`, `computeCostBreakdown`, `requestAnimationFrame`, `cancelAnimationFrame`. No imports from `app.js`, no module-level DOM access, no circular imports, no new event listeners or RAF loops.

**Moved:** session export reference (`getExportRef`), the single export-sheet animation handle/RAF loop (`runExportAnimation`, `stopExportAnimation`, `drawExportSheet`), modal open/close logic, `getJsPDF`, and the two PDF click handlers (layout sheet + quote).

**Retained in `app.js`:** `exportModal`/`exportCanvas`/`exportCtx` element ownership; all five event bindings (`exportBtn`, `closeExport`, `closeExport2`, `downloadPdf`, `exportCostBtn`) plus project-file listeners; keyboard Escape handling; HTML/PDF report actions already owned by `js/workspace.js`/`js/report.js`. The retained `__zkr`/`ws.ctx` call sites now reference the destructured module functions unchanged.

### Lifecycle preserved
One RAF handle (`exportAnimFrame`) owned only by the module; `runExportAnimation()` stops any previous loop before starting, `openExportModal()` stops then restarts, `closeExportModal()` stops and closes focus, and the loop clears its handle when progress reaches 1. No canvas/DOM resources are created or disposed by the module. PDF generation still reads `window.jspdf?.jsPDF` at click time (injected lazy accessor), so browser tests that replace the library still behave identically.

### Regression found and fixed during verification
The first generated module declared `_exportRef` twice and referenced `exportModal` (owned by `app.js`) without an accessor, producing a startup `SyntaxError` and no `window.__zkr`. Both were corrected inside `js/export.js` (single declaration, injected `getElement('exportModal')`). Browser smoke then reported `__zkr: true` and 25 catalog cards with no page errors.

A second regression appeared in the first full browser run: the removal of the old download block had also deleted the `downloadPdf` and `exportCostBtn` click listeners (`tests/browser/app.test.js` PDF test failed: toast unchanged). Restored both listeners in `app.js` immediately after the export modal bindings, pointing to the destructured `downloadLayoutPdf`/`downloadQuotePdf`. The focused browser test (`--test-name-pattern="PDF export entry points"`) then passed 1/1; the full suite is being rerun. No tests were weakened or deleted.

### Files changed in checkpoint 4
- Created: `js/export.js` (423 lines), `tests/unit/export.test.js` (7 tests).
- Modified: `js/app.js` (**5,485 → 5,107 lines; −378**; cumulative 6,172 → 5,107), `OPENCODE_P3_1_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- Traffic Fix files were not edited.

### Verification in checkpoint 4
- `npm run check:syntax`: **77 files, 0 failed**.
- `npm run test:unit`: **92/92 passed**, 0 failed (84 before; 7 new export tests: API/injection, reference stability per template, modal RAF ownership, animation completion/step marking, empty/furnished sheet drawing, layout PDF delegation and modal close, quote PDF empty/valid paths, jsPDF error handling). Includes all traffic tests.
- `git diff --check`: exit 0.
- Browser smoke: `window.__zkr` present, 25 catalog cards, no page errors.
- Full sequential browser suite: first post-extraction run **72/73** (408.2 s) with only the PDF entry-point test failing because the two click listeners were missing; after restoring them the focused test passed 1/1 and the final full rerun passed **73/73**, 0 failed, 0 skipped, 407.4 s. Includes export animation ownership, PDF entry points, project save/load, traffic/city agents, furniture/GLB, egress, snapping, PBR/HDRI, mobile and a11y. No page errors, no duplicate listeners.

### Test-harness corrections only
The one initial export unit failure was a wrong quantity-format expectation in the new test (PDF writes `'2'`, not `'×2'`); corrected in the test only.

---

## I. Checkpoint 5 — pure city-geometry helper extraction (2026-12-08)

### Audit decision
`js/city-agents.js` is already a pure geometry/data layer (no Three.js, DOM, timers, listeners or mutable module state), so a real boundary existed. Six self-contained computational helpers were extracted; **traffic definitions and behavior were not touched**: `CITY_ROADS`, `PRIMARY_ARTERIAL_ROADS`, `ATELIER_BYPASS_ROADS`, `ATELIER_JUNCTIONS`, all `ROUTES`, `AGENT_COUNTS`, frozen zone constants, speed/phase functions and the `route` builder remain exactly as verified by the Traffic Fix. `js/app.js` was not modified in this checkpoint.

### New module and boundary
Created `js/city-geometry.js` (80 lines) with named exports only: `inBox`, `segmentIntersectsBox`, `boxesOverlap`, `footprintExtents`, `segmentIntersectsFootprintBox`, `routePointAt`. No imports, no constants, no default arguments referring to module data — every input (including vehicle dimensions) is passed explicitly. All functions are deterministic, mutate only the caller-provided `out` object in `routePointAt`, and can be tested without constructing the scene.

In `js/city-agents.js` (263 → 207 lines, −56) the primitive definitions were replaced by a single import; `segmentIntersectsBox` and `routePointAt` are re-exported so existing callers (`app.js`, unit tests) keep their imports. `segmentFootprintExtents` and `segmentIntersectsFootprint` remain as thin one-line wrappers that supply the existing `VEHICLE_DIMS` default before delegating to the pure module, preserving their public signatures and behavior. No circular imports (city-geometry imports nothing); no new dependencies or build step.

### Why traffic behavior cannot change
Numerical behavior was copied verbatim, including the `1e-9` Liang–Barsky epsilon, inclusive boundary comparisons, `|| 1` zero-length fallback, and phase wrapping. All route/road coordinates and margins remain in `city-agents.js`; the new module only computes on values it is given. Existing connectivity/footprint regression tests still import from `city-agents.js` and pass unchanged.

### Tests added
Created `tests/unit/city-geometry.test.js` (6 tests, 97 lines): inclusive box edges and margins, exact crossings/tangential contact/corner chords/zero-length segments, AABB overlap contact, axis and diagonal footprint extents with custom dimensions, footprint-expanded segment intersection with margin, and deterministic/wrapping/invalid-phase `routePointAt` writing into a reused output object. Initial failures were two incorrect expectations in the new tests (a crossing segment with an outside endpoint still intersects; expansion uses half-extents) — corrected in tests only.

### Verification in checkpoint 5
- `npm run check:syntax`: **79 files, 0 failed**.
- `npm run test:unit`: **98/98 passed**, 0 failed (92 before; 6 new). Includes all traffic connectivity/collision regression tests.
- `git diff --check`: exit 0.
- Full sequential browser suite (`node --test --test-concurrency=1 "tests/browser/*.test.js"`): **73/73 passed**, 0 failed, 0 skipped, **408.3 s**. Includes all extended traffic/city-agent connectivity tests (bypass junctions, continuous closed routes, protected-zone and swept-envelope guards), export/PDF, project save/load, furniture/GLB, egress, snapping, PBR/HDRI, mobile and a11y. No page errors; direct smoke confirmed `window.__zkr` and 25 catalog cards.

### Remaining risk / exact next step
`js/city.js` remains the largest extraction candidate and is still deliberately deferred: it involves `districtsBuilt`, the city entity registry, DOM updates and disposal ownership. No sixth extraction was started. Next action requires separate authorization; if authorized, audit `js/app.js` city section into a pure data/geometry slice first rather than moving scene construction wholesale.

---

## J. Checkpoint 6 / 7 — city texture extraction (2026-12-08)

### Read-only audit (Checkpoint 6)
The requested `js/city.js` does not exist; the city subsystem lives in `js/app.js`. A read-only audit of the actual city code ranked procedural texture helpers as the safest remaining boundary (no listeners, registries, scene ownership, or `districtsBuilt` coupling). Findings were delivered in the final report only — no documentation was edited at that checkpoint.

### Checkpoint 7 implementation
Created `js/city-textures.js` (80 lines) exporting `createCityTextures(ctx)` → `{ makeSurfaceNoiseTexture, makeWindowTexture }`. Injected dependencies: `THREE`, `createElement` (canvas factory), `drawFacadeBase` (pure canvas painter from `city-visuals.js`). No module-level DOM access, listeners, state or circular imports. `js/app.js` (5,107 → 5,048 lines; −59) imports the factory, injects `document.createElement`, and keeps all four surface-texture call sites plus the single window-texture call site unchanged.

### Visual/behavior preservation review
The extracted source block is **byte-identical** to the pre-extraction implementation after the single mechanical `document.createElement(` → `createElement(` substitution (3,455 characters matched exactly against `git show HEAD:js/app.js`). Verified: 7 `Math.random()` call sites preserved (5 per surface speckle, 2 per window cell), canvas sizes 256²/64×96, numeric colour formatting, alpha strings via `toFixed(3)`, `THREE.CanvasTexture` construction, `RepeatWrapping`, and the `{ map, emissiveMap }` return shape. No duplicate helper definitions remain in `app.js`; initialization order unchanged (helpers constructed before first texture call).

### Tests added
Created `tests/unit/city-textures.test.js` (6 tests): API/injection, surface-noise canvas size/colour/drawing/random order/wrapping, default 256px + 900 speckles, window 64×96 dual canvases + `drawFacadeBase` delegation + emissive map, lit-cell random ordering, and clear failure on missing dependencies. Initial failures were stub/expectation errors only (final `fillStyle` evolves during drawing; `fillRect` count; branch colour), corrected in the test file only.

### Verification
- `npm run check:syntax`: **81 files, 0 failed**.
- `npm run test:unit`: **104/104 passed**, 0 failed (98 before; 6 new).
- `git diff --check`: exit 0.
- Browser smoke: `window.__zkr` present, 25 catalog cards, no page errors.
- Full sequential browser suite (`node --test --test-concurrency=1 "tests/browser/*.test.js"`): **73/73 passed**, 0 failed, 0 skipped, **411.2 s**. Includes city-building/material visuals, PBR/HDRI, city agents/traffic, export/PDF, project I/O, egress, snapping, mobile and a11y. No page errors; smoke confirmed `window.__zkr` and 25 catalog cards.

### Known limitation
`Math.random()` is intentionally preserved, so textures are not seed-reproducible across reloads — identical to pre-extraction behavior. Do not "improve" this without a separate visual-change approval.

---

## K. Final integration & release-readiness pass (2026-12-08)

### Baseline (re-verified before changes; see `git log` for post-commit finalization hashes)
Branch `main`; HEAD `5b07a10f48008c542061f39f2cd53e70b9ba9c9b`; `origin/main` `5decc413…` (P2-3 commit unpushed). Working tree contained the five tracked modifications (roadmap, `js/app.js`, three Traffic Fix files) and 13 untracked entries (protected migration handoff, three traffic docs, this handoff, six P3-1 modules, five unit-test files). Nothing staged. `git diff --check` exit 0.

### What changed in this pass
Documentation only: `ZKR_ATELIER_COMPLETE_ROADMAP.md` (header/HEAD, executive summary, §3.2 statuses incl. the false "P2-3 not implemented" claim, remaining totals, NEW-1…NEW-4, §5 numbering note, §6–§7 critical path, §9 risks, §10–§11 counts/flags) and this handoff. **No source, test, traffic, or module file was modified.** README was intentionally not edited (remaining stale lines are recorded as P5-1 work).

### P3-1 final audit (read-only)
- All six modules expose the expected APIs; every injected key is supplied at its factory call; no module imports `app.js`; no circular imports; no duplicate extracted implementations remain in `app.js`. **PASS.**
- Listener ownership: five export + three project-file listeners in `app.js`; seven dedicated city listeners remain app-owned; only `analytics.js` adds listeners, on freshly rendered cards. **PASS.**
- RAF/disposal: one export animation handle owned by `js/export.js`; city agents and city visuals disposed on `beforeunload`; per-item furniture disposal stays in `app.js`. **PASS.**
- Initialization order: texture helpers → building factory; furniture kit after shared helpers/city bench; analytics before `updateStats`; project I/O after `applyProjectDocument`; export after canvas handles; workspace and main loop last. **PASS.**
- Info/limitations (not regressions): `report.js:60` repeats delivery/contingency rates as report metadata (P3-4 shared constants); four destructured export helpers are unused locally in `app.js`; city window/ground textures are page-lifetime and not disposed by `disposeCityVisuals()`. No further city extraction recommended — remaining code is coupled to `districtsBuilt`, entity registry, scene/DOM ownership and disposal.

### Verification executed in this pass
- `npm run check:syntax` → **81 files, 0 failed**.
- `npm run test:unit` → **104/104 passed**, 0 failed.
- `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **73/73 passed**, 0 failed, 0 skipped, **415.7 s**.
- `git diff --check` → exit 0.
- Smoke/perf probe (headless Chromium/SwiftShader on the target HP EliteBook 845 G8, Ryzen 5 PRO 5650U, 16 GB): `__zkr` ready in ~9.85 s; 25 catalog cards; initial 398 geometries / 38 textures; median frame ~16.7 ms, p95 16.9–33.4 ms across `low`/`medium`/`high`/`ultra`; agent counts 0/0, 6/8, 10/14, 14/20 respectively; mobile 390×844 showed 25 cards, zero horizontal overflow, palette and city toggle present. The only console error was `ERR_FAILED` from deliberately aborted Google Fonts requests, not an application error. These are **headless** numbers, not physical-GPU FPS; no rigorous DPR>1 benchmark was run.

### Release readiness / known blockers
- Verified locally, **not deployed**; no push performed. Local HEAD is one commit ahead of `origin/main`.
- Remaining genuine work: user authorization to stage/commit the P2-3 commit plus uncommitted P3-1/Traffic Fix work and decide push/deployment; P3-2–P3-5; P5-1 README truth pass (three stale lines); P5-2–P5-6; optional branch-only P4 experiments; NEW-2 Batch 3 record; NEW-3 cleanup with authorization.
- Exact next step: obtain authorization for a commit (explicit paths only) and a decision on `js/city.js` scope closure; then continue with P3-2 typed core modules or P5-1 documentation truth, whichever is prioritized.
- Commands to continue: `git status --short`, `npm run check:syntax`, `npm run test:unit`, `node --test --test-concurrency=1 "tests/browser/*.test.js"`, `git diff --check`.
