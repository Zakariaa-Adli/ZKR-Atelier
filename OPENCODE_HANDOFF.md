# ZKR Atelier — OpenCode Handoff

## A. Current repository state

- **Project path:** `C:\Users\admin\Documents\zkr-atelier`
- **Branch:** `main`
- **HEAD:** `e7ad5fde246a394c237861c6c5946c549d8bc04e`
- **Commit status:** Uncommitted & unpushed (per safety rules).
- **Modified files (`M`):**
  - `js/app.js`
  - `js/environment.js`
  - `js/glb.js`
  - `js/pbr.js`
- **Untracked files (`??`):**
  - `AI_WORK_LOG.md`
  - `OPENCODE_HANDOFF.md`
  - `OPENCODE_MIGRATION_HANDOFF.md` (historical migration report — preserved untouched)
  - `js/asset-manifest.js`
  - `js/city-visuals.js`
  - `js/vendor/three/jsm/postprocessing/GTAOPass.js`
  - `js/vendor/three/jsm/postprocessing/SMAAPass.js`
  - `js/vendor/three/jsm/shaders/GTAOShader.js`
  - `js/vendor/three/jsm/shaders/PoissonDenoiseShader.js`
  - `js/vendor/three/jsm/shaders/SMAAShader.js`
  - `tests/browser/ao-lifecycle.test.js`
  - `tests/browser/city-visuals.test.js`
  - `tests/unit/asset-manifest.test.js`
- **Deleted files:** None.
- **Environment information:**
  - Machine: HP EliteBook 845 G8, AMD Ryzen 5 PRO 5650U, 16 GB RAM, `AMD Radeon(TM) Graphics` (Driver `31.0.21924.61`).
  - OS: Windows; Node `v24.21.0`; npm `11.19.0`; `node_modules` installed via `npm ci`.
  - Chrome: `C:\Program Files\Google\Chrome\Application\chrome.exe`.

---

## B. Work completed

### 1. City facade variation & instanced greenery (`js/city-visuals.js`, `js/app.js`, `tests/browser/city-visuals.test.js`)
- **Implementation:** Deterministic procedural facade `CanvasTexture`s (`stone`, `brick`, `plaster`, `timber`) cached in `materialCache` (4 seed buckets per family/color); 36 city/park trees batched into `InstancedMesh`es (`buildInstancedGreenery`); idempotent `disposeCityVisuals()` wired on `beforeunload`.
- **Lifecycle contract hardening (post-audit fix):**
  - `js/app.js`: `buildDistricts()` enforces a single-build-per-session `districtsBuilt` guard (no runtime city rebuild path exists).
  - `js/city-visuals.js`: Tracks `activeGreeneryGroup` and `greeneryResources` separately from `materialCache`. `disposeGreenery()` detaches `activeGreeneryGroup` from its parent before disposing greenery geometries/materials; `buildInstancedGreenery()` calls `disposeGreenery()` first so even a future rebuild call cannot duplicate greenery or leak resources, while leaving cached facade materials and external/PBR resources untouched. `disposeCityVisuals()` detaches greenery before releasing all owned resources idempotently.
- **Verification:** `tests/browser/city-visuals.test.js` (4/4 pass, including scene detachment on dispose and non-duplicating greenery replacement) + visual inspection of `city_high.png` / `city_ultra.png`.

### 2. SMAA & GTAO postprocessing integration (`js/app.js`, vendored r160 passes/shaders, `tests/browser/ao-lifecycle.test.js`)
- **Implementation:** `SMAAPass` placed after `OutputPass` (`high`/`ultra`, gated by `state.postFX`). `GTAOPass` gated exclusively to `ultra` (`ssaoPass` disabled on `ultra`, `gtaoPass` disabled on `high`/`medium`, both disabled on `low`).
- **Fixes added in this session:**
  - `js/app.js`: `setQuality()` now calls `composer.setPixelRatio(pixelRatio)` to keep all composer passes in sync with `renderer.setPixelRatio()` on HiDPI screens.
  - `js/app.js`: `resize` handler now relies on `composer.setSize(w, h)` alone (removing redundant unscaled `ssaoPass`/`outlinePass`/`bloomPass.setSize(w, h)` calls that overwrote DPR-scaled targets).
  - `js/app.js`: `beforeunload` now disposes `composer`, `ssaoPass`, `outlinePass`, `bloomPass`, `outputPass`, `smaaPass`, `gtaoPass`, plus `gtaoPass.gtaoMaterial` and `gtaoPass.blendMaterial` (omitted by upstream r160 `GTAOPass.dispose()`).
- **Verification:** `tests/browser/ao-lifecycle.test.js` (3/3 pass).

### 3. Resource lifecycle audit & leak fixes (`js/pbr.js`, `js/environment.js`, `js/glb.js`, `js/app.js`)
- **Root cause fixed:** `ao-lifecycle.test.js` originally failed with `textures grew from 53 to 58` (+1 leaked WebGL texture per `low -> high` cycle). Diagnosis via WebGL2 `createTexture`/`deleteTexture` tracing showed `pbr.js` disposing `oak_veneer_01_diff_1k.jpg` on `low` caused Three.js r160's internal `WebGLShadowMap` `MeshDepthMaterial` to retain a stale `uniforms.map.value` reference and re-upload the already-disposed texture as an orphaned WebGL texture.
- **Fixes implemented:**
  - `js/pbr.js`: Cached loaded PBR maps across `low <-> medium/high/ultra` transitions (detaching/restoring on `low` and disposing GPU textures only on `dispose()`, matching `environment.js` and `glb.js`); added `loadGeneration` token for stale async callback protection; unsubscribed `bus` listeners in `dispose()`.
  - `js/environment.js`: Saved and invoked `bus.on('layout' | 'itemchange')` unsubscribe functions in `dispose()`.
  - `js/glb.js`: Guarded `material.map.dispose()` in `dispose()` with `!material.userData?.pbrKind`.
  - `js/app.js`: Extracted `disposePlacedMesh()` for `removePlacedItem()` and `clearAll()`, guarding `m.map.dispose()` with `!m.userData?.pbrKind` so deleting furniture or switching templates (`loadTemplate`) never disposes shared PBR textures.
- **Tests added/updated:**
  - `tests/browser/ao-lifecycle.test.js`: Full 4× `Low → High → Low → Ultra → Low → High` + postFX cycle check with `WeakSet` disposed-texture reference assertion; added `removing PBR furniture and switching templates preserves shared PBR textures`.

### 4. Lazy asset manifest (`js/asset-manifest.js`, `tests/unit/asset-manifest.test.js`)
- **Implementation:** Thin 95-line registry (`ASSETS`, `createAssetManifest`) wrapping `environment.load()`, `pbr.load()`, `glb.load('chair')`, `glb.load('rect_table')` with deduplication and disposal-generation invalidation.
- **Fix added in this session:** Prevented caching `'disabled-low'`, `'loading'`, or `'pending'` statuses as `loaded: true`.
- **Verification:** `tests/unit/asset-manifest.test.js` (5/5 pass).

### 5. Benchmark methodology & real-device smoke measurements

#### A. Historical smoke measurements (indicative only)
- **Audit note:** OpenCode's independent audit confirmed these HP EliteBook numbers are useful **indicative smoke measurements**, **not** statistically rigorous performance evidence, because they used single ~2-second sampling windows (`2000 ms` per tier). Small differences between tiers (e.g., `high` 43.8 FPS vs `ultra` 44.8 FPS) must **not** be interpreted as proving a real performance advantage.
- **Setup:** HP EliteBook 845 G8, AMD Ryzen 5 PRO 5650U, 16 GB RAM, `ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)`, Chrome headless with hardware D3D11 WebGL2, viewport `1440×900`, `deviceScaleFactor: 1`, 1 run × ~2 s per tier:
  - **Interior:** `low` 55.1 FPS (18.14 ms avg, 1,260 calls/f) · `medium` 47.6 FPS (21.00 ms avg, 1,551 calls/f) · `high` 43.8 FPS (22.84 ms avg, 1,603 calls/f) · `ultra` 44.8 FPS (22.34 ms avg, 1,625 calls/f).
  - **City:** `low` 59.5 FPS (16.80 ms avg, 1,065 calls/f) · `medium` 37.7 FPS (26.53 ms avg, 2,090 calls/f) · `high` 37.4 FPS (26.75 ms avg, 2,102 calls/f) · `ultra` 39.4 FPS (25.41 ms avg, 2,098 calls/f).
- **Visual inspection:** Reviewed `interior_high.png`, `interior_ultra.png`, `city_high.png`, `city_ultra.png`.

#### B. Reproducible benchmark protocol (for future rigorous runs)
1. **Environment & power:** Record exact CPU/GPU, OS, Chrome version, driver version, plugged-in vs battery state, and Windows power mode; close background apps to avoid thermal/power-state throttling.
2. **Display & viewport:** Fix viewport (e.g. `1440×900`) and record exact `window.devicePixelRatio` / `deviceScaleFactor`.
3. **Fixed scene & camera:** Use a deterministic template/view (`cafe` interior or `city` overview) with the same camera position and `postFX` state across all runs.
4. **Warm-up:** After `environmentStatus`, `pbrStatus`, and `glbStatus` are `'ready'` (and after switching quality tier), render at least 60–120 frames (or 2–3 s) before sampling so shader compilation and render-target allocation settle.
5. **Independent samples:** Run at least 3–5 independent sampling windows (5–10 s each) per `(scene, quality)` pair, alternating or cooling between runs.
6. **Metrics to record:** Report **median** FPS and **median** + **p95** frame time (`ms`), plus `renderer.info.render.calls` (per frame), `triangles` (per frame), `renderer.info.memory.geometries`, `textures`, and JS heap / GPU memory where available.

#### C. HiDPI (`deviceScaleFactor > 1`) limitation
- Windows laptops commonly run at `1.25×` or `1.5×` display scaling. Because `high` and `ultra` cap `pixelRatio` at `2` (`medium` at `1.5`, `low` at `1`), `deviceScaleFactor > 1` increases fragment/postprocessing workload (render targets, SSAO/GTAO, Bloom, SMAA) quadratically with scale factor and can reduce FPS on `high`/`ultra` relative to `deviceScaleFactor: 1`. **No DPR 1.25 or 1.5 measurements have been taken; do not invent or extrapolate them.**

#### D. Future benchmark results template (append; do not replace Section A)
```markdown
| Date | Hardware / Power | DPR | Viewport | Scene | Tier | Runs | Median FPS | Median ms | p95 ms | Calls/f | Tris/f | Geo / Tex | Notes |
|---|---|---:|---|---|---|---|---:|---:|---:|---:|---:|---|---|
| YYYY-MM-DD | ... | 1.25 | 1440x900 | Interior | high | 5x5s | — | — | — | — | — | — / — | ... |
```

---

## C. Work in progress

None — Phase 1 Batch 4 scope is complete and verified. Only Git staging/commit (intentionally withheld per Section 3 rules) remains if the user chooses to commit.

---

## D. Technical decisions

1. **GTAO vs SSAO:**
   - **Compatibility:** Official r160 `GTAOPass` works in `EffectComposer` with `OutputPass` and `SMAAPass` and is strictly mutually exclusive with `SSAOPass`. Note upstream r160 `GTAOPass.dispose()` omits `gtaoMaterial` and `blendMaterial` (explicitly disposed in `app.js` `beforeunload`).
   - **GPU cost & integrated graphics:** On Ryzen 5 PRO 5650U Radeon Graphics (`1440×900`, DPR 1), `ultra` (GTAO 8 samples + SMAA) runs at 44.8 FPS interior / 39.4 FPS city vs `high` (SSAO + SMAA) at 43.8 FPS interior / 37.4 FPS city.
   - **Memory & complexity:** `GTAOPass` adds 3 vendored files and +6 GPU textures (3 HalfFloat RTs + DepthStencil + 2 noise textures) when enabled, without sharing a G-buffer with `SSAOPass`.
   - **Visual improvement:** Side-by-side screenshots (`interior_high.png` vs `interior_ultra.png`) show minimal/subtle visual delta; SSAO provides slightly crisper contact darkening at wall-floor seams.
   - **Decision:** Retain **SSAO** as the primary AO on `medium` and `high` (the desktop default), keep the already-implemented `GTAOPass` gated to `ultra` so existing Batch 4 work and tests remain intact, and do not expand GTAO further.

2. **Lazy asset manifest:**
   - Kept `js/asset-manifest.js` as a minimal coordination registry over existing loaders (`environment.js`, `pbr.js`, `glb.js`) rather than introducing a duplicate loader or build step. Default-scene assets still initiate deferred loading (`rAF + 250ms`) when `quality !== 'low'`; `low` skips loading until quality is raised.

3. **Resource ownership & disposal:**
   - `pbr.js` owns its 8 1K textures exclusively; furniture/template removal (`app.js`) and GLB template disposal (`glb.js`) must never dispose `m.map` when `m.userData?.pbrKind` is set.
   - `pbr.js`, `environment.js`, and `glb.js` all cache loaded assets across `low <-> high` quality transitions and release GPU resources on `dispose()`.
   - `bus.on(...)` subscriptions in `environment.js` and `pbr.js` are unsubscribed on `dispose()`.

4. **Quality tiers (`QUALITY_TIERS`):**
   - `ultra`: DPR cap 2, 2048 shadow, GTAO + Bloom + SMAA.
   - `high` (desktop default): DPR cap 2, 1536 shadow, SSAO + Bloom + SMAA.
   - `medium` (`<820px` default): DPR cap 1.5, 1024 shadow, SSAO only.
   - `low`: DPR cap 1, 512 shadow, no composer AO/Bloom/SMAA, HDRI/PBR/GLB detached.

---

## E. Test results

| Command | Status | Pass | Fail | Skip/Cancel | Notes |
|---|---|---:|---:|---:|---|
| `npm run check:syntax` | Passed (exit 0) | 57 | 0 | 0 | Verified after final code/test edits |
| `npm run test:unit` | Passed (exit 0) | 24 | 0 | 0 | Includes `asset-manifest` status caching test |
| `node --test --test-concurrency=1 tests/browser/city-visuals.test.js tests/browser/ao-lifecycle.test.js` | Passed (exit 0) | 7 | 0 | 0 | 56.32 s; ran after Entry 4 city-lifecycle edits (4 city-visuals + 3 ao-lifecycle) |
| `node --test --test-concurrency=1 "tests/browser/*.test.js"` | Passed earlier (exit 0) | 37 | 0 | 0 | 159.37 s sequential run prior to Entry 4 `city-visuals` polish (suite now has 38 browser tests total) |
| `git diff --check` | Passed (exit 0) | — | — | — | Clean whitespace/conflict markers |

**OpenCode independent audit status:** `APPROVE WITH MINOR ISSUES` — both minor issues (city visuals lifecycle contract and benchmark methodology/HiDPI caveats) are resolved in Entry 4.

---

## F. Next steps for OpenCode

1. **Review the Batch 4 diff** (`git status`, `git diff`) with the user and commit/push Phase 1 Batch 4 only after explicit user authorization.
2. **Optional Phase 1 doc wrap-up:** When authorized to commit, update `docs/PHASE_1_VISUAL_ROADMAP.md` with a Batch 4 completion record referencing the verified test counts and HP EliteBook measurements.
3. **Next roadmap phase:** Proceed to Phase 2 items prioritized in `ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md` (e.g., grid/wall snapping, project JSON save/load, or accessibility completion) once Batch 4 is committed.

---

## G. Instructions to OpenCode

- Read both `OPENCODE_HANDOFF.md` and `OPENCODE_MIGRATION_HANDOFF.md` (historical), plus `AI_WORK_LOG.md`, before making any changes.
- Inspect `git status` and `git rev-parse HEAD` first.
- Preserve all uncommitted and untracked Batch 4 work (`js/*`, `tests/*`, docs).
- Avoid repeating already-completed Batch 4 tasks; verify any claims against actual files.
- Never commit, push, reset, clean, stash, or discard user work without explicit authorization.
