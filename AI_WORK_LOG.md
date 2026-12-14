# ZKR Atelier — AI Work Log

Chronological engineering log for Phase 1 Batch 4 completion and handoff on the HP EliteBook 845 G8 (`C:\Users\admin\Documents\zkr-atelier`).

---

## 2026-12-05 — Entry 1: Baseline Inspection & Dependency Restore

- **Objective:** Verify migrated Git state, Node/npm environment, and existing Batch 4 implementation.
- **Files changed:** None (read-only inspection + `npm ci` restoring `node_modules`).
- **What changed:** Verified `main` @ `e7ad5fde246a394c237861c6c5946c549d8bc04e`, Node `v24.21.0`, npm `11.19.0`, Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`. Installed dev dependencies via `npm ci`.
- **Tests executed & exact results:**
  - `npm run check:syntax` → **57 files, 0 failed** (exit 0).
  - `npm run test:unit` → **23 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 tests/browser/city-visuals.test.js tests/browser/ao-lifecycle.test.js` → **4 passed, 1 failed** (`city resource counts stabilize across repeated quality and postFX cycles`: `textures grew from 53 to 58`).
  - `node --test --test-concurrency=1 tests/browser/environment.test.js tests/browser/pbr.test.js tests/browser/glb.test.js tests/browser/app.test.js` → **31 passed, 0 failed** (exit 0, 116.65 s).
- **Known issues:** `ao-lifecycle.test.js` leaked +1 WebGL texture per `low -> high` quality cycle.
- **Next action:** Diagnose the exact leaked WebGL texture and audit resource ownership/disposal.

---

## 2026-12-05 — Entry 2: Real-Hardware AMD Radeon GPU Benchmark & GTAO vs SSAO Visual Evaluation

- **Objective:** Measure real integrated-GPU performance on the HP EliteBook 845 G8 (AMD Ryzen 5 PRO 5650U, AMD Radeon(TM) Graphics) and inspect `high` (SSAO) vs `ultra` (GTAO) visually.
- **Files changed:** None (temporary screenshots saved in conversation scratch dir, not in repo).
- **What changed:** Ran Playwright/Chrome without `--enable-unsafe-swiftshader` (`ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)`), `1440×900`, `deviceScaleFactor: 1`, 2 s per tier:
  - Interior: `low` 55.1 FPS (18.14 ms, 1,260 calls/f), `medium` 47.6 FPS (21.00 ms, 1,551 calls/f), `high` 43.8 FPS (22.84 ms, 1,603 calls/f), `ultra` 44.8 FPS (22.34 ms, 1,625 calls/f).
  - City: `low` 59.5 FPS (16.80 ms, 1,065 calls/f), `medium` 37.7 FPS (26.53 ms, 2,090 calls/f), `high` 37.4 FPS (26.75 ms, 2,102 calls/f), `ultra` 39.4 FPS (25.41 ms, 2,098 calls/f).
- **Tests executed:** Hardware WebGL2 probe + screenshot inspection (`interior_high.png`, `interior_ultra.png`, `city_high.png`, `city_ultra.png`).
- **Known issues:** Visual difference between `high` (SSAO) and `ultra` (GTAO, 8 samples) is subtle; `GTAOPass` allocates +6 GPU textures when `ultra` renders, and r160's `GTAOPass.dispose()` omits `gtaoMaterial` and `blendMaterial`. Decision: keep `SSAO` as the primary workhorse AO on `medium`/`high` and preserve the existing `ultra`-gated `GTAOPass` without expanding it.
- **Next action:** Fix the +1 texture/cycle leak and complete the resource lifecycle audit.

---

## 2026-12-05 — Entry 3: Resource Lifecycle Audit & Fixes

- **Objective:** Eliminate WebGL texture leaks across repeated quality cycles, prevent premature disposal of shared PBR textures, fix HiDPI composer sync, and clean up bus listeners/postprocessing disposal.
- **Files changed:** `js/pbr.js`, `js/environment.js`, `js/glb.js`, `js/asset-manifest.js`, `js/app.js`, `tests/browser/ao-lifecycle.test.js`, `tests/unit/asset-manifest.test.js`.
- **What changed:**
  - `js/pbr.js`: Diagnosed that disposing PBR maps on `low` and reloading on `high` triggered a Three.js r160 `WebGLShadowMap` bug where `MeshDepthMaterial` retained `uniforms.map.value` pointing to the disposed `oak_veneer_01_diff_1k.jpg`, causing Three.js to re-upload the disposed texture as a leaked WebGL texture on every `low -> high` cycle. Updated `pbr.js` to cache loaded maps across `low <-> high` (matching `environment.js` and `glb.js`) and dispose only on `dispose()`. Added a `loadGeneration` token to invalidate stale async callbacks and unsubscribed `bus` listeners in `dispose()`.
  - `js/environment.js`: Saved and invoked `bus.on` unsubscribe callbacks in `dispose()`.
  - `js/glb.js`: Guarded `material.map.dispose()` in `dispose()` with `!material.userData?.pbrKind` so disposing GLB never prematurely disposes shared PBR textures.
  - `js/app.js`: Extracted `disposePlacedMesh` shared helper for `removePlacedItem` and `clearAll` and guarded `m.map.dispose()` with `!m.userData?.pbrKind`. Synced `composer.setPixelRatio(pixelRatio)` in `setQuality()`. Removed redundant unscaled `ssaoPass`/`outlinePass`/`bloomPass.setSize(w, h)` calls in `resize` (relying on `composer.setSize(w, h)`). Added full disposal of `composer`, `ssaoPass`, `outlinePass`, `bloomPass`, `outputPass`, and `gtaoPass.gtaoMaterial`/`blendMaterial` on `beforeunload`.
  - `js/asset-manifest.js`: Prevented caching `'disabled-low'`, `'loading'`, or `'pending'` statuses as `loaded: true`.
  - `tests/browser/ao-lifecycle.test.js`: Updated quality-cycle test to wait for async loaders, warm up `ultra`, and run 4 full `Low → High → Low → Ultra → Low → High` + postFX cycles with `WeakSet` disposed-texture reference checking; added regression test for `removePlacedItem` + `loadTemplate` preserving shared PBR textures.
  - `tests/unit/asset-manifest.test.js`: Added unit test verifying `'disabled-low'` is not cached as `loaded: true`.
- **Tests executed & exact results:**
  - `npm run check:syntax` → **57 files, 0 failed** (exit 0).
  - `npm run test:unit` → **24 passed, 0 failed** (exit 0).
  - `git diff --check` → exit 0.
  - `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **37 passed, 0 failed, 0 cancelled, 0 skipped** (159.37 s, exit 0).
- **Known issues:** None blocking Batch 4. Note that `pbr.js` now retains its 8 loaded 1K textures in memory on `low` tier (detaching them from materials) rather than disposing and re-fetching them on every quality toggle.
- **Next action:** Update `OPENCODE_HANDOFF.md` and prepare final handoff summary (no commits or pushes).

---

## 2026-12-05 — Entry 4: OpenCode Audit Closure (City Lifecycle Contract & Benchmark Methodology)

- **Objective:** Close the two minor issues identified by OpenCode's independent audit (`APPROVE WITH MINOR ISSUES`): (1) make the city visuals lifecycle contract explicit and safe against duplicate greenery/retained resources, and (2) separate indicative historical smoke measurements from a reproducible benchmark protocol, HiDPI limitation, and future results template.
- **Files changed:** `js/city-visuals.js`, `js/app.js`, `tests/browser/city-visuals.test.js`, `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`.
- **What changed:**
  - `js/city-visuals.js`: Documented the single-build-per-session lifecycle contract; tracked `activeGreeneryGroup` and `greeneryResources` separately from `materialCache`; added `disposeGreenery()` so `buildInstancedGreenery()` detaches and disposes any prior greenery group before creating a new one (without touching `materialCache` facade materials), and `disposeCityVisuals()` detaches `activeGreeneryGroup` from its parent before disposing owned resources idempotently.
  - `js/app.js`: Added a `districtsBuilt` single-build guard in `buildDistricts()` documenting the single-build-per-session contract.
  - `tests/browser/city-visuals.test.js`: Updated disposal test to verify `instancedCityGreenery` is detached from `scene` before resources are disposed; added a regression test verifying `buildInstancedGreenery()` replacement leaves exactly 1 greenery group in `scene`, does not accumulate `managedResources`, and preserves `facadeMaterials` and `pbrStatus`.
  - `OPENCODE_HANDOFF.md`: Added OpenCode audit resolution, explicit city visuals lifecycle contract, and full Benchmark Methodology (A. Historical smoke measurements, B. Reproducible benchmark protocol, C. HiDPI limitation, D. Future benchmark template).
- **Tests executed & exact results:**
  - `npm run check:syntax` → **57 files, 0 failed** (exit 0).
  - `npm run test:unit` → **24 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 tests/browser/city-visuals.test.js tests/browser/ao-lifecycle.test.js` → **7 passed, 0 failed** (56.32 s, exit 0).
  - `git diff --check` → exit 0.
- **Errors/blockers:** None. Full browser suite (now 38 tests with the new `city-visuals.test.js` case) was not re-run after this narrow city-lifecycle polish; the earlier 37/37 sequential run predates Entry 4.
- **Remaining risks:** `pbr.js` retains 8 1K textures in memory on `low` tier (detached); real-device HP EliteBook measurements are short 2 s smoke windows at DPR 1 (`deviceScaleFactor: 1`), so DPR > 1 behavior remains unmeasured.
- **Next action:** OpenCode final review of `git status`, `git diff`, and `OPENCODE_HANDOFF.md` before user-authorized staging/commit.

---

## 2026-12-05 — Entry 5: P2-5 Guided First-Run Flow

- **Objective:** Restore the hidden welcome modal as a persistent, accessible one-time onboarding flow without interrupting returning users or touching saved projects.
- **Files changed:** `app.html`, `css/polish.css`, `js/app.js`, `tests/browser/app.test.js`, `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`.
- **What changed:**
  - `app.html`: Added an explicit accessible name ("Welcome to ZKR Atelier"), `aria-describedby`, a labelled close button, and retained the verified workflow copy.
  - `css/polish.css`: Replaced `display: none !important` with `.open`-gated display; added mineral/terracotta welcome styling, responsive width/height caps, visible focus outline, reduced-motion override.
  - `js/app.js`: Added a once-per-browser `openWelcome()`/`dismissWelcome()` controller using the existing `openOverlayFocus`/`closeOverlayFocus`/`trapTabKey` helpers; first-run detection requires no saved session and no seen flag; all dismissal paths persist via a dedicated `zkr-atelier-welcome-seen-v1` key with try/catch; welcome now participates in Tab trapping and suppresses background shortcuts/Escape conflicts while open; debug hook exposes `openWelcome`/`closeWelcome`/`hasSeenWelcome` for tests.
  - `tests/browser/app.test.js`: `withApp()` now defaults to marking welcome seen so existing tests are unaffected; added four focused tests covering dialog semantics/focus/trap/Escape/focus restore, persistence across reload without touching saved project data, storage-unavailable fallback, and short/narrow viewport + reduced-motion behavior.
- **Tests executed & exact results:**
  - `npm run check:syntax` → **57 files, 0 failed** (exit 0).
  - `npm run test:unit` → **24 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **42 passed, 0 failed, 0 cancelled, 0 skipped** (~196 s, exit 0).
  - `node --test --test-concurrency=1 --test-name-pattern="welcome" tests/browser/app.test.js` → **4 passed, 0 failed** (exit 0).
  - `git diff --check` → exit 0.
- **Errors/blockers:** None. No storage/project data overwritten; no duplicate modal or listeners; no errors in browser tests.
- **Remaining risks:** Storage-disabled browsers dismiss onboarding for the current session only; no dedicated square social/brand image was added (P1-R1 limitation); DPR > 1 performance remains unmeasured.
- **Next action:** User-authorized commit of P2-5; then `P2-2` Grid + wall snapping.

---

## 2026-12-05 — Entry 6: P2-2 Grid + Wall Snapping

- **Objective:** Add precise 0.25 m grid and wall snapping to the existing validated placement path without bypassing boundary/collision checks or changing editing workflows.
- **Files changed:** `js/spatial-analysis.js`, `js/app.js`, `js/command-palette.js`, `tests/unit/spatial-analysis.test.js`, `tests/browser/snapping.test.js`, `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`.
- **What changed:**
  - `js/spatial-analysis.js`: Added pure `GRID_SPACING = 0.25`, `WALL_SNAP_THRESHOLD = 0.5` (two grid cells), `snapToGrid()`, `footprintExtents()` and `snapPlacement()`. Grid origin is the room centre; wall candidates use real rotated footprint extents; fixed wall order (north, south, west, east) with strict `<` gives deterministic ties. Snapping returns a candidate only — app.js still owns validation.
  - `js/app.js`: Planning grid divisions changed from 0.5 m to 0.25 m to match snapping; added `snapEnabled` (on by default), `toggleSnap()` and `resolvePlacement()`; preview, fresh placement, drag-move and numeric edits all call the same resolver from the raw pointer/input point; ghost preview stores `ghostSpot` and validity from the snapped candidate; `placeItem()` snaps before `findNearestValidSpot()` validation; `skipBoundaryCheck` (templates/undo/restore) is untouched.
  - `js/command-palette.js`: Added "Disable snapping"/"Enable snapping" command using the existing `ctx.toggleSnap()` action — no new toolbar UI or settings system.
  - `tests/unit/spatial-analysis.test.js`: 5 new pure tests for grid math/idempotence, all four walls, threshold/corner tie-breaking, rotated footprints, over-wide items and disabled snapping.
  - `tests/browser/snapping.test.js`: 5 new integration tests for pointer preview/final agreement, snapping toggle, numeric edits + rotation, drag-move snapping, and rejection of invalid snapped overlays.
- **Tests executed & exact results:**
  - `npm run check:syntax` → **58 files, 0 failed** (exit 0).
  - `npm run test:unit` → **29 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **47 passed, 0 failed, 0 cancelled, 0 skipped** (~229 s, exit 0).
  - `node --test --test-concurrency=1 tests/browser/snapping.test.js` → **5 passed, 0 failed** (exit 0).
  - `git diff --check` → exit 0.
- **Errors/blockers:** None. All existing placement/rotation/GLB/PBR/environment/city tests remain green; no duplicate grid objects or furniture.
- **Remaining risks:** Wall threshold of 0.5 m is a chosen product value (two grid cells), not a measured ergonomic result; pixel-space projection quantises pointer tests slightly, so browser assertions use invariants (grid alignment) rather than exact requested raw coordinates; DPR > 1 performance remains unmeasured.
- **Next action:** User-authorized commit of P2-2; then `P2-4` Project Save/Load JSON with schema versioning.

---

## 2026-12-05 — Entry 7: P2-4 Project Save/Load with JSON Schema Versioning

- **Objective:** Add portable, versioned project files with safe atomic import, validation, migration structure and round-trip fidelity without changing local-first storage or project architecture.
- **Files changed/created:** `js/project-file.js` (new), `tests/unit/project-file.test.js` (new), `tests/browser/project-file.test.js` (new), `js/app.js`, `js/command-palette.js`, `app.html`, `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- **What changed:**
  - `js/project-file.js`: Pure schema module (`FORMAT_ID`, `CURRENT_SCHEMA_VERSION = 1`, `LIMITS`, frozen `MIGRATIONS`), `createProjectDocument`, deterministic `serializeProjectDocument`, strict `validateProjectDocument` (strips unknown properties), injectable `applyMigrationChain`, `migrateProjectDocument`, and safe `parseProjectFile`.
  - `js/app.js`: `captureProjectDocument()` builds plain data from current state (canonical live time 10.5 when `timeAuto`, no per-instance procedural dims); `saveProjectFile()` downloads `zkr-<name>.json`; `importProjectDocumentFile()` validates before any scene change, confirms destructive replacement, snapshots current doc, calls `applyProjectDocument()`, and rolls back to the previous doc on reconstruction failure; `exactPlacement` restores validated coordinates verbatim without legacy margin clamping; UI wired in export modal plus command palette actions.
  - `app.html`: Save JSON / Load JSON buttons, hidden file input and `aria-live` status inside the existing export modal.
  - `js/command-palette.js`: Save/Load project JSON commands reusing existing ctx actions.
  - Tests: 8 unit tests (schema, validation, security, migration chain, round-trip) and 4 browser integration tests (download structure, atomic import/edit/snap, invalid-file rejection with preservation, three-cycle byte stability).
- **Tests executed & exact results:**
  - `npm run check:syntax` → **61 files, 0 failed** (exit 0).
  - `npm run test:unit` → **37 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 tests/browser/project-file.test.js` → **4 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **51 passed, 0 failed, 0 cancelled, 0 skipped** (~266 s, exit 0).
  - `git diff --check` → exit 0.
  - P2-2 grid visual spot check at 1440×900 and 390×844: grid visible, contained in room, no page overflow, no obvious visual issue.
- **Errors/blockers:** None. Two test-expectation issues were corrected during development (async import wait; live-time/procedural-dims drift); both were resolved by canonicalizing live time and omitting non-authoritative procedural dims, not by weakening assertions.
- **Remaining risks:** No historical exported formats exist; migrations map is intentionally empty and only structure/current-version behavior is exercised. Per-instance procedural material variation is not serialized. `localStorage` retains its legacy session shape; exported JSON uses the new versioned schema. DPR > 1 performance remains unmeasured.
- **Next action:** User-authorized commit of P2-2 and P2-4 (both in working tree); then `P2-6` Mobile control parity per roadmap order.

---

## 2026-12-06 — Entry 8: Integration commit/push (P2-2 + P2-4) and P2-6 Mobile Control Parity

- **Integration commit:** Quality review passed (syntax 61/61, unit 37/37, focused snapping 5/5, focused project-file 4/4, full browser 51/51, `git diff --check` exit 0). Committed as `49282d412bdc413afd34245149d0b48757b8ce13` — `Complete P2-2 snapping and P2-4 project persistence` (12 files). `origin/main` was at `e7ad5fd` and was a clean fast-forward (0 behind, 4 ahead); pushed normally to `origin/main`. No force push; `OPENCODE_MIGRATION_HANDOFF.md` stayed untracked.
- **Objective (P2-6):** Make the existing quality tiers and postFX toggle reachable at narrow viewports through the command palette without changing rendering behavior or adding a second quality system.
- **Files changed (P2-6, uncommitted):** `js/app.js`, `js/command-palette.js`, `css/workspace.css`, `app.html`, `tests/browser/mobile-controls.test.js` (new), `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- **What changed:**
  - `js/app.js`: exposed `setQuality`, `setPostFX` and `qualityTiers` through `ws.ctx`; `setQuality()` now syncs `aria-selected` on the rail options; `setPostFX()` syncs `aria-pressed` on the rail toggle.
  - `js/command-palette.js`: added four state-labelled "Rendering quality: …" commands (current tier marked `(current)`) plus one "Enable/Disable realistic rendering" command, all calling the existing setters. Tier names come from `ctx.qualityTiers` — one source of truth. Running a command now restores focus to the palette trigger.
  - `css/workspace.css`: palette option rows have a 44px minimum height on narrow viewports — the practical mobile touch target, without widening the dense desktop icon rail.
  - `app.html`: initial `aria-pressed="true"` on the postFX rail button.
  - `tests/browser/mobile-controls.test.js`: 7 tests at 390×844, 375×812 and 1440×900 covering command uniqueness/current labels, 44px row targets, keyboard-only operation and focus restoration, tier selection with the quality rail hidden, repeated postFX toggles, no horizontal overflow and on-screen controls.
- **Tests executed & exact results:**
  - `npm run check:syntax` → **62 files, 0 failed** (exit 0).
  - `npm run test:unit` → **37 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 tests/browser/mobile-controls.test.js` → **7 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **58 passed, 0 failed, 0 cancelled, 0 skipped** (~298 s, exit 0).
  - `git diff --check` → exit 0.
  - Visual screenshots of the palette with quality search at 390×844 and 375×812 inspected: panel fits, labels readable, current tier marked, zero horizontal overflow.
- **Errors/blockers:** One test assertion was corrected during development (odd toggle count expected `!initial`, not `initial`); implementation was unchanged. No test weakened.
- **Remaining risks:** Mobile access is via the command palette; desktop rail remains primary. Adaptive quality can still lower a tier at runtime as designed. DPR > 1 performance remains unmeasured.
- **Next action:** User-authorized commit of P2-6 (currently uncommitted); next roadmap item is `P2-1` Real traffic/pedestrian agents, subject to user prioritization.

---

## 2026-12-06 — Entry 9: P2-1 Real traffic & pedestrian agents

- **Integration note:** P2-6 was reviewed, committed as `4598f365285344fc0a0c61dc45b2745e8a4e1657` (`Complete P2-6 mobile control parity`) and pushed normally to `origin/main`. Focused 7/7, syntax 62/62, unit 37/37, full browser 58/58, diff check clean. P2-6 review added 44px palette rows and focus restoration after command execution.
- **Objective (P2-1):** Replace the deliberately still city with bounded, deterministic, instanced vehicle and pedestrian movement that respects quality tiers and never crosses the Atelier parcel.
- **Files changed/created:** `js/city-agents.js` (new pure route/data module), `js/app.js`, `tests/unit/city-agents.test.js` (new), `tests/browser/city-agents.test.js` (new), `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- **What changed:**
  - `js/city-agents.js`: closed routes following the neighbourhood street lanes, district primary cross lanes, the real park cross paths (`z=24`, `x=-4`), and the west neighbourhood sidewalk (`x=7.4`); shared `ATELIER_PARCEL`/`ATELIER_WALK` bounds; `pointInParcel()`, exact Liang–Barsky `segmentIntersectsBox()`/`routeIntersectsParcel()`; allocation-free indexed `routePointAt()` with invalid-phase guard; deterministic phases/speeds; tier counts (ultra 14/20, high 10/14, medium 6/8, low 0/0).
  - `js/app.js`: `addAtelierParcel()` now uses the shared parcel/walk constants; one `cityAgents` system creates two `InstancedMesh`es with shared geometry/material and per-instance colours; `setQuality()` scales counts; `tick()` updates matrices with reusable `Object3D`/sample objects only when the city is visible; orientation is eased per agent so park path turnarounds do not snap; `beforeunload` disposal is idempotent; debug hook exposes the system, routes and controls for audit.
  - Tests: 4 unit tests (route/parcel exclusion, determinism, tier counts, phase/speed bounds) and 4 browser tests (initialization, movement/parcel safety, quality transitions, idempotent disposal).
- **Tests executed & exact results:**
  - `npm run check:syntax` → **65 files, 0 failed** (exit 0).
  - `npm run test:unit` → **44 passed, 0 failed** (exit 0, after audit hardening).
  - `node --test --test-concurrency=1 tests/browser/city-agents.test.js` → **4 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **62 passed, 0 failed, 0 cancelled, 0 skipped** (~288 s, exit 0, post-audit final run).
  - `git diff --check` → exit 0.
  - Screenshots of the city view at 1440×900 and 390×844 inspected: agents are present on roads; no visual conflict with the Atelier parcel.
- **Independent audit findings & fixes:** (1) 0.5 m route sampling could miss short chords through a parcel corner — replaced with exact Liang–Barsky `segmentIntersectsBox()` (unit test proves the old method missed a corner crossing). (2) Two pedestrian routes ran on park grass / district road lanes instead of real paths — replaced with the actual park cross paths and west neighbourhood sidewalk. (3) `routePointAt()` used a `for-of` iterator in the hot path and accepted non-finite phases — changed to an indexed loop with a finite-phase fallback. (4) Out-and-back park paths could snap orientation at the endpoint — per-agent eased orientation in `app.js`. Debug hook now exposes `controls` for camera diagnostics.
- **Benchmark (headless SwiftShader, not hardware GPU):** AMD Ryzen 5 PRO 5650U, Windows 10.0.26200, Chrome 158.0.8127.37, 1440×900, DPR 1, fixed camera/time, 60-frame warm-up, three 5s windows, `renderer.info.autoReset=false` + reset per window. High tier: agents enabled median **60.2 FPS**, median frame **16.7 ms**, p95 **16.8 ms**, ~1448 calls/frame and ~47,027 tris/frame; agents disabled median **60.2 FPS**, 16.7/16.8 ms, ~1444 calls/frame and ~46,115 tris/frame. Medium enabled and low disabled also measured at 60.2 FPS. FPS is vsync-capped, so no frame-rate delta is resolvable; the agent cost is ~4 draw calls and ~912 triangles per frame. Not a physical-GPU benchmark.
- **Visual audit:** screenshots inspected at 1440×900 (normal city, wide city, close-up neighbourhood street, park cross paths, Atelier surroundings) and 390×844 / 375×812 (normal city). Vehicles and pedestrians are visible and coherent; no agent enters the Atelier parcel or overlaps buildings; park pedestrians follow the cross paths. Pedestrians remain stylized cylinders without limb detail — acceptable for the maquette style.
- **Errors/blockers:** Two development-time defects found and fixed: an out-of-scope variable in `routePointAt()` and an over-strict test expecting a fixed initial tier after adaptive downgrade. No test weakened.
- **Remaining risks:** Agent sizes/counts were tuned for legibility at city scale; no hardware-GPU benchmark was obtained. `low` disables agents entirely; adaptive downgrade can still reduce counts indirectly.
- **Next action:** User-authorized review/commit of P2-1; next roadmap item is `P2-7` Accessibility completion, then `P2-3` measured egress paths.

---

## 2026-12-06 — Entry 10: P2-7 Accessibility completion & CI audit

- **Files changed/created:** `js/app.js`, `css/workspace.css`, `app.html`, `tests/browser/accessibility.test.js` (new), `tests/browser/project-file.test.js` (CI flake hardening), `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- **Findings & fixes:**
  - Custom dropdowns used `role="listbox"` but had no arrow-key/Home/End navigation and could lose focus. Implemented roving focus, Arrow/Home/End/Escape/Tab handling, `aria-controls`, and focus restoration to the trigger after selection/close. Added a bubbling guard so option keypresses are not re-handled by parent triggers.
  - Cost panel had no dialog semantics. Added `role="dialog"`, `aria-modal="true"` and `aria-labelledby="costPanelTitle"` (existing focus trap retained).
  - Template/language/quality triggers gained explicit `aria-label`s.
  - `prefers-reduced-motion` did not stop the JS day/night cycle. `tick()` now freezes auto time advance when reduced motion is requested.
  - Smallest chrome text labels (8–9px) raised to 10px and darkened to an AA-friendly token; decorative icon sizes untouched.
  - RTL: mirrored dropdown metadata and mobile quality dropdown anchoring. Verified `dir="rtl"` via the actual language menu with no overflow.
  - No unnamed interactive controls were found in a browser scan.
- **Automated accessibility tests:** new `tests/browser/accessibility.test.js` (6 tests): dialog semantics, dropdown keyboard/focus, quality selection state, RTL via real menu, reduced motion, label size/contrast/names. Focused result: **6 passed, 0 failed** (exit 0).
- **Manual/visual:** screenshots inspected at 1440×900 (normal, template dropdown with focused option, cost panel, RTL Arabic), 390×844 and 375×812 (normal), and 390×844 command palette. No overflow, clipped controls or contrast problem observed; focus rings visible; RTL layout readable with mixed LTR numerals.
- **CI audit:** workflow triggers push/PR to `main` + manual dispatch; Node 24; `npm ci`; npm cache; Chrome availability check; syntax; unit; sequential browser tests. No build/artifact/permissions issues for this static app. `gh` authenticated and used. Latest remote run for `cc8aeb5` is **success** (all steps success, 0 skipped failed); earlier `49282d4` run failed on a Playwright `#exportBtn` actionability timeout in a ~47-minute slow runner, not an assertion. Hardened `project-file.test.js` by using direct DOM clicks for those two synchronous buttons, preserving assertions.
- **Local CI-equivalent:** `npm ci` (0 vulnerabilities), `npm run check:syntax` (66 files, 0 failed), `npm run test:unit` (44 passed), focused `tests/browser/accessibility.test.js` (6 passed), focused `tests/browser/project-file.test.js` after CI-flake hardening (4 passed), full sequential browser suite **68 passed, 0 failed, 0 cancelled, 0 skipped** (~352 s, exit 0), `git diff --check` exit 0.
- **Vehicle/Atelier check (finalization):** investigated the reported "cars through the Atelier" concern. It is **not reproducible** in P2-1: the historical traffic-loop defect was fixed earlier (`docs/DEVELOPMENT_HISTORY.md`), and all six current P2-1 routes were verified with exact segment-vs-expanded-rectangle checks: 0 crossings of `ATELIER_PARCEL` or `ATELIER_WALK` at 0.5 m margin. No code change needed; any future route addition must re-run `routeIntersectsParcel()`. This is not P2-3 scope (measured egress paths) and was not deferred as an open defect.
- **Remaining limitations:** no axe-core dependency or screen-reader session; automated checks supplement manual keyboard/visual review, not a full WCAG certification. CI runtime is long (~35–47 min) with no job timeout configured; latest remote CI is green.
- **Next action:** P2-7 remains uncommitted for review. Next roadmap item: `P2-3` measured egress paths.

---

## 2026-12-06 — Entry 11: Vehicle/Atelier visual correction

- **Root cause:** previous route validation checked only centreline distance to the protected parcel/walk, not the rendered 2.6 × 1.1 vehicle footprint or the actual 6.7 × 5.5 Atelier building footprint; no vehicle route served the secondary road beside the Atelier, so the visually adjacent road could be misread as traffic crossing the parcel. No coordinate/transform mismatch or old traffic loop exists in current source.
- **Fix (route correction, Option A):** added `ATELIER_BUILDING` and `VEHICLE_DIMS` to `js/city-agents.js` and a fourth vehicle route `canal-quarter-road` on the existing z=27 secondary road, both lanes on its northern half (`z=25.0`, `z=26.2`), safely south of the datum walk. Added `segmentFootprintExtents()`, `segmentIntersectsFootprint()` and `routeIntersectsAtelierWithFootprint()` for reusable, direction-aware vehicle-footprint validation against building + parcel + walk with a 0.5 m margin. `js/app.js` now builds the Atelier from the shared building constants; no city layout or Atelier relocation was made.
- **Tests:** `tests/unit/city-agents.test.js` now asserts 7 routes / 4 vehicle routes, footprint-aware clearance for every vehicle route, interpolated-position clearance at 0.01 phase steps, and that the new route stays on real road geometry. `tests/browser/city-agents.test.js` asserts live vehicle routes clear the rendered Atelier with footprint + margin and checks shared building constants.
- **Visual verification:** Playwright screenshots at 1440×900, 390×844 and 375×812: full city, Atelier close-up at two animation phases, and top-down Atelier view. A vehicle is visible on the z=27 road staying on the roadway; no vehicle overlaps the Atelier building, parcel or walk. Rendered live footprint clearance to the building was >17 m at all sampled phases; 0 overlaps.
- **Validation:** `npm run check:syntax` 66/66 (exit 0); `npm run test:unit` 46/46 (exit 0); focused `tests/browser/city-agents.test.js` 4/4 (exit 0); full `node --test --test-concurrency=1 "tests/browser/*.test.js"` 68/68 (exit 0, ~353 s); `git diff --check` exit 0.
- **Remaining limitation:** validation uses conservative oriented rectangle extents for the vehicle body; it does not model future per-vehicle decorative geometry. P2-3 measured egress paths remain separate and were not started.

---

## 2026-12-06 — Entry 12: Definitive Atelier city-layout redesign

- **Root cause:** the real conflict was the straight west secondary road at z=27 running immediately south of the Atelier parcel, while the building's entrance/datum faced north and the pedestrian walk was on the south side. The previous route-only fix placed vehicles on that adjacent road, making the road appear to pass under/through the Atelier approach. Centerline checks could not resolve a rendered-layout problem.
- **Fix (map redesign, not route-only):** replaced `addCityRoad(-30, 27, 44, 5.4)` with a continuous five-segment bypass shared from `js/city-agents.js`: west approach (-52..-30 at z27), west link (x-30, z27..44), north bypass (x-30..-13 at z44), east link (x-13, z27..44), east approach (x-13..-8 at z27). The Atelier walk was moved to the north-facing entrance: center (-21.5, 39.6), 1.25 × 3.4, meeting the bypass south edge. The vehicle route was replaced with a two-lane loop on the bypass. Atelier position and parcel were unchanged.
- **Validation added:** `CITY_ROADS`/`ATELIER_BYPASS_ROADS` are now shared with `app.js`; `roadsIntersectProtectedZone()` checks rendered roads against the building and parcel, and `vehicleRouteOnRoads()` samples each route with vehicle extents (corners checked by center because orientation eases in `app.js`). Unit tests assert 5 bypass segments, walk on the north side, footprint clearance and road connectivity by shared geometry.
- **Visual verification:** baseline (previous layout) showed a straight road immediately south of the Atelier with the walk on the wrong side. After: screenshots at 1440×900, 390×844 and 375×812 show a clear U-shaped road around the Atelier, a north walkway to the entrance, vehicles on the bypass at two animation phases, and no road/vehicle inside the protected pocket. No overflow at any viewport.
- **Final layout:** Atelier building/parcel center (-21.5, 35.2); parcel 8.6 × 7.8; building 6.7 × 5.5; walk (-21.5, 39.6) 1.25 × 3.4; bypass north road z44 spans x -30..-13 with 5.4 m width.
- **Validation:** `npm run check:syntax` 66/66 (exit 0); `npm run test:unit` 46/46 (exit 0); focused `tests/browser/city-agents.test.js` 4/4 (exit 0); full `node --test --test-concurrency=1 "tests/browser/*.test.js"` 68/68 (exit 0, ~349 s); `git diff --check` exit 0.
- **Remaining limitations:** roads are axis-aligned rectangles (consistent with the existing city generator); P2-3 measured egress paths remain separate. No commit or push authorized in this task.

---

## 2026-12-07 — Entry 13: Final city map & vehicle-route validation

- **Independent finding:** sampling 2,520 rendered vehicle instances at `ultra` over 180 animation frames found **0 protected-zone intersections** but **39 off-road corners** near the east/north bypass junctions. The eased turn rotation could swing a 2.6 × 1.1 m vehicle outside the road rectangle at a corner even though centerlines and segment-direction extents passed.
- **Fix:** added four real junction pad road surfaces (`ATELIER_JUNCTIONS`, 6 × 6 m at the four bypass corners) rendered just below the main road planes to merge visually without z-fighting. Added them to shared `CITY_ROADS`, `roadsIntersectProtectedZone()` and `vehicleRouteOnRoads()`; updated unit/browser tests to require four junctions.
- **Revalidation:** the same live rendered-instance sampler now reports **2,520 samples, 0 protected hits, 0 off-road corners**, minimum vehicle-footprint clearance to the Atelier building **4.34 m**. Route/road/parcel unit and browser tests pass; no changes to Atelier position, parcel, walkway or route coordinates were needed for this final fix.
- **Visual:** full city, top-down at two animation phases, close-up, and mobile 390×844 / 375×812 screenshots inspected. Junction pads blend with the road surface; the U-shaped bypass remains clean and the Atelier protected pocket contains no road or vehicle.
- **Validation:** syntax 66/66; unit 46/46; focused city-agents browser 4/4; full `node --test --test-concurrency=1 "tests/browser/*.test.js"` 68/68 (exit 0, ~348 s); `git diff --check` exit 0.

---

## 2026-12-09 — Entry 14: Visual Redesign Pass 2 — Buttons & Controls

- **Objective:** implement Pass 2 of the approved visual roadmap only: one consistent, accessible language for button/control primitives, states, sizing, borders and radii, using the Pass 1 tokens. No Pass 3 work.
- **Files changed:** `css/main.css`, `css/polish.css`, `css/enhancements.css`, `css/workspace.css`, `app.html`; documentation updated in `AI_WORK_LOG.md` and `OPENCODE_HANDOFF.md`.
- **What changed:**
  - `main.css`: rebuilt `.btn` on the tokens (min-height 32 px, 7×12 padding, `--radius-control`, Plus Jakarta Sans 12.5/600); one terracotta primary language shared by `.btn-primary` and its legacy alias `.btn-accent`; added tertiary `.btn-quiet`, hover/active/focus/disabled and wash-plus-2px-inset-bar `.active`; 32 px `.btn-icon`; unified `.chip` states; toggle `.mini-switch` 36×20 with 14 px knob; 32 px `.swatch`.
  - Removed the cobalt-era `.btn`, `.btn-primary`, `.btn-accent` and `.chip` overrides from the same stylesheet instead of layering new `!important` rules.
  - `polish.css`: removed stale dark-topbar button colours (they produced light-grey text on a light topbar) and the duplicate `.chip` block; standardised icon rail, tool buttons, topbar utility/panel-toggle/notif controls and danger hover on tokens.
  - `enhancements.css`: 32 px icon-rail and tool buttons, white-on-accent active rail states, 32 px context-toolbar actions with 44 px mobile targets, token danger wash, restored the removed focus ring on clickable insight items.
  - `workspace.css`: 32 px inspector fields/icon buttons/step buttons, 32 px palette and nav-action controls, token-based canvas-dock tool buttons, focusable project name (`.nav-selector-value`), visible focus on command-palette input and inspector inputs, and 44 px mobile touch targets for icon/tool controls.
  - `app.html`: export modal now has one primary (PDF report); Load JSON and Layout sheet (PDF) became secondary buttons.
- **Accessibility/responsive:** visible 2 px terracotta focus rings verified by keyboard Tab across skip link, panel toggle, project name, dropdown trigger, view controls and colour input; disabled undo verified at opacity .4 / `not-allowed` / `pointer-events:none`; selected chips use wash + inset bar; danger is distinct from terracotta; 44×44 mobile icon targets verified at 390×844 with no page overflow; 1366×768 unchanged in layout.
- **Verification:** `git diff --check` exit 0; `npm run check:syntax` **81 files, 0 failed**; `npm run check:types` exit 0; `npm run test:unit` **104 passed, 0 failed**; `node --test --test-concurrency=1 "tests/browser/*.test.js"` **73 passed, 0 failed, 0 cancelled, 0 skipped** (~405 s, exit 0). The two intermittent failures seen in a parallel run of the browser suite were confirmed flaky earlier and did not recur sequentially.
- **Visual evidence:** before/after computed-style probes and screenshots at 1440×900 (workspace, export modal, cost panel, command palette, inspector, welcome), 1366×768 and 390×844; export modal checked for the single primary; clean screenshots re-captured after clearing keyboard focus.
- **Remaining limitations:** segmented/toolbar controls (`.view-toggle`, `.mode-switch`, `.tr-chip`) and panel-specific buttons (`.light-preset-btn`) intentionally retain Pass 3/Pass 4 styling; mobile canvas dock scrolls horizontally when all eight 44 px tools are shown (no page overflow); runtime brand-colour state still defaults to `#C85A32` in `js/app.js`.
- **Next action:** user review and approval required before Pass 3 (toolbar and navigation). No commit or push authorised in this task.

---

## 2026-12-09 — Entry 15: Visual Redesign Pass 3 — Toolbar & Navigation

- **Objective:** refine topbar hierarchy, icon rail, view/mode switching, workspace and context toolbars, tool grouping and mobile dock usability using Pass 1 tokens and Pass 2 control conventions. Pass 3 only.
- **Problems identified before implementation:** two different `.active` states in the icon rail looked identical (catalog panel selection and render-FX toggle both solid terracotta); segmented controls had three radii and competing dark/paper declarations (`.view-toggle` 1 px, `.mode-switch` 2 px, `.palette-btn` 4 px) with stale dark-theme overrides; city telemetry labels were 7.5–8.5 px and city active chips used ink fill instead of the Pass 2 selected language; the canvas dock used a 2 px radius, a hidden scrollbar and had no discoverability cue for its ten 44 px tools (scrollWidth 506 px vs clientWidth 376 px at 390×844); the context toolbar used a heavy local shadow rather than the token shadow.
- **Files modified:** `css/main.css`, `css/enhancements.css`, `css/polish.css`, `css/workspace.css`. Documentation updated in `AI_WORK_LOG.md` and `OPENCODE_HANDOFF.md`. No JS, HTML, tests, config, engine or asset changes.
- **What changed:**
  - Removed the stale dark breadcrumb definitions in `enhancements.css` and the early `workspace.css` block instead of covering them with `!important`; the breadcrumb strip is now consistently paper with hairline borders.
  - `.mode-switch` and `.topbar .view-toggle` now share the Pass 2 control language: `--panel-2` track, 4 px radius, 26 px buttons, hover `--panel`, selected `--accent-wash` with a 2 px inset terracotta bar, and visible focus rings.
  - Icon rail: navigation selection keeps the solid terracotta fill; on/off tool toggles (`#gridToggleBtn`, `#measureToggleBtn`, `#postFxToggleBtn`, `#firstPersonBtn`) now use a tinted background with a 1 px terracotta inset outline; rail gap moved to the 4 px token step.
  - City navigation: `.tr-chip`, `.tr-phase`, `.tr-context-toggle`, `.city-ops button`, `.district-chip`, `.city-stat span`, `.city-kpi span` and `.city-mode-badge` raised to 10 px labels, 30–32 px targets and 4 px radii; active city/scale/district controls use the same wash + accent bar; removed the stale cobalt `rgba(200,90,50,...)` badge colors.
  - Canvas dock: 6 px radius, hairline border, token ambient shadow, removed unnecessary backdrop blur, thin 4 px scrollbar so horizontal scrolling is visible and usable; compacted dividers to 2 px on mobile (scrollWidth reduced to 482 px, last button reachable by scrolling).
  - Context toolbar: 6 px radius and token elevated shadow. Present bar: 4 px radius, 32 px desktop / 44 px mobile buttons with focus and disabled states. Topbar selector labels raised from 8 px to 10 px.
- **Accessibility/responsive:** keyboard focus rings retained on every changed control; 44×44 mobile targets verified for rail, dock, present bar and panel toggles; city labels no longer below 10 px; at 390×844 the dock scrolls to reveal the last tool with `scrollWidth 482 / clientWidth 376` and page-level overflow remains 0; at 1366×768 and 1440×900 layout is unchanged; present bar has 6×44 px buttons with no scroll.
- **Verification:** `git diff --check` exit 0; `npm run check:syntax` **81 files, 0 failed**; `npm run check:types` exit 0; `npm run test:unit` **104 passed, 0 failed**; `node --test --test-concurrency=1 "tests/browser/*.test.js"` **73 passed, 0 failed, 0 cancelled, 0 skipped** (~379 s, exit 0). No test or assertion was changed.
- **Visual evidence:** before/after computed-style probes and screenshots at 1440×900 (workspace, selected item with context toolbar, inspect mode, city overview, template dropdown), 1366×768 and 390×844 (workspace and present mode); plus a scrolled dock screenshot at 390×844 confirming the final tool is reachable.
- **Remaining limitations:** mobile dock still needs an intentional horizontal scroll for all ten tools (now visible via the thin scrollbar); icon-rail tooltips remain hover/focus-only on mobile but every icon button keeps its `aria-label`; panel-only `.light-preset-btn` and inspector-specific buttons are deferred to Pass 4; runtime brand colour still defaults to `#C85A32` in JS.
- **Next action:** user review and approval required before Pass 4 (panels and inspector). No commit or push authorised in this task.


---

## 2026-12-09 — Entry 16: Landing Page Redesign & Implementation

- **Objective:** Redesign and improve the public landing page (`index.html`) users see before entering the 3D Atelier (`app.html`), aligning it with the "architect's instrument on warm paper" identity while preserving all routing, interactive drafter behavior, and internal application code.
- **Problems identified before implementation:**
  - Two 404 requests on load for missing `public/logo/optimized/zkr-88.webp` and `zkr-88.jpg` favicons.
  - Above-the-fold hero at `1440×900` and `1366×768` pushed the 3D Atelier viewport below the fold due to a 4-line mixed-italic headline and tall padding; at `390×844`, the viewport was completely off-screen.
  - Hero primary CTA used black (`--ink`) instead of the Pass 2 terracotta primary (`#B84E28`), while the bottom CTA used terracotta.
  - Folio images in Plate 04 used `loading="lazy"` with dark gradient overlays and `hover:scale(1.02)`, appearing as empty dark boxes prior to scroll intersection.
  - Legacy `#C85A32` accent remained in the drafter canvas script, `.live-pulse` added a decorative glow, and `backdrop-filter` was used on the masthead and drafter HUD.
- **Files modified:** `index.html` (only source file changed). Documentation updated in `AI_WORK_LOG.md` (Entry 16) and `OPENCODE_HANDOFF.md` (§K). Internal `app.html`, `js/`, and `css/` untouched.
- **What changed:**
  - Replaced missing favicon references with an inline SVG data-URI matching the ZKR 2×2 architectural grid mark (`#141413` + `#B84E28`), eliminating 404s.
  - Unified primary CTAs (`Enter Workspace`, `Enter Atelier Workspace`, `Launch Atelier Workspace`) on terracotta `#B84E28` (`#9E4021` hover, `#7F331A` active) with white text (`44px` min-height).
  - Rebuilt hero layout and typography (`Architectural space, verified as you draft.`) so the headline, value proposition, CTAs, 2×2 instrument parameters, and 3D Atelier viewport are visible above the fold at `1440×900`, `1366×768`, and `390×844`.
  - Removed decorative `.live-pulse` glow, `backdrop-filter` blurs, uppercase tracked micro-labels, and `hover:scale` image zooms; switched folio images to `loading="eager"` with clean paper captions below each frame.
  - Updated `#drafterCanvas` script to use `#B84E28` and responsive padding (`18px` below `540px` width) while preserving `#drafterCanvas` ID, `tabindex="0"`, `aria-label`, HUD IDs, and keyboard/drag controls; added Escape-to-close with focus restoration on `#mobileDrawer`.
- **Verification:**
  - `npm run check:syntax` → **81 files, 0 failed** (exit 0).
  - `npm run check:types` → exit 0.
  - `npm run test:unit` → **104 passed, 0 failed** (exit 0).
  - `node --test --test-concurrency=1 --test-name-pattern="landing drafter" tests/browser/app.test.js` → **1 passed, 0 failed** (exit 0).
  - `git diff --check` → exit 0.
  - Playwright verification across `1440×900`, `1366×768`, and `390×844`: 0 page errors, 0 HTTP 404s, all 4 images loaded, `overflowX: false` (`scrollWidth === clientWidth`) at all 3 viewports, mobile drawer Escape + focus restoration verified, `prefers-reduced-motion: reduce` verified (`scrollBehavior: auto`, `transitionDuration: 1e-06s`), and primary CTA verified navigating to `/app.html` with `<canvas>` rendered and 0 page errors.
- **Next action:** Landing page task complete. Do not commit, push, or start Pass 4 without explicit authorization.


---

## 2026-12-09 — Entry 17: Brand Identity Evolution & Logo Integration Pass

- **Objective:** Evolve the official ZKR monogram (`public/logo/ZKR-Monochrome Black.jpg`) into a scalable, multi-size logo and favicon family and integrate it consistently across `index.html` and `app.html` without altering 3D rendering, application logic, or unrelated CSS.
- **Original logo analysis & refinement:**
  - Inspected `public/logo/ZKR-Monochrome Black.jpg`: geometric Z-K-R architectural monogram with angled left Z chamfer, parallel diagonal spine/K-R chevron, and upper-right R bowl.
  - Reconstructed cleanly as pure vector SVG (`0 0 100 100`) with balanced stroke weights and clean negative-space gaps so it remains legible down to `16×16` and `32×32` without JPEG artifacts or white-box backgrounds.
  - Preserved `public/logo/ZKR-Monochrome Black.jpg` untouched.
- **Generated logo & favicon assets (`public/logo/`):**
  - `public/logo/zkr-mark.svg` (primary dark `#141413` monogram)
  - `public/logo/zkr-mark-light.svg` (reversed `#FBF9F5` monogram)
  - `public/logo/zkr-badge.svg` (`#141413` architectural tile, `#FBF9F5` monogram, `#B84E28` terracotta datum bar)
  - `public/logo/zkr-favicon.svg` (high-contrast favicon tile)
  - `public/logo/favicon-16.png`, `public/logo/favicon-32.png`, `public/logo/apple-touch-icon.png` (180×180), `public/logo/icon-192.png`, `public/logo/icon-512.png`, `public/logo/favicon.ico` (multi-size 16+32 ICO)
- **Files modified:** `index.html`, `app.html`, `css/polish.css`, `tests/browser/helpers/server.js` (added `.svg` and `.ico` MIME types), `AI_WORK_LOG.md`, `OPENCODE_HANDOFF.md`.
- **Integration points:**
  - `index.html`: Masthead `.brand-glyph` (`zkr-badge.svg`), footer colophon (`zkr-mark.svg`), standardized `ZKR Atelier` naming, and `<link rel="icon">` / `apple-touch-icon` references.
  - `app.html`: Topbar `.logo-mark` (`zkr-badge.svg`), `#welcomeModal` header (`.welcome-brand-mark` `zkr-badge.svg`), standardized `ZKR Atelier` naming, and replaced broken `public/logo/optimized/zkr-88.*` 404 favicon links with the verified asset set.
- **Verification:**
  - `npm run check:syntax` → **81 files, 0 failed** (exit 0).
  - `npm run check:types` → exit 0.
  - `npm run test:unit` → **104 passed, 0 failed** (exit 0).
  - `git diff --check` → exit 0.
  - Browser branding verification (`1440×900`, `1366×768`, `390×844` on `index.html` and `1440×900`, `390×844` on `app.html`): 0 page errors, 0 HTTP 404s, `logosLoaded: true`, `overflowX: false`, and all 11 `public/logo/*` URLs returned HTTP 200.
  - Full sequential `node --test --test-concurrency=1 "tests/browser/*.test.js"` → **71 passed, 2 failed** (both 30 s Playwright timeouts in `tests/browser/app.test.js` under sustained CPU load). Focused re-run `node --test --test-concurrency=1 tests/browser/app.test.js` → **16 passed, 0 failed** (exit 0, 76.56 s).
- **Next action:** Branding pass complete. Do not commit, push, or start Pass 4 without explicit authorization.

---

## 2026-12-10 — Entry 18: Runtime Brand Color Consistency (Option C)

- **Objective:** unify the runtime default on the canonical `#B84E28` while preserving explicitly saved project colors and custom user selections. No commit, push, Pass 4 or unrelated refactor.
- **Files changed/created:** `js/brand.js` (new pure module exporting `DEFAULT_BRAND_COLOR`), `js/app.js`, `app.html`, `js/project-file.js`, `tests/browser/app.test.js`, `tests/unit/project-file.test.js`, `tests/unit/project-io.test.js`; documentation appended here and in `OPENCODE_HANDOFF.md` (§M).
- **What changed:**
  - `js/app.js` imports the shared constant for `state.brandColor`; boot applies the active state through the existing `setBrandColor()` path after session restore/template initialization, so an explicit restored or imported color is never overwritten.
  - `setBrandColor()` now synchronizes preset swatches (`active` class + `aria-pressed`) for every programmatic and user-driven change, and traverses the scene for brand-tagged meshes and lines. Genuine brand surfaces tagged: non-plain city entrance doors, Atelier datum/marker, build-plot overlay and outline, city selection marker arms/line, and egress arrows (brand-colored only while the route is clear). The interior selection ring now initializes from `state.brandColor` instead of a separate terracotta literal. Egress warning/blocked semantic colors and the city vehicle palette were left unchanged.
  - `app.html` static color input, hex label and first swatch now use `#B84E28`; `theme-color` was already canonical. `js/project-file.js` uses the shared constant for the missing-color fallback; validation and schema version unchanged. Atelier datum/marker and build-plot overlay materials now read `state.brandColor` instead of the old literal; the city vehicle palette was deliberately left unchanged.
- **Compatibility:** fresh project state/CSS/input/label/swatch/branded materials all `#B84E28`; restored legacy `#C85A32` and custom `#3F6B5C` survive unchanged in state, CSS, hex label and branded materials; the legacy value correctly activates no preset swatch; input/swatch changes synchronize all surfaces.
- **Verification:** `git diff --check` exit 0; `npm run check:syntax` **82 files, 0 failed**; `npm run check:types` exit 0; `npm run test:unit` **106 passed, 0 failed**; `node --test --test-concurrency=1 "tests/browser/*.test.js"` **76 passed, 0 failed, 0 cancelled, 0 skipped** (~441 s, exit 0).
- **Batch 2 correction:** plain entrance doors are no longer tagged as brand surfaces (only non-plain doors follow the brand finish), and `setBrandColor()` now recolors egress paths only while the route is clear so warning/blocked arrows keep their semantic colors. Added browser regressions for plain-door stability and egress brand behavior. Verification after the fix: `git diff --check` exit 0; syntax 82/82; types exit 0; unit 106/106; `node --test --test-concurrency=1 tests/browser/app.test.js` **21 passed, 0 failed** (including the 2 new tests); full `node --test --test-concurrency=1 "tests/browser/*.test.js"` **78 passed, 0 failed, 0 cancelled, 0 skipped** (~477 s).
- **Visual evidence:** fresh 1440×900 and 390×844, legacy `#C85A32` and custom `#3F6B5C` at 1440×900; 0 page errors, 0 HTTP 404s, `overflowX: 0`, logos loaded, state/CSS/input/hex/swatch/material values matched expectations in each state.
- **Next action:** await explicit authorization before commit/push or any other task.

---

## 2026-12-11 - Entry 19: Pass 5 Batch 2 - Render-loop & DOM-write optimizations (recovery, verification, delivery)

- **Objective:** recover and finish the partially implemented Pass 5 Batch 2 started in the previous session (no restart, no discarded work): (1) gate per-frame context-toolbar/dimension-label DOM reads and writes, (2) gate the city day/night lighting block and lamp/window emissive writes behind a cache key, (3) skip `OutlinePass` when nothing is selected, plus the new browser performance test file.
- **Recovered state:** `main` at `e071bedb4ec15177f062f9e7f45d9418d6f7115d`, working tree already contained the `js/app.js` optimization diff (178 insertions / 83 deletions) and the untracked `tests/browser/performance.test.js` (T1-T3, with the previously adjusted T1 assertion). All of it was preserved; nothing was reimplemented.
- **Changes in `js/app.js` (as recovered, plus one fix found during validation):**
  - `updateDimensionLabel()` / `updateContextToolbarPosition()`: visibility, text, class and `left/top` style writes are now written only when the value actually changes; canvas `getBoundingClientRect()` and toolbar `offsetWidth/offsetHeight` are cached (invalidated by `window.resize` and a `ResizeObserver` on the canvas container); the per-frame work is gated by a camera/item/viewport key. The document itself never scrolls (`body { overflow: hidden }`, fixed-height grid), so a cached rect cannot go stale; `git diff` shows no other rect readers were removed.
  - `updateContextToolbarState()` is now called only when `moveArmed` changes (it is also still called directly from the Move button handler and from selection), so the Move button's active state stays in sync.
  - City lighting: sun/hemisphere/ambient intensity, sun position, fog/sky colours, window-glow emissives and interior lamp emissives are recomputed only when a cache key changes. The key covers every input the block reads: `cityTime`, `timeAuto`/`lightPreset`, `cityScale` and `prefers-reduced-motion` (the last two were added in this session - see fix below). The city-scale per-lamp variation loop is unchanged and still runs every frame by design.
  - `tick()`: `outlinePass.enabled = outlinePass.selectedObjects.length > 0` immediately before `composer.render()` when `state.postFX` is on (vendor `OutlinePass.render()` already early-returns on an empty selection; this additionally skips the pass in the composer loop). `outlinePass` was added to the `?debug` hook so tests can observe it.
- **Fix made during validation (genuine, minimal):** with the recovered key (`cityTime` + time/preset only) a frozen-time (`timeAuto=false`, e.g. a project restored with a lighting preset) city -> interior round trip left the interior street lamps holding the city variation-loop values forever, because the interior lamp branch inside the gated block never re-ran. The key now also includes `state.cityScale` and the reduced-motion flag. Regression test `T4` added: it fails without the fix (10/10 lamps stale, max delta 0.0126) and passes with it. No existing assertion was weakened or removed anywhere.
- **Accessibility failures from the previous session - not reproducible:** `tests/browser/accessibility.test.js` was run independently three times in this session (once alone, once with `performance.test.js`, once inside the full sequential suite) - **6/6 passed every time, 0 page errors**. The original failure output was not preserved anywhere in the repo or `%TEMP%`, so the exact assertions could not be re-read. Evidence against a regression: the diff touches only toolbar/dimension-label positioning, city lighting and outline-pass gating - none of the six a11y assertions read those elements (they assert dialog semantics, dropdown keyboard navigation, RTL overflow, the reduced-motion `cityTime` freeze, label sizes/contrast), the reduced-motion time logic is unchanged, and no run produced a page error. Conclusion: **environmental/load-related flakiness in the prior session, not a regression**; no test was changed to accommodate it.
- **Paired benchmark (Batch 1 baseline `e071bed` vs this working tree):** headless Chromium + SwiftShader, 1440x900, DPR 1, fonts blocked, quality `high`, postFX on; 3 paired runs per root, 60 measured frames per scenario after 2 s warm-up; counters are deterministic per-frame averages across runs. Baseline served from a detached `git worktree` at `e071bed` (removed afterwards), same script for both roots.
  | Scenario | Metric | Baseline | Optimized |
  | --- | --- | --- | --- |
  | S1 interior + selected, stationary | toolbar/dimensionLabel DOM mutations | 1.00 /frame | **0** |
  | S1 | `getBoundingClientRect()` reads | 3.00 /frame | **2.00 /frame** (toolbar's read gone) |
  | S1 | `offsetWidth` / `offsetHeight` reads | 1.00 / 1.00 per frame | **0 / 0** |
  | S2 interior, nothing selected | DOM mutations | 1.00 /frame | **0** |
  | S2 | `OutlinePass.enabled` | true (constructor default) | **false** |
  | S3 city, frozen time (`timeAuto=false`) | `light.intensity` writes | 3.00 /frame | **0** |
  | S3 | `emissiveIntensity` writes (7 window + 10 lamp materials) | 17.00 /frame | **10.00 /frame** (city lamp variation loop kept intentionally) |
  | S4 city, auto time | light / emissive writes | 3.00 / 17.00 | 3.00 / 17.00 - **no change expected or claimed** (the key changes every frame while time advances) |
  | All scenarios | median frame time / p95 | 16.7-16.8 ms / 16.8-33.4 ms | 16.7-16.8 ms / 16.8-33.4 ms - **inconclusive**: vsync-capped at ~60 fps in this environment, so no frame-rate delta is resolvable |
  | Boot to `window.__zkr` | wall time | 4.59-4.67 s (first run 12.2 s) | 4.54-4.61 s - **noise, not a claim** |
  - Correctness alongside the numbers: scripted orbit moved the toolbar from 726.9 px to ~433 px in **both** roots (optimized at 0.1 px granularity), and the toolbar stays clamped (panel-inspector T4). Measured gains are the eliminated DOM writes/layout reads and the skipped outline pass; **no further optimizations were made**, and FPS claims are explicitly not made.
- **Files changed:** `js/app.js`, `tests/browser/performance.test.js` (new: T1 stationary DOM-write gating + orbit tracking, T2 day/night `timeAuto` + scale transitions, T3 OutlinePass gating, T4 frozen-time lamp refresh), `AI_WORK_LOG.md` (this entry).
- **Verification (all after the final edit):** `git diff --check` exit 0; `npm run check:syntax` **85 files, 0 failed**; `npm run check:types` exit 0; `npm run test:unit` **106 passed, 0 failed**; focused `node --test --test-concurrency=1 tests/browser/performance.test.js` **4 passed, 0 failed**; focused `accessibility.test.js` **6 passed, 0 failed**; focused `panel-inspector.test.js` **6 passed, 0 failed**; full sequential `node --test --test-concurrency=1 "tests/browser/*.test.js"` **91 passed, 0 failed, 0 cancelled, 0 skipped** (~519 s, exit 0), which includes all six accessibility tests.
- **Next action:** commit and push this scoped batch (`js/app.js`, `tests/browser/performance.test.js`, `AI_WORK_LOG.md` only); `OPENCODE_MIGRATION_HANDOFF.md`, `.agents/` and all unrelated work stay untouched and unstaged.

---

## 2026-12-12 - Entry 20: Phase 4 completion - multi-floor model, shader verification, WebGPU/AI decisions

- **Objective:** finish the remaining Phase 4 items only where the repository and roadmap evidence justify the work: P4-3 multi-floor model; P4-1 custom shader; P4-2 WebGPU/TSL; P4-4 AI-assisted placement.
- **P4-3 - implemented (plan-layer model):** one fixed 12 x 10 x 3.4 m room shell stays at y=0; a project has `state.floorCount` (1..`MAX_FLOORS` = 4) and `state.activeFloor`; every placed item and measurement carries an integer `floor` (legacy data = 0). Only the active floor is visible, pickable, measurable and analyzed; money totals (cost pill/panel, cost delta, live total, quote PDF) stay project-wide. Floors are switched from the canvas dock or the command palette, and add/remove-floor are intentionally outside undo history; removal is refused while the top floor holds furniture or measurements, so nothing can be lost. Undo/redo jumps to the floor an edit happened on so the result is always visible. Spatial/layout output (stats, egress, score, overlay, inspector, placed list, insights, palette object list, presentation summary, layout sheet, report) is active-floor scoped; schema v2 adds `project.floorCount` + per-item/per-measurement `floor` with a lossless v1 -> v2 migration.
- **P4-3 files:** `js/floors.js` (new pure helper: `MAX_FLOORS`, `floorOf`, `activeFloorIndex`, `activeFloorItems`); `js/project-file.js` (schema 2, migration, validation/clamping); `js/project-io.js` (capture floorCount/floors); `js/app.js` (state/placement/visibility/selection/collision/undo/restore/stats/floor API + dock wiring + i18n + debug hook); `js/measure.js` (floor-tagged measurements, per-floor visibility/list/clear/snap/restore); `js/analytics.js` (`getFloorState` with `getState` fallback); `js/inspector.js`; `js/report.js`; `js/export.js` (layout sheet scoped + floor label; quote PDF project-wide); `js/modes.js`; `js/command-palette.js`; `app.html`; `css/workspace.css`.
- **P4-3 consumer audit fix:** `js/modes.js` presentation summary still counted `state.placedItems.length` while its seats/cost were already floor-scoped; the Objects stat now uses `activeFloorItems(state)`. Regression added to `tests/unit/modes-xss.test.js`.
- **P4-1 - completed as verification of the existing production shader, no new glass/annotation shader:** the scene already renders the atmospheric sky dome through a custom `THREE.ShaderMaterial` (`makeSkyDome()`) driven by four uniforms from the same cached day/night lighting block. Added `tests/browser/shaders.test.js`: it locates that material, asserts the GLSL source, checks the compiled program's `LINK_STATUS` and program info log, and verifies night/overcast presets update `topColor`/`bottomColor` while the scene stays interactive. A new fresnel-glass replacement for the working `MeshPhysicalMaterial` transmission glass was rejected: there is no product requirement or measured problem, and replacing working standard materials is exactly the regression P4-1's acceptance criteria warn about.
- **P4-2 - deferred:** `three/webgpu` + TSL at the vendored r160 generation is a rendering-layer rewrite; the production post-processing stack (SMAA, SSAO/GTAO, OutlinePass, Bloom, OutputPass) is WebGL-only, and the roadmap requires a branch-only experiment with WebGL 2 as the production floor and no merge without a product decision. No branch was created because the deliverable cannot be verified against this main-only, static-file setup without a second full rendering path.
- **P4-4 - deferred:** the roadmap itself labels this speculative and pending a product/privacy decision, and the existing `js/analytics.js` already produces rule-based, geometry-derived advisory insights (capacity, clearance, density, efficiency, surface-without-seating) that users can act on. A placement recommender would add UI/product scope (suggestion acceptance/rejection, opt-in wording) and is not justified by the current workflow; no LLM/service was introduced.
- **Files changed in this batch:** `app.html`, `css/workspace.css`, `js/analytics.js`, `js/app.js`, `js/command-palette.js`, `js/export.js`, `js/floors.js` (new), `js/inspector.js`, `js/measure.js`, `js/modes.js`, `js/project-file.js`, `js/project-io.js`, `js/report.js`, `tests/browser/floors.test.js` (new), `tests/browser/project-file.test.js`, `tests/browser/shaders.test.js` (new), `tests/unit/floors.test.js` (new), `tests/unit/modes-xss.test.js`, `tests/unit/project-file.test.js`, `tests/unit/project-io.test.js`, `AI_WORK_LOG.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`.
- **Verification (final, after every edit):** `git diff --check` clean (only Git LF->CRLF notices for the touched text files); `npm run check:syntax` **89 files, 0 failed**; `npm run check:types` exit 0; `npm run test:unit` **115 passed, 0 failed**; focused `tests/browser/floors.test.js` **4 passed**; focused `tests/browser/shaders.test.js` **2 passed**; full sequential `node --test --test-concurrency=1 "tests/browser/*.test.js"` **97 passed, 0 failed, 0 cancelled, 0 skipped** (~540 s, exit 0).
- **Limitations (documented, not hidden):** floors are plan layers over one shell, not stacked geometry with stairs/slabs; floor add/remove is not undoable by design (removal is guarded, additions are empty); floor switching itself changes no undo history; spatial figures are per-floor while money figures are project-wide, and the UI keeps those scopes distinct; schema v2 is the first floor-aware file format and v1 files migrate to a single floor. No performance claims are made for P4-1/P4-3 - the shader test proves compilation and uniform updates, not frame-rate changes.
- **Next action:** stage only the P4 files and the two docs, commit, and push to `origin/main`.

---

## 2026-12-12 - Entry 21: P5-1 professional README and roadmap status finalization

- **Objective:** finish P5-1 (portfolio README rewrite) and make the complete roadmap's statuses, counts and remaining-work claims match the repository at `82b9e5c`. Documentation only; no product features, dependencies, frameworks or source changes.
- **Baseline verified before edits:** branch `main`; `HEAD` = `origin/main` = `82b9e5c90f86e42bd24bc287541bf07bb40495b7`; only untracked `.agents/` and `OPENCODE_MIGRATION_HANDOFF.md`; both left untouched.
- **README rewrite:** replaced the stale pre-floor README with a current product overview, audience, implemented-capability table, honest multi-floor plan-layer explanation, technology stack, module/architecture map, repository layout, static-development setup, all five npm scripts, verified 89 syntax / 115 unit / 97 sequential-browser gates at `82b9e5c`, project schema v2 + v1 migration, existing screenshots only, known limitations, documentation links, and the preserved MIT/third-party attribution.
- **Roadmap accuracy audit:** updated the header to the synchronized HEAD and 2026-12-12 re-verification; corrected the executive summary and remaining totals; marked P3-1 complete with the recorded `js/city.js` scope decision; corrected P3-2 from "Not started" to partial (four of five modules are `@ts-check` + JSDoc: `bus.js`, `ws.js`, `spatial-analysis.js`, `report.js`; `cost-delta.js` remains, with one `Element.dataset` error when `checkJs` is enabled); marked P5-1 complete; refreshed P5 items, critical path, priority order, risks, completion definition and honest flags; removed stale 5,048-line, 81/104/73 and unpushed-HEAD claims.
- **Engineering decisions:** P3-1 is closed rather than left indefinitely "in progress" because the only remaining named target (`js/city.js`) is coupled to `districtsBuilt`, the entity registry, scene ownership and disposal, and the extraction would be a high-risk change with no isolated boundary or measured benefit; the decision and residual risk are documented. P3-2 was not implemented in this batch because the task is documentation finalization and the remaining work is a separate typing change; its exact one-annotation scope is recorded instead. P4-2 WebGPU/TSL and P4-4 AI placement remain deferred for the previously recorded product/architecture reasons.
- **Files changed in this batch:** `README.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`, `AI_WORK_LOG.md` (this entry).
- **Checks:** documentation changes do not touch application source or tests; the full 9-minute browser suite was not rerun because no behaviour changed. Reused the last verified full-suite result at `82b9e5c` (syntax 89/0, types clean, unit 115/0, browser 97/0). `npm run check:types` re-run clean; Markdown links and referenced assets checked against the working tree.
- **Remaining work (accurate):** P3-2 `cost-delta.js` typing; P3-3 typed `ctx`; P3-4 shared constants; P3-5 ESLint/Prettier/ADRs; P5-2 architecture diagram/ADRs; P5-3 demo video; P5-4 performance methodology page; P5-5 `ATTRIBUTION.md`; P5-6 issue/PR workflow. New recommendations NEW-2 (Batch 3 record) and NEW-3 (clutter cleanup, authorization required) remain.
- **Next action:** stage only `README.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md` and `AI_WORK_LOG.md`, commit, push to `origin/main`, and verify HEAD synchronization.

---

## 2026-12-12 - Entry 22: P3-2 completion - cost-delta JSDoc typing

- **Scope:** complete the last untyped module in the P3-2 set without changing runtime behaviour.
- **Change:** added `// @ts-check` to `js/cost-delta.js`; declared `CostItem`, `CostSnapshot`, `CostChange` and `CostDeltaCtx` typedefs; narrowed the pill and its child elements to `HTMLElement` so the existing `dataset` write type-checks; typed `prev` and the timer handle. No logic, selectors, text or event flow changed.
- **Verification:** `npm run check:types` exit 0; focused `node --test --test-concurrency=1 tests/unit/cost-delta.test.js` **7 passed, 0 failed**; `git diff --check` clean.
- **Files:** `js/cost-delta.js`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`, `AI_WORK_LOG.md`.
- **Next action:** commit and push this independently verified batch.

---

## 2026-12-12 - Entry 23: P3-3 typed workspace context

- **Scope:** give the app.js -> workspace seam one documented type instead of the loose local `WorkspaceContext` copy in `ws.js`. Audited every `ctx.*` read/write across `workspace.js`, `ws.js`, `inspector.js`, `measure.js`, `modes.js`, `command-palette.js`, `spatial-overlay.js`, `analytics.js` and `cost-delta.js` first.
- **Change:** new type-only `js/context-types.js` defines `WorkspaceContext`, `WorkspaceState`, `PlacedItem`, `SpatialAnalysis`, `MeasureApi`, `CostBreakdown`, `EgressReport` and related records from actual usage (Three.js handles stay opaque because Three.js is vendored without npm types). `workspace.js` is now `@ts-check` with `@param {WorkspaceContext} ctx`; `ws.js` imports the shared `IssueRecord`/`WorkspaceContext`; the ctx-consuming module entry points carry the same JSDoc param; `cost-delta.js` item/map keys widen to `string | number` to match real placed-item ids; `report.js` gains the missing jsPDF `save` type. No runtime code changed.
- **Verification:** `npm run check:types` exit 0 (workspace.js now checked against the interface); `npm run check:syntax` **90 files, 0 failed**; `npm run test:unit` **115 passed, 0 failed**.
- **Files:** `js/context-types.js` (new), `js/workspace.js`, `js/ws.js`, `js/cost-delta.js`, `js/report.js`, `js/analytics.js`, `js/measure.js`, `js/modes.js`, `js/spatial-overlay.js`, `js/command-palette.js`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`, `AI_WORK_LOG.md`.

## 2026-12-12 - Entry 24: CI reload-persistence repair and P3-4 shared constants

- **CI failure:** the runs for `82b9e5c` through `3ffcba9` failed in "Run browser tests" with exactly two failures: `tests/browser/app.test.js` ("wall-snapped furniture retains exact coordinates across reload, undo, and redo" — the shelf was `undefined` after reload) and `tests/browser/egress.test.js` ("egress overlay renders geometry-derived paths..." — `afterReload` did not match `afterUndo`). The latest run (`48984747042`) took 45m47s and passed 95 of 97 tests.
- **Root cause:** both tests reload about 700 ms after a mutation and depend on the 500 ms debounced `saveProjectToStorage()` write. In headless Chrome that timer can be delayed past the reload, so the new document found no session and rebuilt the default template. The failure is a lost pending write, not a wrong assertion.
- **Fix:** `js/app.js` flushes a pending debounced write synchronously on `pagehide` via `flushPendingProjectSave()`. The pending timer handle is the only state, and the flush clears it before writing, so a reload or tab close inside the debounce window saves once and cannot double-write. The last change is no longer lost. No test, assertion, timeout or workflow file was changed.
- **P3-4 completion (unfinished working-tree work from the earlier session):** kept `js/constants.js` and `tests/unit/constants.test.js` and finished the migration: `js/report.js` builds the report verdict, severity pills and legend swatches from `SEVERITY_HEX` instead of duplicated literal hex. The only remaining file-local copies are CSS design-token fallbacks in `app.js`, which are not the severity or cost palette.
- **Verification:** `npm run check:syntax` **92 files, 0 failed**; `npm run check:types` exit 0; `npm run test:unit` **118 passed, 0 failed**; both formerly failing browser tests pass individually; full sequential `node --test --test-concurrency=1 "tests/browser/*.test.js"` **97 passed, 0 failed, 0 cancelled, 0 skipped** (631 s, exit 0); `git diff --check` exit 0.
- **Files:** `js/app.js`, `js/report.js`, `js/analytics.js`, `js/measure.js`, `js/spatial-overlay.js`, `js/constants.js` (new), `tests/unit/constants.test.js` (new), `ZKR_ATELIER_COMPLETE_ROADMAP.md`, `AI_WORK_LOG.md`.
- **Next action:** review the working tree (nothing committed or pushed). Next roadmap item is P3-5 (ESLint/Prettier/ADRs).

## 2026-12-12 - Entry 25: CI follow-up - undo/redo now schedule a session save

- **Evidence:** push run `48996483334` (`b69dfed`) still failed, now 96/97, on the same `egress.test.js` assertion (`afterReload !== afterUndo`).
- **Root cause:** `undo()` and `redo()` mutate the project but did not call `flashSaveStatus()`, so they never scheduled a session write. On a slow runner the pending write from the previous action fired before the undo click and stored the pre-undo state; the reload then restored that stale state. The unload flush could not help because no save was pending.
- **Fix:** `undo()` and `redo()` now call `flashSaveStatus()` after their mutation, exactly like `pushHistory()`. The next save (debounced or unload flush) therefore writes the post-undo state.
- **Verification:** a slow-timing probe that lets the debounced save land before undo, then reloads immediately with no wait, now returns the same egress distance before and after reload; `tests/browser/egress.test.js` overlay test 1/1; `tests/browser/app.test.js` reload test 1/1; `npm run check:syntax` 92/92; `npm run check:types` exit 0; `npm run test:unit` 118/118; `git diff --check` exit 0.
- **Files:** `js/app.js`, `AI_WORK_LOG.md`.
- **Next action:** push and confirm the remote CI run.

## 2026-12-12 - Entry 26: CI follow-up - one warm-up frame before the render loop

- **Evidence:** push run `49001264829` (`cd8de64`) passed the reload assertion and then failed the last check of the same `egress.test.js` case: `renderer.info.memory.geometries` was 318 after the toggle loop but 315 before it (a 3-geometry difference, not an egress leak).
- **Root cause:** the renderer creates some resources on first use, so `renderer.info` still changes during the first frames after load. A probe with `requestAnimationFrame` buffered read **0 geometries** right after `window.__zkr` was assigned and **397** after the first frames. A slow CI runner sampled the baseline mid-initialisation, so later frames raised the count and the equality check failed. Toggling the overlay is balanced: 311 before and after, on every sample, once the first frame has run.
- **Fix:** `js/app.js` renders one frame (`composer.render()` when post-FX is on, else `renderer.render()`) before the render loop starts, so the renderer resource set is complete before the debug hook is exposed. The overlay still disposes its geometry and material on every hide.
- **Verification:** with `requestAnimationFrame` buffered, the post-reload count is now 311 at the hook, after settling, after 8 toggles and after a further second; `tests/browser/egress.test.js` overlay test 1/1; `npm run check:syntax` 92/92; `npm run check:types` exit 0; `npm run test:unit` 118/118.
- **Files:** `js/app.js`, `AI_WORK_LOG.md`.
- **Next action:** push and confirm the remote CI run.

## 2026-12-13 - Entry 27: P3-5 lint, format and ADRs

- **Scope:** add the P3-5 tooling and decision records while the CI run for `08c062c` was in progress. No runtime code, test assertion or workflow test step changed.
- **Added:** `eslint.config.js` (ESLint 9 flat config; recommended rules plus `eqeqeq`, `no-empty` and `no-constant-condition`; `no-unused-vars` as a warning; `no-useless-escape` and `no-empty-pattern` as warnings for two existing spots; vendored code, `.kilo`, `.agents` and screenshots ignored). `.prettierrc.json` (single quotes, semicolons, trailing commas, 120 columns, LF) and `.prettierignore` (reformats only `package.json`, `scripts/`, `docs/decisions/` and `.github/workflows/`). New scripts `lint`, `format`, `format:check`. CI gains a "Lint and format check" step after `npm ci`.
- **ADRs:** `docs/decisions/README.md` index plus 0001 vanilla JS/Three.js with no build, 0002 vendored Three.js r160 with an import map, 0003 the four quality tiers with downgrade-only auto adjustment, 0004 disposal ownership, 0005 the lint/format scope and its reason.
- **Verification:** `npm run lint` 0 errors, 12 warnings; `npm run format:check` pass; `npm run check:syntax` 92 files/0 failed; `npm run check:types` exit 0; `npm run test:unit` 118 passed; `git diff -- js tests css` empty; an accidental Prettier write to `.kilo/worktrees/hallowed-meadow/vercel.json` was reverted.
- **CI status:** run `49009256146` (`08c062c`) finished with conclusion `failure`. The failing case is still `tests/browser/egress.test.js`, "toggling egress overlay must dispose geometries cleanly": 318 after the toggle loop against 315 expected. The warm-up frame did not remove the difference on the runner.
- **Outcome (2026-12-13):** the egress geometry-count failure was fixed in `js/app.js` and `js/glb.js`, and this work was committed as `92493c9` and pushed. Entry 28 records the commits, validation and CI status.

## 2026-12-13 - Entry 28: P3-5 release - commits `92493c9` and `30844e6`

- **Scope:** finish the P3-5 batch (lint/format tooling, ADRs, geometry-count stability) and repair the one browser test that failed on the CI runner. No test assertion, timeout or workflow test step was weakened or removed.
- **Commit `92493c9` - P3-5 and geometry stability (16 files):** ESLint 9 flat config with a small rule set (recommended rules plus `eqeqeq`, `no-empty` and `no-constant-condition`); Prettier 3 config with a scoped `format:check`; `lint`, `format` and `format:check` scripts; a CI "Lint and format check" step; five ADRs plus the index in `docs/decisions/`; dev dependencies `eslint`, `@eslint/js`, `globals` and `prettier` with the commit-locked `package-lock.json`.
- **Geometry stability:** `js/app.js` primes scene geometry into a 1x1 off-screen render target before the first visible frame (frustum culling off, hidden groups shown), waits up to 3 s for the optional GLB models before the first frame, and keeps procedural fallback meshes alive across quality switches; `js/glb.js` adds `adoptFallback()`, `showChildren()`, `disposeNodes()`, `revealFallbacks()` and detaches or disposes fallbacks through `unregister()`. The egress test that reported 318 geometries against 315 now sees a stable count.
- **Startup view guard:** `viewChosen` stops the deferred startup view from overwriting a view that a caller already selected. This fixed a sequential-suite race in `tests/browser/snapping.test.js` without changing test timing.
- **Commit `30844e6` - palette command timing (1 file):** `js/command-palette.js` ran every command on the next animation frame. On the software-WebGL runner, one frame after selecting Ultra can take longer than the 30 s wait, so the command looked lost and `tests/browser/mobile-controls.test.js` timed out. A mouse click now runs the command at once; the Enter key keeps its one-frame delay so the keydown handler leaves the stack first.
- **Local validation:** `npm run lint` 0 errors/12 warnings; `npm run format:check` pass; `npm run check:syntax` 92 files/0 failed; `npm run check:types` exit 0; `npm run test:unit` 118 passed; `tests/browser/mobile-controls.test.js` + `tests/browser/accessibility.test.js` 13/13 after the palette fix; `git diff --check` clean. The full sequential browser suite passed 97/97 locally at `92493c9`, before the palette fix. The full suite was not rerun locally after `30844e6`.
- **GitHub Actions:** run `49079515733` on `92493c9` failed only `390x844: each tier can be selected from the palette even with the desktop quality rail hidden` (wait timed out; 96/97 passed). Run `49095730634` on `30844e6` passed every step: `Lint and format check`, `Check JavaScript syntax`, `Check JSDoc types`, `Run unit tests` and `Run browser tests`.
- **Git state:** `main` = `origin/main` = `30844e64582a4f5764dae96b13316699ceacec74`; no force push. Untracked `.agents/` and `OPENCODE_MIGRATION_HANDOFF.md` were left untouched.
- **Files:** commit `92493c9`: `.github/workflows/ci.yml`, `AI_WORK_LOG.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`, `js/app.js`, `js/glb.js`, `package.json`, `package-lock.json`, `.prettierignore`, `.prettierrc.json`, `eslint.config.js`, `docs/decisions/README.md` and ADRs 0001-0005. Commit `30844e6`: `js/command-palette.js`.
- **Next action:** Phase 3 is complete. Next roadmap item is P5-2 (architecture diagram + ADRs), which can now use the accepted `docs/decisions/` records.

## 2026-12-14 - Entry 29: v1.0.0 finalization - import XSS hardening and repository cleanup

- **Scope:** finalization batch after the independent audit. No features, no refactor, no architecture change and no dependency change.
- **Root cause:** `js/project-file.js` validation errors include the raw furniture `type` (and duplicate `id`); `js/project-io.js` passes that text to `showToast`; `showToast` stores it in `notificationLog`; `renderNotifications()` inserted every stored message with `innerHTML`. Separately, `js/inspector.js` built issue controls with `data-id="${b.id}"` and `data-id="${a?.id}"` from imported ids. A crafted project JSON could therefore inject markup and execute script when imported (notification path) or when its collision record was opened (inspector path).
- **Fix:** notification entries are built with `createElement`/`textContent` and `replaceChildren`, so messages are inert text. The two imported ids in inspector issue controls now use the existing `esc()` helper. Toast text was already `textContent`.
- **Regression tests:** `tests/browser/project-file.test.js` adds "unknown furniture types containing markup stay inert in the notification log"; `tests/browser/inspector-interaction.test.js` adds "T5: imported item ids containing markup stay inert in inspector issue controls". Both drive the normal `#loadProjectJsonInput`, assert no execution and no injected `<img>`, assert the rejection leaves the project unchanged, and confirm the inspector still selects the imported object.
- **Cleanup:** removed `.kilo/worktrees/hallowed-meadow/` (108 tracked files, 8.7 MB). It was a stale duplicate unchanged since `8ff92a5`, its worktree gitdir pointed at `C:/Users/DELL/...` (non-existent on this machine), and no source, test, deployment or documentation process referenced it. Added `.kilo/worktrees/` to `.gitignore`. The nine root PNGs were not deleted because their purpose was not confirmed; seven have no tracked references.
- **Local validation:** `npm ls --depth=0` clean; `npm audit` 0 vulnerabilities; `npm run check:syntax` 92 files/0 failed; `npm run check:types` exit 0; `npm run lint` 0 errors/12 warnings; `npm run format:check` pass; `npm run test:unit` 118/118; sequential browser suite 99/99; `git diff --check` clean; `/` and `/app.html` served with HTTP 200.
- **GitHub Actions:** run `49262891503` on `56af0d4` passed all steps on attempt 2: `Lint and format check`, `Check JavaScript syntax`, `Check JSDoc types`, `Run unit tests` and `Run browser tests`. The first attempt passed 97/99 and timed out two pre-existing `page.click` waits (`inspector-interaction` T1 and `panel-inspector` T1) while the runner took ~70 minutes for the browser step; no code changed, and the rerun passed 99/99.
- **Git state:** commits `04e50a4` (security fix, cleanup) and `56af0d4` (worktree ignore) were pushed without force. This documentation commit is tagged `v1.0.0`; `main` and `origin/main` match it. The five historical commits carrying Codebuff trailers were not changed. Untracked `.agents/` and `OPENCODE_MIGRATION_HANDOFF.md` remain untouched.
- **Files:** `js/app.js`, `js/inspector.js`, `tests/browser/project-file.test.js`, `tests/browser/inspector-interaction.test.js`, `.gitignore`, `.kilo/worktrees/hallowed-meadow/**` (deleted), `README.md`, `ZKR_ATELIER_COMPLETE_ROADMAP.md`, `AI_WORK_LOG.md`.
- **Next action:** freeze. P5-2 to P5-6 remain optional portfolio work, not release blockers.
