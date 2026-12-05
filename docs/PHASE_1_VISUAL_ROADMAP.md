# ZKR Atelier — Phase 1 Visual Roadmap (Batch 0: Baseline & Research)

**Date:** 2026-12-02
**Repository:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live demo:** https://zkr-atelier.vercel.app
**Status:** Research and planning only. **No renderer, assets or application code were changed in this batch.**

Evidence labels: **[Measured]** = taken from the executed local browser probe; **[Verified]** = read from source or official publisher page; **[Estimate]** = planning estimate; **[Manual procedure]** = proposed for the user's hardware; **[Unverified]** = not yet tested.

---

## 1. Visual target and design direction

**Target:** a polished browser-native architectural concept-planning tool — credible lighting, believable materials and clean presentation, while remaining fast and editable. This is **not** a BIM/CAD replacement and not a gaming scene.

Design direction:
- Keep the existing mineral / terracotta editorial identity.
- Improve realism through lighting and materials rather than more geometry.
- Preserve the diagrammatic clarity of analysis overlays, labels and clearances.
- Keep the current 12 × 10 m room, furniture catalog, collision rules, undo/redo, exports and localStorage compatibility unchanged.

## 2. Current graphics pipeline findings

**[Verified]**

| Area | Current implementation |
|---|---|
| Engine | Vendored Three.js r160 (`js/vendor/three/three.module.min.js`, header `Copyright 2010-2023 Three.js Authors`, version marker `160`). No bundler, no framework. |
| Renderer | `WebGLRenderer({ antialias: true, alpha: false })`, pixel ratio capped at 2, `SRGBColorSpace`, `ACESFilmicToneMapping`, exposure 1.05 (`js/app.js:206-213`). |
| Shadows | Enabled, `PCFSoftShadowMap`; 2048 / 1536 / 1024 / 512 shadow maps by quality tier (`js/app.js:209-210, 417-428`). |
| Quality tiers | `ultra/high/medium/low` change pixel ratio, shadow size, SSAO kernel and bloom; adaptive downgrade exists (`js/app.js:416-455`). |
| Post-processing | `EffectComposer` chain: `RenderPass` → `SSAOPass` → `OutlinePass` → `UnrealBloomPass` → `OutputPass` (`js/app.js:362-389`). `state.postFX` can bypass the composer. |
| Lighting | Eight lights in default interior (hemi/sun/fill/pendants); ten in restaurant/city scenes. Day/night presets and brand-tinted signage glow exist. |
| Materials | `MATERIALS` library uses flat-colour `MeshStandardMaterial` / `MeshPhysicalMaterial` (oak, concrete, marble, glass, fabric, etc.) with roughness/metalness/transmission but **no texture maps** (`js/app.js:50-65`). |
| Procedural textures | Canvas-generated textures for signage, windows and city noise/checker surfaces (`js/app.js:691-820, 1313-1755`). These are the main source of the "checkerboard" look. |
| Furniture | `ITEM_CATALOG` factories build all furniture procedurally (`js/app.js:2603+`). Footprints/radius are derived from generated meshes; any GLB swap must preserve that contract. |
| City | Procedural buildings, roads, sidewalks, trees and district data (`js/app.js:747-2047`). No moving traffic/pedestrians (source states street is deliberately still). |
| Asset loading | **No `GLTFLoader`, `TextureLoader`, HDRI loader or asset manifest currently used.** Everything is generated in code. |
| Render loop | `tick()` calls `controls.update()`, per-frame DOM tracking, composer or direct render (`js/app.js:4732-4850` region; shifted after Phase 0 edits). |

**Conclusion:** the rendering foundation is modern enough for a strong visual upgrade. The weak point is content/lighting, not the engine choice.

## 3. Performance baseline

### 3.1 Measurement setup

**[Measured]** Local Playwright + Chromium, headless, `--enable-unsafe-swiftshader`, viewport 1440 × 900, static local server, Google Fonts blocked. This is **software-rendered headless Chrome**, not the user's Ryzen 5 5650U / 16 GB integrated-GPU laptop. Absolute FPS numbers here are a **relative baseline for this environment only**.

Method:
1. Start the existing test server (`tests/browser/helpers/server.js`).
2. Open `/app.html?debug`; wait for `window.__zkr`.
3. Record navigation timing, scene traversal counts, renderer info, pixel ratio and tone mapping.
4. Accumulate draw calls with `renderer.info.autoReset = false` over two animation frames.
5. Count `requestAnimationFrame` callbacks over ~1.2 s as a rough frame-rate indicator.
6. Repeat for default interior, restaurant template and city view.

### 3.2 Measured values

| Scenario | Objects | Meshes | Lights | Geometries | Textures | Draw calls (2 frames) | Triangles (2 frames) | rAF/s | Approx FPS (headless) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Interior, default café | 1,399 | 1,173 | 8 | 554 | 24 | 4,618 | 244,710 | ~14 / 1.22 s | ~11.5 |
| Interior, restaurant | 1,431 | 1,198 | 10 | 555 | 24 | 4,618 | 244,710 | ~15 / 1.26 s | ~11.9 |
| City view | 1,431 | 1,198 | 10 | 1,137 | 52 | 4,618 | 100,886 | ~11 / 1.28 s | ~8.6 |

Other measured values: `pixelRatio = 1` in headless; tone mapping enum `4` (ACESFilmic); exposure `1.05`; shadows enabled with type `2` (PCFSoft); DOMContentLoaded ~6.95 s; `load` ~7.14 s; time until `window.__zkr` available ~7.36 s. No uncaught page errors.

**Caveats:** draw-call figures include all composer passes accumulated across two frames; the counter is not a single-forward-render count. rAF counts indicate browser frame pacing under SwiftShader, not GPU performance on the target laptop. Texture memory in bytes was not measurable via `renderer.info`.

### 3.3 Reproducible manual procedure on the target laptop

**[Manual procedure]**
1. Open `http://localhost:<port>/app.html?debug` in Chrome on the Ryzen 5 5650U laptop.
2. Press F12 → Performance, record 10 s while orbiting the default scene; record average FPS and main-thread time.
3. In Console: `__zkr.renderer.info.autoReset=false; __zkr.renderer.info.reset();` then wait two frames and read `__zkr.renderer.info.render.calls` and `.triangles`.
4. Repeat for restaurant template and city view.
5. Record DevTools Memory/Performance monitor JS heap and GPU process memory if available.
6. Compare after each Phase 1 batch; require no sustained regression beyond the agreed budget.

## 4. HDRI / image-based lighting strategy

**Why:** current lighting is entirely synthetic; IBL is the single highest-impact free visual upgrade for glass, metal, plaster and furniture.

Approach:
1. Add `RGBELoader` (or `EXRLoader`) and `PMREMGenerator` from the vendored Three.js addons.
2. Load a small local HDRI, generate an environment texture, assign to `scene.environment`; keep `scene.background` as the current procedural sky unless a background preset is explicitly wanted.
3. Keep ACES tone mapping and reduce exposure slightly if highlights blow out.
4. Provide a fallback: if the HDRI fails to load, retain the current lights and mark the quality tier accordingly.

**Pilot asset (license and size verified):** Poly Haven `studio_small_08`:
- 1K HDR: **1,508,872 bytes** (~1.5 MB) — suitable first choice.
- 2K HDR: **5,930,381 bytes** (~5.9 MB) — optional high tier.
- 4K/8K/16K are 23 MB / 91 MB / 319 MB and are **not recommended** for this project.

Format: `.hdr` (equirectangular). Integration: `RGBELoader` → `PMREMGenerator.fromEquirectangular()` → `scene.environment`.

## 5. PBR material strategy

**Why:** `MATERIALS` currently has correct roughness/metalness values but no maps; flat colours read as "procedural demo".

Approach:
1. Add a small local PBR library with 1K JPG/PNG maps from ambientCG or Poly Haven.
2. Start with three materials: honed concrete/stone floor, warm wood, and neutral fabric. Later: marble, brushed metal, glass.
3. Use `map`, `normalMap`, `roughnessMap` and optionally `aoMap`; keep existing colour values as tint.
4. Prefer 1K for web; 2K only for large hero surfaces. Convert KTX2/Basis only if measurable benefit justifies tooling.
5. Keep a flat-colour fallback material for every mapped material.

**Asset types:** ambientCG PBR sets (Color, NormalGL, Roughness, Metalness, AO), 1K–2K, JPG/PNG. Exact per-asset file sizes must be checked on the download page before integration; **[Estimate]** 1K map sets typically ~1–4 MB total.

## 6. Furniture asset strategy

**Why:** current furniture is convincing as massing but not photoreal; GLB models can add realistic silhouettes.

Constraint [Verified]: `ITEM_CATALOG` factories return meshes whose bounding boxes feed `getFootprintRadius()` / `getFootprintDims()`. A GLB replacement must preserve those measured footprints, collision behaviour and snapshots/undo compatibility.

Approach:
1. Begin with **self-modelled or CC0 low-poly GLB** for 1–2 high-visibility items only (e.g., dining chair and round table).
2. Load via `GLTFLoader`; measure bounding box; register footprint explicitly; keep the same catalog key, name, price, seats and category so saved projects remain compatible.
3. Use instancing for repeated chairs/pendants if draw-call budget allows.
4. Never replace all factories at once; keep procedural fallbacks.

Sources:
- **Kenney** CC0 low-poly kits (verified via Khronos official README). GLB/OBJ, typically small **[Estimate: tens–hundreds KB per model]**. Good for coherent placeholders, not photoreal hero objects.
- **Blender** (GPL tool, exported artwork is yours) for 2–4 custom optimized GLB pieces.
- **Khronos glTF Sample Assets** for loader/PBR testing only; **per-model licenses vary**, check each model directory.
- **Poly Haven** also offers CC0 glTF models; license verified, per-asset size via API.

**Decision:** GLB models are **not** part of the first visual pilot — they carry collision/footprint risk. They are the second pilot.

## 7. Asset license and attribution ledger

| Source | License (verified from official page) | Attribution | Commercial use | Formats / notes |
|---|---|---|---|---|
| Poly Haven — https://polyhaven.com/license | **CC0 1.0** | Not required; credit appreciated; do not claim authorship | Yes | HDRI `.hdr/.exr`, PBR textures, some GLB. API requires descriptive User-Agent; API ToS separate. |
| ambientCG — https://ambientcg.com/license | **CC0 1.0 Universal** | Not required; suggested text available | Yes | 1K–8K PBR map sets, JPG/PNG, HDRIs. |
| Kenney — https://kenney.nl/assets (via Khronos README) | **CC0** | Not required; keep pack `LICENSE.txt` | Yes | Low-poly 3D kits, GLB/OBJ. |
| Khronos glTF Sample Assets — https://github.com/KhronosGroup/glTF-Sample-Assets | Repository **CC BY 4.0**; **per-model licenses vary** | Per model; check model README | Per model | GLB/glTF; testing reference, not a general content library. |
| Blender — https://www.blender.org/about/license | Software GPL; exported artwork is yours | None for exported models | Yes | Author/optimize GLB models yourself. |
| Google Fonts (already used) | Mostly SIL OFL 1.1 | None in designs; keep OFL files if self-hosting | Yes | Current project uses remote Google Fonts. |

**Rule:** maintain an `ATTRIBUTION.md` ledger with URL, license, download date and any per-model credit before shipping any asset.

## 8. Performance budget (proposed targets)

| Metric | Baseline (headless, relative) | Target after Phase 1 |
|---|---|---|
| HDRI payload | 0 | ≤ 1.5 MB pilot; ≤ 6 MB high tier |
| New PBR textures | 0 | ≤ 8 MB total at 1K |
| Additional GLB models | 0 | ≤ 1 MB per model, ≤ 4 models total |
| Draw calls | ~2,300/frame equivalent (accumulated) | No sustained increase >15% without documented benefit |
| Textures in renderer.info | 24 interior / 52 city | +≤ 20 for pilot |
| Frame pacing | ~11–12 fps headless interior | No regression on the same headless setup; real-laptop FPS to be measured manually |
| Initial load | ~7.4 s headless to debug hook | No material regression; lazy-load non-critical assets |
| Fallback | n/a | Every new visual feature must degrade gracefully |

These are **targets to verify**, not claims.

## 9. Implementation batches (Phase 1, not yet approved)

| Batch | Scope | Risk | Verification |
|---|---|---|---|
| 1 — Environment pilot | One 1K HDRI, PMREM, fallback; no material/model changes | Low | 29 tests, syntax, before/after screenshots, baseline metrics |
| 2 — Material pilot | 2–3 PBR material presets applied to floor/walls or furniture; flat fallbacks | Low–Medium | Tests, screenshots, texture count, load time |
| 3 — Furniture pilot | 1–2 GLB items with explicit footprint registration; no catalog breaking changes | Medium | Placement, collision, undo/redo, save/load compatibility |
| 4 — City & polish | Facade materials, instanced greenery, post-processing tuning, lazy manifest | Medium | Full regression, manual laptop benchmark |

Do not implement all batches at once. Each batch must preserve the existing 29 tests and functionality.

## 10. Recommended first visual pilot

**Pilot A (recommended): HDRI + two PBR materials.**
- One Poly Haven 1K HDRI (`studio_small_08` or equivalent), local `.hdr`, PMREM environment, no background change.
- Two ambientCG/Poly Haven 1K PBR sets: honed concrete/stone floor and warm wood furniture.
- Flat-colour fallbacks and a quality-tier gate.
- No GLB models yet: avoids disturbing footprint/collision/save compatibility.
- Expected result: visibly better reflections and material depth with minimal code change and <8 MB added payload.

**Pilot B (after A passes):** one or two optimized GLB furniture items with explicit footprint registration, same catalog keys, full placement/undo/save tests.

## 11. Risks and fallback strategies

| Risk | Mitigation |
|---|---|
| HDRI load failure | Keep current lights; set `scene.environment` only on success; log warning. |
| PBR maps look flat or tinted incorrectly | Use sRGB for colour maps, linear for normal/roughness; expose tint multipliers; keep flat fallback. |
| GLB changes footprint/collision | Measure bounding box explicitly; write regression tests for placement and undo/redo; keep procedural factory fallback. |
| More draw calls / texture memory | 1K maps, instancing, lazy loading, quality tiers; compare against baseline after each batch. |
| Visual identity drift | Keep mineral/terracotta palette and analysis overlays unchanged; review screenshots against current landing page. |
| Licensing mistakes | Per-asset ledger, prefer CC0, verify each model directory for Khronos/Sketchfab. |
| WebGPU temptation | No migration; WebGPU/TSL remains a separate optional experiment after Phase 1. |

---

**Decision:** keep vanilla Three.js and the current architecture. Start with Pilot A only, after explicit approval. This roadmap contains research and measurements only; no renderer, assets or application code were changed.

---

## 12. Batch 1 implementation record — HDRI / IBL pilot (completed)

**Status:** implemented and verified locally. No PBR textures or GLB furniture were added. No renderer replacement or framework change occurred.

### Asset

- **Path:** `assets/hdri/studio_small_08_1k.hdr`
- **Source:** Poly Haven `studio_small_08`, https://polyhaven.com/a/studio_small_08
- **Direct URL:** https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_08_1k.hdr
- **License:** CC0 1.0 (commercial use allowed, attribution not required), https://polyhaven.com/license
- **Record:** `assets/hdri/README.md` contains source, license, format, size, MD5 and SHA-256.
- **Format:** Radiance RGBE equirectangular HDR, 1K.
- **Actual size:** 1,508,872 bytes; MD5 `de3ba64222895aca876b1d1c2e0cf81a` (matches Poly Haven API); header `#?RADIANCE` verified after download.

### Loader and PMREM

- Vendored `js/vendor/three/jsm/loaders/RGBELoader.js` from official Three.js r160 examples, with an MIT license header added (Three.js Authors, 2010-2023). Syntax-checked.
- New module `js/environment.js` loads the local HDRI with `RGBELoader`, generates one PMREM environment with `THREE.PMREMGenerator`, assigns it only to `scene.environment`, and disposes the source HDR immediately after PMREM generation.
- The visible background, sky dome and city presentation are untouched.
- The request/PMREM work is deferred until after the first rendered frame plus 250 ms, so workspace initialization is not blocked.
- `scene.environment` is the only environment source; no external runtime URL is used.

### Visual calibration

Initial direct `scene.environment` use noticeably washed out the mineral palette. r160 has no `scene.environmentIntensity`, so the pilot uses a subtle per-material `envMapIntensity = 0.1` (with original values tracked and restorable) and a small exposure trim from 1.05 to 0.945 while the environment is active. No material definitions in `MATERIALS` were changed. New materials receive the same trim on `layout`/`itemchange` events.

### Files changed in Batch 1

| File | Purpose |
|---|---|
| `js/environment.js` | New HDRI/PMREM environment module with fallback, quality gating and disposal |
| `js/app.js` | Import/init environment, expose status through `state.environmentStatus`, hook quality changes, dispose on unload |
| `js/vendor/three/jsm/loaders/RGBELoader.js` | Official r160 loader (MIT) |
| `assets/hdri/studio_small_08_1k.hdr` | Approved CC0 1K HDRI |
| `assets/hdri/README.md` | Asset license/provenance record |
| `tests/browser/environment.test.js` | Browser tests for load, duplicate-init guard, quality gating, fallback and disposal |
| `docs/PHASE_1_VISUAL_ROADMAP.md` | This implementation record |

### Fallback and lifecycle

- Missing file, HTTP failure, parse failure or PMREM failure: existing lights and background remain, exposure/material intensities are restored, status becomes `fallback`, no unhandled rejection, no retry loop.
- `low` quality tier disables the environment (`disabled-low`) without regenerating it; higher tiers restore the already-generated PMREM texture.
- `dispose()` removes `scene.environment`, restores exposure and material intensities, disposes the PMREM texture and resets the singleton.

### Visual validation

Compared before/after screenshots in the real browser at 1440 × 900:
- **Default interior:** slightly more neutral, even lighting on walls/floor; terracotta accents and analysis overlays unchanged; no washed-out palette after calibration; background unchanged.
- **Restaurant:** same subtle lighting change; catalog/UI unchanged.
- **City:** slightly brighter building massing; road/ground composition unchanged.
- **Camera/orbit and first-person:** interactions still work; no visual artifacts observed. First-person may trigger the existing adaptive-quality downgrade under headless software rendering, which disables the environment as designed.

### Performance (same headless methodology as the baseline)

| Scenario | Before (calls / 2 frames, fps headless) | After | Notes |
|---|---|---|---|
| Interior default | 4,612 / 10.3 | 4,606 / 9.4 | +1 texture (PMREM); draw calls and triangles effectively unchanged |
| Restaurant | 4,794 / 10.1 | 4,788 / 11.2 | headless FPS noisy |
| City | 4,912 / 14.8 | 4,934 / 17.7 | headless FPS noisy |

Time to `window.__zkr` was ~7.8 s before and ~10.9 s after in one run, but a paired blocked/unblocked HDRI run gave 8.5 s (blocked) vs 8.0 s (normal), indicating measurement noise. **No reliable GPU benchmark was possible** in this headless SwiftShader environment; results are not representative of the user's Ryzen 5 5650U laptop.

### Remaining issues for Batch 2

- PBR material sets are still not implemented; flat-colour materials limit the visible benefit of IBL.
- One HDRI only; no preset switcher or background environment option.
- `envMapIntensity` trim is applied by traversal plus bus events; if future materials are created outside those events, reapply explicitly.
- Real-device performance and visual comparison still required before expanding the asset set.

---

## 13. Batch 2 implementation record — PBR materials pilot (completed)

**Status:** implemented and verified locally. Only two material categories were added: light stone/concrete floor and warm wood. No GLB furniture, city redesign or renderer change.

### Architecture

- New `js/pbr.js` is the single PBR loader/registry. `applyPbr(material, kind)` is used by the existing `MATERIALS` factories (`oak`, `walnut`, `concrete`, `stone`) and the room `floorMat`, so no parallel material system was created.
- Materials are tagged with `userData.pbrKind = 'stone' | 'wood'`. On successful load the module traverses the scene and applies `map`, `normalMap`, `roughnessMap` and `aoMap`; `layout`/`itemchange` events reapply to new furniture.
- Colour maps use `SRGBColorSpace`; normal/roughness/AO use linear/no-colour space. Maps use `RepeatWrapping` with repeat 2×2 (stone) and 2×2 (wood), anisotropy 4.
- The old decorative floor seam lines (`plankGroup`, tagged `floorSeams`) are hidden only while stone PBR is active; they are restored on low quality/fallback/dispose. Stone floor tint is neutralised to `#F5F1EA` while mapped, with original colours restored on detach.
- Loading is deferred until after first frame + 250 ms. One `TextureLoader` loads four maps per set; the two sets load in parallel. A failed set disposes its partial maps and keeps flat materials.

### Assets and provenance

| Category | Asset | Source | License | Files |
|---|---|---|---|---|
| Stone/concrete floor | `floor_tiles_02` | https://polyhaven.com/a/floor_tiles_02 | CC0 1.0 | 1K JPG: diff, nor_gl, rough, ao |
| Warm wood | `oak_veneer_01` | https://polyhaven.com/a/oak_veneer_01 | CC0 1.0 | 1K JPG: diff, nor_gl, rough, ao |

Full sizes, MD5 and SHA-256 for all eight files are recorded in `assets/pbr/README.md`. Total added payload is about 3.6 MB.

### Files changed in Batch 2

| File | Purpose |
|---|---|
| `js/pbr.js` | New PBR loader, registry, quality gating, fallback and disposal |
| `js/app.js` | Integrate `applyPbr` into `MATERIALS` and `floorMat`, add `pbrStatus`, init/dispose hooks, tag floor seams |
| `assets/pbr/README.md` | Asset provenance/license/checksum ledger |
| `assets/pbr/floor_tiles_02/*.jpg` | Four CC0 1K stone maps |
| `assets/pbr/oak_veneer_01/*.jpg` | Four CC0 1K wood maps |
| `tests/browser/pbr.test.js` | Four focused browser tests |
| `tests/browser/environment.test.js` | Two timing/assertion fixes for pre-existing HDRI lifecycle tests made flaky by slower startup |

### Fallback and quality behaviour

- Any missing/failed map keeps flat materials; status becomes `fallback`, partial textures are disposed, no unhandled page error.
- `low` quality detaches maps, restores original colours and floor seams, disposes textures and sets `disabled-low`. Higher quality reloads once and reapplies.
- `dispose()` detaches maps, restores colours/seams, disposes all textures and resets the singleton.
- Original HDRI lifecycle is unchanged; PBR and IBL coexist with separate singletons/status fields.

### Visual validation

Compared before/after screenshots at 1440 × 900:
- **Default café:** floor changed from flat beige to light stone tiles with subtle grout; old dark seam overlay removed; terracotta accents, HUD and analysis overlays unchanged.
- **Restaurant:** same floor change; table tops show subtle warm wood grain; layout/UI unchanged.
- **Wood surfaces:** oak/walnut furniture shows fine grain without gloss or stretching.
- No washed-out palette, seams, stretching or unusual reflections were observed after neutralising the floor tint.

### Performance (headless SwiftShader, same methodology as baseline)

| Scenario | Before PBR (calls / 2 frames, fps) | After PBR | Notes |
|---|---|---|---|
| Interior | 4,606 / 9.4 | 4,562 / 8.7 | +8 textures (25 → 33); draw calls/triangles unchanged |
| Restaurant | 4,788 / 11.2 | 4,744 / 10.4 | FPS noisy in software rendering |
| City | 4,934 / 17.7 | 4,952 / 16.5 | city textures rise as scene loads; no hardware benchmark |

Time to `window.__zkr` was ~10.1 s after (vs ~7.8–10.9 s previously; noisy). **No reliable hardware GPU benchmark was possible**; all numbers are headless SwiftShader observations only.

### Test results

- `npm ci` OK; `npm run check:syntax` → **43 files, 0 failed**.
- `npm run test:unit` → **19 passed**.
- `npm run test:browser` → **22 passed** (18 previous + 4 PBR tests).
- `npm test` → 19 passed (unit only). Total combined: **41 tests passed**, 0 failed/skipped.
- `git diff --check` clean.

### Remaining issues for Batch 3

- Only two material categories; marble, fabric, leather and metal remain flat-colour.
- 1K maps are fixed; no per-tier resolution variants or KTX2 compression.
- AO maps rely on available UV channels; on geometries without a second UV set they may have no visible effect.
- Textures are not yet deferred per-tile or streamed; low tier disposes and reloads on upgrade.
- Real-device visual/performance verification is still required before adding more assets.

---

## 14. Batch 4 implementation record — Visual polish & lifecycle hardening (completed)

**Status:** implemented and verified at commit `08b747d20db1eeffa6886e4b593707425890a846` (parent `e7ad5fde246a394c237861c6c5946c549d8bc04e`). No renderer replacement, framework or build step was introduced.

- **Scope:** SMAA plus `ultra`-only GTAO (mutually exclusive with SSAO), deterministic facade families and instanced city greenery, lazy asset manifest, and resource-ownership/lifecycle hardening across HDRI, PBR, GLB, city and composer passes.
- **Files:** `js/app.js`, `js/city-visuals.js`, `js/asset-manifest.js`, vendored r160 GTAO/SMAA passes and shaders, `tests/browser/ao-lifecycle.test.js`, `tests/browser/city-visuals.test.js`, `tests/unit/asset-manifest.test.js`.
- **Verification:** syntax 57 files / 0 failed; 24 unit tests; 38 browser tests (sequential); `git diff --check` clean. Independent audit: `READY WITH DOCUMENTED MINOR RISKS`; both minor findings were resolved before commit.
- **Benchmark note:** the HP EliteBook numbers in `OPENCODE_HANDOFF.md` are ~2 s DPR 1 smoke measurements and are indicative only; the repeatable protocol and HiDPI limitation are documented there.
