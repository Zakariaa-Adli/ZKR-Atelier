# ZKR Atelier — OpenCode Handoff (Roadmap Reconciliation, final state)

> **Current continuation (2026-12-08):** use `OPENCODE_P3_1_HANDOFF.md` §K for the verified release-readiness state, exact Git hashes, test results and next step. This document below is retained as historical context; its HEAD/status lines are not current.

**Date:** 2026-12-06
**Project path:** `C:\Users\admin\Documents\zkr-atelier`
**Repository:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live demo:** https://zkr-atelier.vercel.app
**Branch:** `main`
**HEAD:** `c54ac2e95c2c432761d8798306a6b54052b77cc9` — `Fix vehicle routing clearance around Atelier` (pushed to `origin/main`)
**Parent:** `ffcada6951e8294f4cec2bcbf66b029c73a0b33b`
**Commit status:** All batches through P2-7 and the first vehicle-routing correction are committed and pushed. **A definitive Atelier city-layout redesign is implemented but uncommitted**. Working tree: `M AI_WORK_LOG.md`, `M OPENCODE_HANDOFF.md`, `M ZKR_ATELIER_COMPLETE_ROADMAP.md`, `M js/app.js`, `M js/city-agents.js`, `M tests/unit/city-agents.test.js`, `M tests/browser/city-agents.test.js`; `OPENCODE_MIGRATION_HANDOFF.md` remains untracked and preserved. Nothing is staged. The redesign was not pushed.

The authoritative roadmap is `ZKR_ATELIER_COMPLETE_ROADMAP.md` at repository root. This handoff summarises current state and the **exact next batch**; read both before acting.

---

## A. Current Git state (verified this session)

- `git branch --show-current` → `main`
- `git rev-parse HEAD` → `c54ac2e95c2c432761d8798306a6b54052b77cc9`
- `git rev-parse HEAD^` → `ffcada6951e8294f4cec2bcbf66b029c73a0b33b`
- `git status --short` → Atelier layout redesign modifications listed in header (exact list verified in final status)
- Recent history:
  - `c54ac2e` Fix vehicle routing clearance around Atelier (pushed)
  - `ffcada6` Complete P2-7 accessibility improvements (pushed)
  - `cc8aeb5` Complete P2-1 traffic and pedestrian agents (pushed)
  - `4598f36` Complete P2-6 mobile control parity (pushed)
  - `49282d4` Complete P2-2 snapping and P2-4 project persistence (pushed)
  - `c3784ff` Implement accessible persistent first-run onboarding
  - `3735f76` Complete P1-R1 metadata and documentation corrections
  - `08b747d` Complete Phase 1 Batch 4 visual polish and lifecycle hardening
  - `e7ad5fd` Stabilize browser CI with sequential test execution
  - `67acf6c` Complete Phase 1 Batch 3: GLB furniture pilot
  - `a3c976f` Complete Phase 1 Batch 2: PBR material pilot
  - `7a86da0` Complete Phase 1 Batch 1: HDRI and image-based lighting
  - `8481e13` Complete Phase 0: stability, testing, CI and accessibility
- **The untracked `OPENCODE_MIGRATION_HANDOFF.md` is a historical migration artifact. Do not stage, delete or modify it without explicit authorization.**
- **Integration commits `49282d4`, `4598f36`, `cc8aeb5`, `ffcada6` and `c54ac2e` were pushed normally to `origin/main`; the definitive Atelier layout redesign was not pushed. No force push, reset, clean, stash, checkout, rebase or config change occurred.**

Environment (historical, preserved): HP EliteBook 845 G8, AMD Ryzen 5 PRO 5650U, 16 GB RAM, AMD Radeon(TM) Graphics (driver 31.0.21924.61); Windows; Node v24.21.0; npm 11.19.0; Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`.

---

## B. Completed work — do not redo

### Phase 0 — Foundation (commit `8481e13`)
Six batches (0–5): truthful docs/QA history, XSS-safe presentation name (`textContent`), 120 m² area from `ROOM_W * ROOM_D`, rotation through `rotationValidation`, cancellable RAF ownership, guarded `window.jspdf?.jsPDF`, all qualifying wall gaps reported (`js/spatial-analysis.js:273-285`), fee-inclusive cost delta (`js/cost-delta.js:24-28`), testing foundation, CI workflow, accessibility basics (skip links, main landmark, keyboard drafter, help-modal focus trap, `aria-pressed`). Review: `docs/PHASE_0_FINAL_REVIEW.md`.

### Phase 1 — Visual & 3D quality
- **Batch 1 — HDRI/IBL** (`7a86da0`): Poly Haven `studio_small_08` 1K HDR, vendored `RGBELoader`, `PMREMGenerator`, deferred load, subtle `envMapIntensity`/exposure trim, quality gating, fallback, source texture disposal. Files: `js/environment.js`, `assets/hdri/`, `tests/browser/environment.test.js`.
- **Batch 2 — PBR materials** (`a3c976f`): stone (`floor_tiles_02`) and wood (`oak_veneer_01`) 1K map sets, `applyPbr`, `userData.pbrKind`, sRGB colour maps, quality detach/restore, flat fallback, `tests/browser/pbr.test.js`.
- **Batch 3 — GLB furniture** (`67acf6c`): Kenney CC0 `chair.glb` + `table.glb`, `js/glb.js` caching/cloning, fixed catalog footprints, procedural fallback, low/high switching, `tests/browser/glb.test.js`.
- **CI stabilization** (`e7ad5fd`): sequential browser tests (`--test-concurrency=1`) in `.github/workflows/ci.yml`.
- **Batch 4 — Visual polish & lifecycle hardening** (`08b747d`):
  - GTAO (`ultra` only, mutually exclusive with SSAO) and SMAA (`high`/`ultra`) after `OutputPass`; vendored r160 passes/shaders; `composer.setPixelRatio()` in `setQuality()`; resize via `composer.setSize()`.
  - Procedural facade families (`stone/brick/plaster/timber`) cached by family/colour/seed bucket; 36 trees as 3 `InstancedMesh` objects in `js/city-visuals.js`.
  - `js/asset-manifest.js`: thin loader coordinator with dedupe, status reporting, disposal-generation invalidation; excludes `disabled-low`/`loading`/`pending` from `loaded`.
  - Lifecycle fixes: PBR maps cached across tier changes (dispose only in `dispose()`), `loadGeneration` stale-callback guard, bus listeners unsubscribed (`environment.js`, `pbr.js`), `disposePlacedMesh()`/`glb.js` guards for `pbrKind` and `sharedGlb`, full pass/composer disposal on `beforeunload` (including GTAO materials omitted by upstream r160).
  - City lifecycle contract: `districtsBuilt` single-build guard; `disposeGreenery()` detaches the group before disposing owned resources; `buildInstancedGreenery()` replaces prior greenery; `disposeCityVisuals()` is idempotent and leaves cached facade materials intact on greenery replacement.
  - Tests: `tests/browser/ao-lifecycle.test.js` (3), `tests/browser/city-visuals.test.js` (4), `tests/unit/asset-manifest.test.js` (5). Benchmark methodology documented below.

**Independent audit status at `08b747d`: `READY WITH DOCUMENTED MINOR RISKS`.** Both prior minor findings (city lifecycle contract, benchmark documentation) were resolved before commit.

---

## C. Current project architecture and constraints

- Vanilla JavaScript ES modules, no build step; static Vercel deployment; Three.js r160 vendored via import map (`three`, `three/addons/` in `app.html`).
- Entry points: `index.html` (landing + inline simplified 2D drafter) and `app.html` (3D workspace). `js/app.js` remains the orchestration monolith (~5,688 lines).
- Modules: `bus.js`, `ws.js`, `workspace.js`, `spatial-analysis.js`, `inspector.js`, `measure.js`, `modes.js`, `report.js`, `cost-delta.js`, `command-palette.js`, `spatial-overlay.js`, `ui-enhancements.js`, plus Phase 1 modules `environment.js`, `pbr.js`, `glb.js`, `city-visuals.js`, `asset-manifest.js`.
- Event flow: `app.js` owns mutable state, emits `layout`/`itemchange`/`baseline`/etc. on `bus.js`; `workspace.js` supplies a `ctx` bridge to feature modules.
- Composer order: RenderPass → SSAO (`medium`/`high`) or GTAO (`ultra`) → Outline → Bloom → OutputPass → SMAA (`high`/`ultra`). `low` disables AO/Bloom/SMAA.
- Quality tiers: `ultra` DPR≤2/2048 shadow/GTAO+Bloom+SMAA; `high` DPR≤2/1536/SSAO+Bloom+SMAA; `medium` DPR≤1.5/1024/SSAO; `low` DPR≤1/512/no composer FX, HDRI/PBR/GLB detached. Adaptative downgrade remains.
- **Resource ownership rules (never violate):** `pbr.js` owns its 8 1K textures and disposes them only in `dispose()`; `glb.js` owns cached GLB templates; `environment.js` owns the PMREM texture and unsubscribes bus listeners in `dispose()`; `city-visuals.js` owns facade textures/materials and greenery geometry/materials; per-item disposal skips `userData.sharedGlb` and never disposes `m.map` when `m.userData?.pbrKind` is set.
- **Preserve:** vanilla Three.js r160, import-map/vendor strategy, quality tiers, mineral/terracotta identity, editing reliability, current workflows (placement/drag/rotate/undo/redo/templates/export/persistence). No framework rewrite, bundler, WebGPU main path or new runtime dependencies.

### Historical technical decisions (retain)
1. **GTAO vs SSAO:** SSAO remains primary on `medium`/`high`; GTAO is `ultra`-only and never simultaneous. Visual delta is subtle; do not expand GTAO without new evidence. r160 `GTAOPass.dispose()` omits `gtaoMaterial`/`blendMaterial`, so `app.js` disposes them explicitly.
2. **Lazy manifest:** coordination registry over existing loaders, not a second loader/build step. Default assets still initiate deferred loading (`rAF + 250ms`) when quality is not `low`.
3. **PBR leak root cause:** disposing maps on `low` caused Three.js r160 `WebGLShadowMap`/`MeshDepthMaterial` to re-upload a disposed map as an orphan texture. Maps are now cached across tier changes; only `dispose()` releases them.
4. **City lifecycle:** districts built once per session; greenery detach-before-dispose; replacement must not dispose shared facade materials or PBR resources.

---

## D. Tests and verification (executed at `08b747d`, not previous results)

| Command | Exit | Result |
|---|---:|---|
| `npm run check:syntax` | 0 | 57 files, 0 failed |
| `npm run test:unit` | 0 | 24 passed, 0 failed |
| `node --test --test-concurrency=1 "tests/browser/*.test.js"` | 0 | 38 passed, 0 failed, 0 cancelled, 0 skipped (~184 s) |
| `git diff --cached --check` | 0 | clean (whitespace-only fixes to two vendored shader files were applied before committing) |

P1-R1 verification (committed at `3735f76`): syntax 57/57, unit 24/24, browser 38/38 (sequential), `git diff --check` exit 0, metadata uniqueness/canonical/asset-path validation PASS, local HTTP 200 for `/`, `/app.html`, `/public/logo/optimized/zkr-88.webp`, `/public/logo/optimized/zkr-88.jpg` and `/new_app_workspace.png`. No tests were added or weakened.

P2-5 verification (committed at `c3784ff`): `npm run check:syntax` 57/57 (exit 0); `npm run test:unit` 24/24 (exit 0); `node --test --test-concurrency=1 "tests/browser/*.test.js"` **42 passed, 0 failed** (~196 s, exit 0); focused welcome tests 4/4; `git diff --check` exit 0. Four new browser tests cover dialog semantics, initial focus, Tab/Shift+Tab trapping including outside-focus recovery, Escape dismissal, focus restore, persistence across reload, saved-project integrity, storage-unavailable fallback, and short/narrow viewport + reduced motion.

P2-2 verification in the working tree: `npm run check:syntax` **58 files, 0 failed** (exit 0); `npm run test:unit` **29 passed, 0 failed** (exit 0); `node --test --test-concurrency=1 "tests/browser/*.test.js"` **47 passed, 0 failed, 0 cancelled, 0 skipped** (~229 s, exit 0); focused snapping tests **5/5** (exit 0); `git diff --check` exit 0. New coverage: grid math/idempotence, all four walls, threshold/corner tie-breaking, rotated footprints, over-wide items, snapping toggle, pointer preview/final agreement, numeric edits, drag moves, and invalid-overlay rejection. All pre-existing suites remain green.

P2-2/P2-4 integration verification (committed/pushed at `49282d4`): syntax 61/61, unit 37/37, focused snapping 5/5, focused project-file 4/4, full browser 51/51, `git diff --check` exit 0. Grid visual spot check at 1440×900 and 390×844 showed the 0.25 m grid visible and contained with no page overflow.

P2-6 verification (committed/pushed at `4598f36`): syntax 62/62, unit 37/37, focused mobile 7/7, full browser 58/58, `git diff --check` exit 0. Palette screenshots at 390×844 and 375×812 were inspected: panel fits, labels readable, current tier marked, zero horizontal overflow.

P2-1 verification after independent audit/hardening: `npm run check:syntax` **65 files, 0 failed** (exit 0); `npm run test:unit` **44 passed, 0 failed** (exit 0); focused `node --test --test-concurrency=1 tests/browser/city-agents.test.js` **4 passed, 0 failed** (exit 0); full `node --test --test-concurrency=1 "tests/browser/*.test.js"` **62 passed, 0 failed, 0 cancelled, 0 skipped** (~288 s, exit 0); `git diff --check` exit 0. Audit fixes: exact Liang–Barsky segment/expanded-rectangle exclusion replaced 0.5 m sampling; pedestrian routes moved to real park cross paths and west sidewalk; indexed/invalid-safe `routePointAt()`; eased orientation at turnarounds. Screenshots inspected at 1440×900 (normal, wide, street close-up, park paths, Atelier surroundings) and 390×844 / 375×812 (normal). Benchmark with `renderer.info.autoReset=false` and fixed time/camera: high agents-on/off both median 60.2 FPS (vsync-capped), median 16.7 ms / p95 16.8 ms; ~1448 vs ~1444 calls/frame and ~47,027 vs ~46,115 tris/frame. Performance evidence remains PARTIAL (headless SwiftShader, no physical-GPU benchmark).

P2-7 verification (committed/pushed at `ffcada6`): `npm ci` (0 vulnerabilities); syntax 66/66; unit 44/44; focused accessibility 6/6; focused project-file 4/4; full browser 68/68; `git diff --check` exit 0. `gh` authenticated: latest remote CI for `cc8aeb5` was success; earlier `49282d4` failure was a slow-runner Playwright click timeout, hardened without weakening assertions. No full WCAG certification or screen-reader session was performed.

Definitive Atelier layout redesign in the working tree (uncommitted): the real conflict was the straight west secondary road at z=27 immediately south of the parcel while the building entrance/datum faced north. Replaced that road with a continuous five-segment bypass (west approach, west link, north bypass at z44, east link, east approach), moved the walk to the north entrance (-21.5, 39.6; 1.25 × 3.4), and replaced the vehicle route with a two-lane loop on the bypass. Atelier position/parcel unchanged. Added shared `CITY_ROADS`, `ATELIER_BYPASS_ROADS`, `roadsIntersectProtectedZone()` and `vehicleRouteOnRoads()`; unit tests verify roads clear the building/parcel and vehicle footprints stay on rendered roads. Validation: syntax 66/66, unit 46/46, focused city-agents 4/4, full browser 68/68, `git diff --check` clean. Screenshots at 1440×900 / 390×844 / 375×812 (full city, top-down at two phases, close-up) show roads wrapping around the Atelier with no road/vehicle inside the protected pocket. P2-3 remains separate. Final independent audit sampled 2,520 rendered vehicle instances and found 39 off-road corner swings during eased turns; added four shared 6 × 6 m junction pads (`ATELIER_JUNCTIONS`) rendered below the road planes to widen those corners. Re-sampled: 0 protected hits, 0 off-road corners, min building clearance 4.34 m. Unit/browser tests assert four junctions; visual re-inspection at desktop/mobile confirms pads blend with roads.

Current test files: `tests/unit/` — `asset-manifest.test.js`, `city-agents.test.js`, `cost-delta.test.js`, `modes-xss.test.js`, `project-file.test.js`, `spatial-analysis.test.js`; `tests/browser/` — `accessibility.test.js`, `ao-lifecycle.test.js`, `app.test.js`, `city-agents.test.js`, `city-visuals.test.js`, `environment.test.js`, `glb.test.js`, `mobile-controls.test.js`, `pbr.test.js`, `project-file.test.js`, `snapping.test.js`. `npm test` runs **unit tests only**; the full suite is unit + sequential browser.

CI workflow `.github/workflows/ci.yml` runs syntax, unit and sequential browser tests on push/PR to `main` and manual dispatch (Node 24, `npm ci`). Latest observed run for `cc8aeb5` is **success** (all steps success); historical `49282d4` failure was a slow-runner Playwright click timeout and has been hardened.

---

## E. Remaining phases and batches (summary; full specs in `ZKR_ATELIER_COMPLETE_ROADMAP.md`)

| Phase | Remaining batches (execution IDs) |
|---|---|
| 1 residual | `P1-R1` Metadata/favicon/OG (original unbatched Phase 1 row — committed at `3735f76`) |
| 2 | `P2-1` traffic/pedestrians (committed at `cc8aeb5`) · `P2-2` grid/wall snapping (committed at `49282d4`) · `P2-3` measured egress · `P2-4` project save/load JSON (committed at `49282d4`) · `P2-5` guided first-run (committed at `c3784ff`) · `P2-6` mobile control parity (committed at `4598f36`) · `P2-7` accessibility completion (implemented, uncommitted) |
| 3 | `P3-1` shared constants · `P3-2` type pure modules · `P3-3` typed `ctx` · `P3-4` extract `city.js`/`furniture.js`/`analytics.js`/`export.js` · `P3-5` ESLint+Prettier+ADRs |
| 4 | `P4-1` custom shader · `P4-2` WebGPU/TSL branch experiment · `P4-3` multi-floor · `P4-4` AI-assisted placement (defer) |
| 5 | `P5-1` portfolio README · `P5-2` architecture diagram/ADRs · `P5-3` demo video · `P5-4` performance methodology · `P5-5` `ATTRIBUTION.md` · `P5-6` issue/PR workflow |

**Counts:** 2 phases and 10 batches complete; 23 original-plan execution items remain across 4 full phases plus the Phase 1 residual item.

**[NEW RECOMMENDATIONS] (not original master-plan rows, labelled in the roadmap):** `NEW-1` README truth correction (urgent); `NEW-2` Batch 4 record in `docs/PHASE_1_VISUAL_ROADMAP.md`; `NEW-3` archive/remove 9 unused root PNGs (authorization required); `NEW-4` verify CI on GitHub after authorized push.

---

## F. P1-R1, P2-5, P2-2, P2-4, P2-6, P2-1 COMMITTED/PUSHED; P2-7 COMPLETE (uncommitted) — NEXT EXACT BATCH: `P2-3` Measured egress paths

**P2-7 implemented (uncommitted):**
- `js/app.js`: dropdowns now support Arrow/Home/End/Escape/Tab, `aria-controls`, focus restoration, and a guard preventing option keypresses from being re-handled by parent triggers; `tick()` freezes JS day/night cycling under `prefers-reduced-motion`.
- `app.html`: cost panel is a labelled modal `role="dialog"`; template/language/quality triggers have explicit `aria-label`s.
- `css/workspace.css`: smallest text labels raised to 10px and darkened to an AA-friendly token; RTL dropdown metadata and mobile quality anchoring mirrored.
- `tests/browser/accessibility.test.js` (new, 6 tests): dialog semantics, dropdown keyboard/focus, quality selection state, RTL via real menu, reduced motion, label contrast/names.
- `tests/browser/project-file.test.js`: two direct DOM clicks replaced Playwright actionability waits to remove a CI-only flake without weakening assertions.
- Verification: syntax 66/66, unit 44/44, focused accessibility 6/6, focused project-file 4/4, full browser 68/68, `git diff --check` clean. Screenshots inspected at 1440×900 (normal, dropdown, cost panel, RTL), 390×844 and 375×812 (normal), 390×844 palette. Latest remote CI for `cc8aeb5` is green; no full WCAG certification or screen-reader session performed.

**Next batch — `P2-3` Measured egress paths:** derive occupancy-grid routes and distance-to-exit from geometry, replacing illustrative fixed curves; depends on the P2-2 grid model.
- Verification: unit tests on known layouts, browser overlay/report assertions, `git diff --check`; keep advisory compliance wording.
- Then: Phase 3 extraction after those stabilise.

---

## G. Known risks and limitations

- `js/app.js` monolith (~5,688 lines) — highest technical debt; Phase 3 addresses it incrementally.
- README contradictions (NEW-1) corrected in P1-R1; remaining limitations are now stated accurately in README.
- No `ATTRIBUTION.md` (P5-5); asset provenance currently lives in `assets/*/README.md`.
- Favicon/OG/canonical/theme-color are present on both entry pages; since commit `4cd2c3a` the favicon family is the refined ZKR asset set (`zkr-favicon.svg`, `favicon-32.png`, `favicon.ico`, `apple-touch-icon.png`) with the `zkr-badge.svg` / `zkr-mark.svg` branding. The old `zkr-88` assets were removed and are no longer referenced.
- PBR retains 8 1K textures in memory on `low` tier by design (detached, not disposed); monitor heavy tier toggling.
- Historical HP EliteBook numbers are ~2 s smoke windows at DPR 1; **DPR 1.25/1.5 is unmeasured and must not be extrapolated**.
- CI execution on GitHub unverified; locally verified only.
- No lint/format/coverage; no Firefox/Safari/physical-device matrix; no full WCAG audit.
- Welcome onboarding (P2-5), snapping (P2-2) and project files (P2-4) are committed/pushed; P2-6 mobile palette controls are implemented but uncommitted. Egress paths remain illustrative until P2-3.
- Mobile quality/postFX access is via the command palette; the desktop icon rail remains the primary control surface. Adaptive downgrade can still lower a tier at runtime by design.
- Wall snap threshold is 0.5 m (two grid cells) — a deliberate product choice, not a measured ergonomic result; pixel-space projection in browser tests quantises raw pointer coordinates slightly, so assertions use grid-alignment invariants.
- Project files (P2-4) use schema v1 with an empty migrations map: no historical exports exist, so only migration structure/current-version behavior is tested. Per-instance procedural material variation is not serialized; localStorage keeps its legacy session shape. DPR > 1 performance remains unmeasured.
- 9 unused root PNGs remain (NEW-3); `.kilo/` is gone.

### Benchmark methodology (preserved from prior handoff)
- **Historical smoke measurements (indicative only):** HP EliteBook 845 G8, Ryzen 5 PRO 5650U, AMD Radeon(TM) Graphics, 1440×900, `deviceScaleFactor: 1`, ~2 s per tier, 1 run. Interior low 55.1 / medium 47.6 / high 43.8 / ultra 44.8 FPS; city low 59.5 / medium 37.7 / high 37.4 / ultra 39.4 FPS. Small tier differences (e.g. high vs ultra) must not be read as proven advantages.
- **Repeatable protocol for future rigorous runs:** record hardware/power/OS/Chrome/driver, viewport and `devicePixelRatio`; fixed scene/camera/postFX; warm up 60–120 frames (or 2–3 s); 3–5 independent windows of 5–10 s per (scene, tier); report median FPS, median and p95 frame time, `renderer.info` calls/triangles/geometries/textures, JS/GPU memory where available.
- **HiDPI limitation:** because high/ultra cap `pixelRatio` at 2 (medium 1.5, low 1), display scaling increases fragment/postprocessing work; no DPR > 1 measurements exist — do not invent or extrapolate them.
- **Template:** append a table with Date | Hardware/Power | DPR | Viewport | Scene | Tier | Runs | Median FPS | Median ms | p95 ms | Calls/f | Tris/f | Geo/Tex | Notes. Never replace historical Section A data.

---

## H. Strict safety instructions for the next agent

1. Read `OPENCODE_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md` and `AI_WORK_LOG.md` first. Inspect actual files before trusting any report.
2. Verify `git branch --show-current`, `git rev-parse HEAD`, `git status --short` before any action. Preserve every modified/untracked file, especially `OPENCODE_MIGRATION_HANDOFF.md`.
3. **Forbidden unless explicitly authorized:** `git push`, `pull`, `reset`, `clean`, `stash`, `checkout`, `rebase`, force operations, `git add .`/`-A`/`--all`, changing Git config, deleting user files, amending/rewriting commits, committing. Use explicit `git add <path>` only when authorized for a named batch.
4. Do not rerun the full browser suite without a concrete reason; do not weaken or delete tests/assertions; do not fabricate test results or benchmark numbers.
5. Implement one small batch at a time with inspection → scope → resource/disposal analysis → tests → syntax/diff validation → docs/handoff update. Never redo Batches 1–4 or Phase 0.
6. Preserve Three.js r160, vanilla architecture, import map, quality tiers and mineral/terracotta identity. No framework, bundler, WebGPU-main, backend or unnecessary dependency.
7. Any commit/push requires explicit user authorization. If authorization is given for a commit, stage only the named paths and verify `git diff --cached --check`, `--stat` and the staged list before committing.

---

*This handoff was updated only as authorized documentation. No source code, tests, assets, package files or workflows were modified; no commit or push was made as part of this reconciliation.*

---

## I. Visual Redesign Pass 2 — Buttons & Controls (implemented, uncommitted)

**Scope:** Pass 2 only, using the Pass 1 token foundation. No Pass 3 toolbar/navigation work, no application logic, engine, tests or configuration changes.

**Files modified in this pass:** `css/main.css`, `css/polish.css`, `css/enhancements.css`, `css/workspace.css`, `app.html`. Documentation updated in `AI_WORK_LOG.md` (Entry 14) and this handoff. Protected `OPENCODE_MIGRATION_HANDOFF.md` untouched.

**Patterns standardised:**
- `.btn`: 32 px min height, 7×12 padding, `--radius-control` (4 px), `--font-ui` 12.5/600, paper surface; hover `--panel-2` + `--ink-3` border; active `--paper-2`; focus 2 px terracotta ring at 2 px offset; disabled opacity .4 + `pointer-events:none`.
- Primary: one terracotta language shared by `.btn-primary` and `.btn-accent` (hover `--accent-hover`, pressed `--accent-active`); exported modal now has exactly one primary (PDF report), with Load JSON and Layout sheet (PDF) demoted to secondary.
- Secondary `.btn`: outlined paper surface. Tertiary `.btn-quiet`: transparent, ink-2 text. Destructive `.tool-btn--danger` / `.context-toolbar-danger`: `--danger` text with a token danger wash on hover — never terracotta.
- Selected: `--accent-wash` plus a 2 px inset terracotta bar for `.btn.active` / `.chip.active`; icon-rail and context-toolbar active keep full terracotta fill because they sit on obsidian surfaces.
- Icon/tool controls: 32 px desktop, 44×44 on ≤640 px; `.icon-rail-btn`, `.tool-btn`, `.btn-icon`, `.topbar-util-btn`, `.panel-toggle`, `#notifBtn`, `.palette-btn`, `.insp-icon-btn`, `.insp-step button`, `.context-toolbar button`, `.swatch`, `.mini-switch` (36×20 with 14 px knob) all use tokens.
- Inputs/dropdowns: inspector fields 32 px with focus-within ring; command-palette search and inspector inputs no longer hide the focus ring; project name (`.nav-selector-value`) regained a visible focus ring.
- Cobalt-era button/chip overrides were deleted rather than covered with extra `!important` layers; stale dark-topbar button colours that caused light-on-light text were removed.

**Accessibility and responsive improvements:** visible keyboard focus verified across skip link, panel toggle, project name, dropdown trigger, view controls and colour input; disabled undo verified with opacity/cursor/pointer-events; restored `.insight-item--clickable:focus-visible` ring; danger hue distinct from brand; 44 px mobile touch targets confirmed at 390×844 with `scrollWidth == clientWidth == 390`; 1366×768 layout unchanged.

**Verification:** `git diff --check` exit 0; `npm run check:syntax` 81 files/0 failed; `npm run check:types` exit 0; `npm run test:unit` 104 passed/0 failed; `node --test --test-concurrency=1 "tests/browser/*.test.js"` **73 passed, 0 failed, 0 cancelled, 0 skipped** (~405 s, exit 0). Earlier intermittent egress/GLB failures from a parallel run did not recur in the sequential run. Computed-style probes and screenshots inspected at 1440×900 (workspace, export modal, cost panel, command palette, inspector, welcome), 1366×768 and 390×844.

**Remaining issues:** segmented controls (`.view-toggle`, `.mode-switch`, `.tr-chip`) and panel-only `.light-preset-btn` intentionally keep their current styling for Pass 3/Pass 4; the mobile canvas dock scrolls horizontally when all eight 44 px tools are visible but the page does not overflow; the runtime brand-colour feature still defaults to `#C85A32` in `js/app.js` (JS intentionally untouched).

**Git state at completion:** branch `main`; HEAD and `origin/main` both `1ec729409a6a78153a8e87c1d8028780e355145d`; nothing staged, committed, pushed or deployed. All pre-existing modifications and untracked files were preserved.

**Next:** await explicit approval before Pass 3 (toolbar and navigation).

---

## J. Visual Redesign Pass 3 — Toolbar & Navigation (implemented, uncommitted)

**Scope:** Pass 3 only. Topbar hierarchy, icon rail, working modes, view switching, workspace/context toolbars, tool grouping and responsive navigation. No Pass 4 panels/inspector work, no JS/HTML/test/config/engine changes.

**Files modified:** `css/main.css`, `css/enhancements.css`, `css/polish.css`, `css/workspace.css`. Documentation updated in `AI_WORK_LOG.md` (Entry 15) and this handoff. Protected historical handoffs untouched.

**Problems found before implementation:** two visually identical solid-terracotta active states in the icon rail (panel navigation vs render-FX toggle); three competing segmented radii with stale dark-theme declarations; 7.5–8.5 px city telemetry labels and ink-filled city active chips; a 2 px canvas dock with a hidden scrollbar and ten 44 px tools (506 px content in 376 px at 390×844); a heavy local context-toolbar shadow instead of the Pass 1 token shadow.

**Design/UX improvements:**
- Breadcrumb strip cleaned at the source: stale dark declarations in `enhancements.css` and early `workspace.css` replaced with paper/hairline tokens; no new `!important` layer.
- `.mode-switch` and `.topbar .view-toggle` unified: `--panel-2` track, 4 px radius, 26 px buttons, hover `--panel`, selected `--accent-wash` + 2 px inset terracotta bar, visible focus rings.
- Icon rail differentiates navigation selection (solid terracotta) from on/off tool toggles (terracotta-tinted background with 1 px accent outline); rail gap on the 4 px token step.
- City navigation controls (`.tr-chip`, `.tr-phase`, `.tr-context-toggle`, `.city-ops button`, `.district-chip`, `.city-stat span`, `.city-kpi span`, `.city-mode-badge`) raised to 10 px labels and the shared selected language; stale cobalt badge colors removed.
- Canvas dock: 6 px radius, hairline border, token ambient shadow, no backdrop blur, thin visible scrollbar, 2 px mobile dividers (scrollWidth 482 px); context toolbar 6 px radius with token elevated shadow; present bar 4 px radius with 32 px desktop / 44 px mobile buttons and focus/disabled states.

**Accessibility and responsive results:** focus rings retained on all changed controls; 44×44 mobile targets confirmed for rail, dock, present bar and panel toggles; city labels now ≥10 px; 390×844 dock scrolls to expose the final tool with zero page-level overflow; present bar fits 6×44 px buttons without scrolling; 1366×768 and 1440×900 layouts unchanged.

**Verification:** `git diff --check` exit 0; `npm run check:syntax` 81 files/0 failed; `npm run check:types` exit 0; `npm run test:unit` 104 passed/0 failed; `node --test --test-concurrency=1 "tests/browser/*.test.js"` **73 passed, 0 failed, 0 cancelled, 0 skipped** (~379 s, exit 0). No tests weakened or modified. Screenshots at 1440×900 (workspace, context toolbar, inspect mode, city, template dropdown), 1366×768, 390×844 (workspace, present, scrolled dock) inspected before and after.

**Remaining issues:** mobile dock intentionally scrolls horizontally (now discoverable via a thin scrollbar); icon-rail tooltips remain hover/focus-only on mobile but every icon button has an `aria-label`; panel-only `.light-preset-btn` and inspector controls are deferred to Pass 4; runtime brand colour still defaults to `#C85A32` in JS.

**Git state at completion:** branch `main`; HEAD and `origin/main` both `1ec729409a6a78153a8e87c1d8028780e355145d`; nothing staged, committed, pushed or deployed. All pre-existing modifications and untracked files preserved.

**Next:** await explicit approval before Pass 4 (panels and inspector).


---

## K. Landing Page Redesign & Implementation (implemented, uncommitted)

**Scope:** Public landing page (`index.html`) only. Internal Atelier (`app.html`, `js/`, `css/`) untouched. No commit, push, or Pass 4 work performed.

**Problems found before implementation:**
- Missing `public/logo/optimized/zkr-88.webp` and `zkr-88.jpg` caused two HTTP 404s on load.
- 4-line mixed-italic hero headline and tall spacing pushed the 3D Atelier viewport below the fold at `1440×900` and `1366×768` (and completely off-screen at `390×844`).
- Inconsistent CTA styling (black in header/hero vs. terracotta in bottom CTA), legacy `#C85A32` in the drafter script, decorative `.live-pulse` glow, `backdrop-filter` blurs, and `loading="lazy"` on Plate 04 folio images.

**Changes in `index.html`:**
- Replaced missing favicon links with an inline SVG data-URI of the ZKR 2×2 architectural mark (0 HTTP 404s).
- Unified primary CTAs (`app.html`) on Pass 2 terracotta (`#B84E28` / `#9E4021` hover / `#7F331A` active, `44px` min-height) and secondary action on `--panel` with `--hairline` border.
- Tightened hero composition so headline, copy, CTAs, 2×2 instrument parameters, and the 3D Atelier viewport frame appear above the fold at `1440×900`, `1366×768`, and `390×844`.
- Removed `.live-pulse` glow, `backdrop-filter` blurs, italic headline emphasis, and `hover:scale` image zooms; switched folio images to `loading="eager"` with paper captions below each frame.
- Preserved `#drafterCanvas` (`tabindex="0"`, `aria-label`), HUD IDs (`#drafterClearanceVal`, `#drafterStatusVal`, `#drafterEgressVal`), and keyboard/drag handlers; updated pinch accent to `#B84E28` and added responsive canvas padding for mobile; added Escape key close + focus restore on `#mobileDrawer`.

**Verification:**
- `npm run check:syntax` (81/81), `npm run check:types` (exit 0), `npm run test:unit` (104/104), `git diff --check` (exit 0).
- Focused browser test `landing drafter canvas is keyboard operable and updates its readout` passed (1/1).
- Playwright checks at `1440×900`, `1366×768`, `390×844`: 0 page errors, 0 HTTP 404s, all images loaded, `overflowX: false` at all viewports, mobile drawer Escape/focus verified, `prefers-reduced-motion` verified, primary CTA → `/app.html` verified with `<canvas>` and 0 errors.

**Skills used / unavailable:**
- Used: `unslop`, `ui-ux-pro-max`.
- Unavailable in this environment: `Make Interfaces Feel Better`, `Vercel Web Design Guidelines`, `Emil Design Engineering`.

**Git state at completion:** `main` @ `1ec729409a6a78153a8e87c1d8028780e355145d` (`origin/main` identical); `index.html`, `AI_WORK_LOG.md`, and `OPENCODE_HANDOFF.md` updated alongside pre-existing uncommitted work; nothing staged, committed, pushed, or deployed.


---

## L. Brand Identity Evolution & Logo Integration Pass (implemented, uncommitted)

**Scope:** Refined the official ZKR monogram (`public/logo/ZKR-Monochrome Black.jpg`) into a complete vector/raster logo and favicon family and integrated it across `index.html` and `app.html`. Original source JPG preserved untouched; `OPENCODE_MIGRATION_HANDOFF.md` untouched; no Pass 4 or commit/push performed.

**Brand Direction & Tokens:**
- **Identity:** Modern architectural instrument — `#FBF9F5` / `#F3EFE6` warm paper, `#141413` obsidian ink, `#E5DFD5` hairlines, `#B84E28` terracotta accent (`#9E4021` hover, `#7F331A` active).
- **Typography:** `Syne` (display/wordmark), `Plus Jakarta Sans` (UI/body), `JetBrains Mono` (annotations/telemetry with `tabular-nums`), with system sans/mono fallbacks.
- **Naming:** Standardized on `ZKR Atelier` across masthead, colophon, topbar, welcome modal, and `<title>` tags.

**Generated Assets (`public/logo/`):**
- `zkr-mark.svg`, `zkr-mark-light.svg`, `zkr-badge.svg`, `zkr-favicon.svg`
- `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png` (180×180), `icon-192.png`, `icon-512.png`, `favicon.ico` (16+32)

**Files Modified:** `index.html`, `app.html`, `css/polish.css` (`.welcome-brand-mark`), `tests/browser/helpers/server.js` (`.svg` and `.ico` MIME types), `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`.

**Verification:**
- `npm run check:syntax` (81/81), `npm run check:types` (exit 0), `npm run test:unit` (104/104), `git diff --check` (exit 0).
- Browser branding check across `index.html` (`1440×900`, `1366×768`, `390×844`) and `app.html` (`1440×900`, `390×844`): 0 page errors, 0 HTTP 404s, `logosLoaded: true`, `overflowX: false`, all 11 `public/logo/*` URLs HTTP 200.
- Full sequential browser suite: **71/73 passed** (2 Playwright 30 s timeouts in `app.test.js` under sustained load); focused `tests/browser/app.test.js` re-run: **16/16 passed** (76.56 s).

---

## M. Runtime Brand Color Consistency — Option C (implemented, uncommitted)

**Scope:** unify the runtime default on `#B84E28` without rewriting saved projects, custom colors, schema or unrelated materials. No Pass 4, commit or push.

**Files:** `js/brand.js` (new), `js/app.js`, `app.html`, `js/project-file.js`, `tests/browser/app.test.js`, `tests/unit/project-file.test.js`, `tests/unit/project-io.test.js`, plus this handoff and `AI_WORK_LOG.md` Entry 18.

**Implementation:** a pure `js/brand.js` exports the canonical default used by runtime state and the project-document fallback. Boot calls the existing `setBrandColor(state.brandColor)` after restore/template initialization, so restored or imported colors remain authoritative. `setBrandColor()` also synchronizes swatch `active`/`aria-pressed` state and recolors all brand-tagged scene meshes and lines; non-plain entrance doors and egress arrows are tagged, with arrows following the brand only on clear routes while warning/blocked paths keep their semantic colors. The interior selection ring initializes from `state.brandColor`. Atelier datum/marker and build-plot overlay materials now read `state.brandColor` instead of the old literal; the city vehicle palette was deliberately left unchanged. Static input/hex/swatch fallbacks in `app.html` now use `#B84E28`.

**Compatibility:** fresh loads use `#B84E28`; restored legacy `#C85A32` and custom `#3F6B5C` remain unchanged across state, CSS, controls and branded materials; invalid/missing session colors fall back to `#B84E28`; JSON validation and schema version are unchanged; no migration was added.

**Verification:** `git diff --check` exit 0; syntax 82/82; types exit 0; unit 106/106; `node --test --test-concurrency=1 tests/browser/app.test.js` 21/21 including the new plain-door and egress-brand regressions; full sequential `node --test --test-concurrency=1 "tests/browser/*.test.js"` 78/78, 0 failed/cancelled/skipped (~477 s). Visual checks at 1440×900 and 390×844 (fresh), plus legacy and custom desktop states: no console errors, 404s or overflow, and state/CSS/input/hex/swatch/material values aligned in each state.

**Next:** await explicit authorization before commit/push.
