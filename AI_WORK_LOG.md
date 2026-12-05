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
