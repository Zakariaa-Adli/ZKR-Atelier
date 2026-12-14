# ZKR Atelier — Complete Roadmap Reconciliation & Execution Plan

**Date:** 2026-12-08 (final integration reconciliation); status re-verified 2026-12-13
**Repository:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live demo:** https://zkr-atelier.vercel.app
**Branch:** `main`
**HEAD verified:** finalization batch complete (2026-12-14) on top of prior HEAD `66312fdd20ae8fafe45f72faa5665c4d1ba8f665` (docs sync). The application changes are in `04e50a4` (import-rendering security fix plus stale `.kilo` cleanup) and `56af0d4` (generated worktree ignore); the documentation commit that carries this line is tagged `v1.0.0`. GitHub Actions run `49262891503` passed all steps on `56af0d4` (attempt 2; the first attempt passed 97/99 with two runner-timeout `page.click` failures in existing tests, and the unchanged rerun passed).
**Parent at original reconciliation:** `5decc413c96f1b39c98f69d0d57b23e84df5f0c8`; that historical state is superseded.
**Method note:** Statuses below were re-checked against Git history, source files and executed tests on 2026-12-08, then updated on 2026-12-12 after the Phase 4 and documentation batches, on 2026-12-13 after the P3-5 and release commits, and on 2026-12-14 after the v1.0.0 finalization batch. Older line-number citations are historical unless updated.
**Method:** Read-only reconciliation of `ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md`, `docs/PHASE_1_VISUAL_ROADMAP.md`, `docs/PHASE_0_FINAL_REVIEW.md`, `docs/DEVELOPMENT_HISTORY.md`, `ZKR_ATELIER_TECHNICAL_AUDIT.md`, `README.md`, `OPENCODE_HANDOFF.md`, `AI_WORK_LOG.md`, Git history, source files, tests and assets. Claims were checked against code, not taken from reports alone.

Evidence labels: **[Verified]** = direct source/Git/test evidence in this reconciliation; **[Historical]** = documented by an earlier report; **[Estimate]** = planning estimate, not measured; **[Unverified]** = not executed/observed; **[NEW RECOMMENDATION]** = addition by this reconciliation, not in the original master plan.

---

## 1. Executive summary

- **Phases 0, 1 and 2 are complete:** commits `8481e13`, `7a86da0`, `a3c976f`, `67acf6c`, `08b747d`, `3735f76`, `c3784ff`, `49282d4`, `4598f36`, `cc8aeb5`, `ffcada6`, `77d46f1`, `5decc41`, `5b07a10` cover Phase 0, all Phase 1 batches incl. P1-R1 metadata, and all seven Phase 2 items (including measured egress). P1-R1 is [COMPLETED], not outstanding.
- **Phase 3 is complete:** P3-1 extraction is [COMPLETED] with six focused modules (`js/furniture.js`, `js/project-io.js`, `js/analytics.js`, `js/export.js`, `js/city-geometry.js`, `js/city-textures.js`; commit `055cbd7`) and a recorded decision not to extract `js/city.js` (coupled to `districtsBuilt`, entity registry, scene ownership and disposal). P3-2 is [COMPLETED]: `bus.js`, `ws.js`, `spatial-analysis.js`, `report.js` and `cost-delta.js` are `@ts-check` + JSDoc and pass `tsc --noEmit`. P3-3 is [COMPLETED]: `js/context-types.js` defines the shared `WorkspaceContext`/`WorkspaceState` shape from the members the modules actually use, and `workspace.js` is now `@ts-check` against it. P3-4 is [COMPLETED]: `js/constants.js` is the single source for the delivery/contingency rates and the severity palette (Three.js numbers, report hex, PDF RGB), consumed by `analytics.js`, `report.js`, `measure.js`, `spatial-overlay.js` and `app.js`, with `tests/unit/constants.test.js`. P3-5 is [COMPLETED] at commit `92493c9`: ESLint 9 flat config, Prettier 3 config with a scoped check, five ADRs in `docs/decisions/`, and a CI lint/format step; lint passes with 0 errors and 12 warnings and `format:check` passes. The same commit stabilises renderer geometry counts in `js/app.js` and the GLB fallback lifecycle in `js/glb.js`, and a follow-up commit `30844e6` fixes command-palette command timing. GitHub Actions run `49095730634` passed on `30844e6`, so the batch is committed, pushed and verified.
- **Phase 4 is complete except two documented deferrals:** P4-3 multi-floor plan layers and P4-1 shader verification shipped in `82b9e5c`; P4-2 WebGPU/TSL and P4-4 AI-assisted placement remain deferred by recorded product decisions. **Phase 5 has started:** P5-1 README rewrite is complete; P5-2–P5-6 remain.
- **Documentation gaps:** the README was rewritten on 2026-12-12 and no longer carries stale traffic/egress/a11y claims; the Phase 1 visual roadmap still has a Batch 4 record (`docs/PHASE_1_VISUAL_ROADMAP.md:344-351`) but no Batch 3 record; `.kilo/worktrees/` and root PNG clutter remain and need authorization before cleanup.
- **Architecture:** `js/app.js` is 5,466 lines after the P3-1 extractions and later floor, egress and geometry work; all six extracted modules pass injection/lifecycle/circular-import audits. Remaining city code has no isolated boundary with measurable benefit.
- **Verified state (2026-12-13, HEAD `30844e6`):** syntax 92/92, types clean, unit 118/118, lint 0 errors/12 warnings, `format:check` pass; sequential browser 97/97 locally at `92493c9`, and GitHub Actions run `49095730634` passed the full sequential browser suite on `30844e6`. P2-3 is implemented and must not be re-planned as future work.

---

## 2. Project architecture and constraints (preserve for every future batch)

**[Verified]**

| Area | Constraint / current implementation |
|---|---|
| Runtime | Vanilla JavaScript ES modules, no build step, static Vercel deployment (`vercel.json` sets `outputDirectory: "."`). |
| 3D engine | Vendored Three.js r160 + addons via import map in `app.html`; `three` → `js/vendor/three/three.module.min.js`, `three/addons/` → `js/vendor/three/jsm/`. |
| Entry points | `index.html` (landing + inline 2D drafter, simplified 12 × 5 m model) and `app.html` (3D workspace). |
| Orchestration | `js/app.js` owns state, scene, room/city, furniture factories/catalog, analytics, persistence, export and boot. Feature modules communicate via `js/bus.js` and the `ctx` bridge built in `js/workspace.js`. |
| Feature modules | `bus.js`, `ws.js`, `workspace.js`, `spatial-analysis.js`, `inspector.js`, `measure.js`, `modes.js`, `report.js`, `cost-delta.js`, `command-palette.js`, `spatial-overlay.js`, `ui-enhancements.js`. |
| Phase 1 modules | `environment.js` (HDRI/PMREM), `pbr.js` (stone/wood maps), `glb.js` (chair/table + fallback), `city-visuals.js` (facades + instanced greenery), `asset-manifest.js` (lazy coordination). |
| Postprocessing | Composer chain: RenderPass → SSAO (`medium`/`high`) or GTAO (`ultra`) → Outline → Bloom → OutputPass → SMAA (`high`/`ultra`). AO passes mutually exclusive; `low` disables all AO/Bloom/SMAA. |
| Quality tiers | `ultra` DPR≤2, 2048 shadow, GTAO+Bloom+SMAA; `high` DPR≤2, 1536 shadow, SSAO+Bloom+SMAA; `medium` DPR≤1.5, 1024 shadow, SSAO only; `low` DPR≤1, 512 shadow, no composer FX, HDRI/PBR/GLB detached. `setQuality()` calls `composer.setPixelRatio()`; resize relies on `composer.setSize()`. |
| Resource ownership | PBR maps owned exclusively by `js/pbr.js`; GLB cached templates owned by `js/glb.js`; PMREM env owned by `js/environment.js`; facade textures/materials and instanced greenery owned by `js/city-visuals.js`. Per-item disposal must never dispose shared/PBR assets (`userData.pbrKind`, `userData.sharedGlb` guards). |
| Async/lifecycle | PBR uses `loadGeneration` tokens; environment/manifest use disposed/token guards; `bus.on()` subscriptions are unsubscribed on dispose; `beforeunload` disposes composer passes (including GTAO materials omitted by upstream r160), environment, PBR, GLB, city visuals and manifest. |
| Testing | `package.json` scripts: `test` (unit only), `test:unit`, `test:browser`, `check:syntax`, `check:types`, `lint`, `format`, `format:check`. Browser suite must run sequentially: `node --test --test-concurrency=1 "tests/browser/*.test.js"`. CI: `.github/workflows/ci.yml` on push/PR to `main` and manual dispatch, Node 24, `npm ci`, then lint/format, syntax, types, unit and sequential browser steps. |
| Performance evidence | Historical HP EliteBook 845 G8 measurements (1440×900, DPR 1, ~2 s per tier) are **indicative smoke measurements only**, not rigorous benchmarks. DPR > 1 is unmeasured. See §8 for the required future protocol. |
| Explicit non-goals | No framework rewrite (React/Vue/Next/Babylon), no bundler, no WebGPU as primary renderer, no unnecessary dependencies, no BIM/IFC/legal-code certification, no backend/multi-user service, no paid asset libraries, no AI-as-headline feature. |

Historical decisions retained from `OPENCODE_HANDOFF.md` and `AI_WORK_LOG.md`:
- **GTAO vs SSAO:** keep SSAO as the primary AO on `medium`/`high`; GTAO remains `ultra`-only and is never simultaneous with SSAO. Visual delta is subtle; do not expand GTAO further without new evidence.
- **Lazy manifest:** `asset-manifest.js` coordinates existing loaders; it is not a second loader or build step.
- **PBR leak root cause:** disposing PBR maps on `low` caused Three.js r160 `WebGLShadowMap`/`MeshDepthMaterial` to re-upload a disposed map as an orphaned WebGL texture; maps are now cached across tier changes and disposed only on `dispose()`.
- **City lifecycle contract:** districts are built once per session (`districtsBuilt` guard). `buildInstancedGreenery()` calls `disposeGreenery()` first; `disposeCityVisuals()` detaches the greenery group before releasing owned resources and is idempotent. Cached facade materials are untouched by greenery replacement.

---

## 3. Complete phase / batch inventory

### 3.1 Completed phases and batches

| Phase | Batch | Name | Main deliverables | Implementation evidence | Verification / commit |
|---|---|---|---|---|---|
| 0 | 0 | Baseline & truthful documentation | README rewritten, QA notes preserved in `docs/DEVELOPMENT_HISTORY.md`, false traffic/CDN claims removed | `README.md`, `docs/DEVELOPMENT_HISTORY.md` | [Historical] `docs/PHASE_0_FINAL_REVIEW.md` |
| 0 | 1 | Security & data correctness | XSS-safe presentation name (`textContent`), area 120 m² from geometry, rotation validation, stored-session validation | `js/modes.js:80-107`, `js/app.js:192,3678,3184-3193` | Commit `8481e13` (Phase 0 completion); [Verified] source |
| 0 | 2 | Runtime stability & reporting | Cancellable RAF ownership, jsPDF guard, all wall gaps reported, fee-inclusive cost delta | `js/app.js:3953,4441,5164`, `js/app.js:5486`, `js/spatial-analysis.js:263-285`, `js/cost-delta.js:24-28` | Commit `8481e13`; [Verified] source |
| 0 | 3 | Automated testing foundation | `node:test` unit + Playwright browser suites, npm scripts | `tests/unit/*.test.js`, `tests/browser/*.test.js`, `package.json` | Commit `8481e13`; [Verified] 4 unit + 6 browser test files present |
| 0 | 4 | CI & quality baseline | GitHub Actions workflow, syntax checker, portable Chrome detection | `.github/workflows/ci.yml`, `scripts/check-syntax.mjs` | Commit `8481e13`; [Unverified] no GitHub Actions run observed locally |
| 0 | 5 | Accessibility & final review | Skip links, main landmark, keyboard drafter, help-modal focus trap, `aria-pressed`, contrast tokens | `app.html`, `index.html`, `css/main.css`, `js/app.js`, `tests/browser/app.test.js` | `docs/PHASE_0_FINAL_REVIEW.md` (29 tests at that time); commit `8481e13` |
| 1 | 1 | HDRI & lighting | 1K Poly Haven `studio_small_08`, `RGBELoader` + `PMREMGenerator`, quality gating, fallback | `js/environment.js`, `assets/hdri/`, vendored `RGBELoader.js`, `tests/browser/environment.test.js` | Commit `7a86da0`; [Verified] source + current 38-browser suite |
| 1 | 2 | PBR materials | Stone/wood 1K map sets, `applyPbr`, `userData.pbrKind`, quality detach/restore, fallbacks | `js/pbr.js`, `assets/pbr/`, `tests/browser/pbr.test.js` | Commit `a3c976f`; [Verified] source |
| 1 | 3 | GLB furniture pilot | `chair.glb`/`table.glb` (Kenney CC0), caching, fixed footprints, procedural fallback, low/high switching | `js/glb.js`, `assets/models/`, `tests/browser/glb.test.js` | Commit `67acf6c`; [Verified] source |
| — | — | CI concurrency stabilization (not a master-plan batch) | Sequential browser test execution in CI | `.github/workflows/ci.yml` | Commit `e7ad5fd` |
| 1 | 4 | Visual polish & lifecycle hardening | GTAO/SMAA, varied facades, instanced greenery, asset manifest, PBR/shared-resource guards, lifecycle tests, benchmark docs | `js/app.js`, `js/city-visuals.js`, `js/asset-manifest.js`, vendored GTAO/SMAA/shaders, 3 new test files, `OPENCODE_HANDOFF.md`, `AI_WORK_LOG.md` | Commit `08b747d`; syntax 57/57, unit 24/24, browser 38/38, `git diff --check` clean; independent audit `READY WITH DOCUMENTED MINOR RISKS` |

**Completed totals:** 3 full phases (Phase 0, Phase 1 incl. P1-R1, Phase 2) and all 17 original phase-0/1/2 execution rows; Phase 3 is complete (P3-1–P3-5); Phase 4 is complete except two deferred items; Phase 5 has P5-1 complete. The v1.0.0 finalization batch (2026-12-14) fixed the two confirmed import-rendering XSS paths, removed the stale tracked `.kilo` worktree copy, and synchronized the docs. The pre-finalization application baseline was `30844e6`; the release baseline is the `v1.0.0` commit. GitHub Actions run `49262891503` passed on the finalization code (attempt 2 after a slow-runner flake in two existing click tests).

### 3.2 Remaining work (original master plan)

| Phase | Batch (execution ID) | Name | Complexity | Status |
|---|---|---|---|---|
| 1 | P1-R1 | Metadata / favicon / Open Graph / canonical / theme-color | Small | [COMPLETED] Commit `3735f76`; metadata present in `index.html:9-27` and `app.html:9-27` |
| 2 | P2-1 | Real traffic & pedestrian agents | Medium–Large | [COMPLETED] Commits `cc8aeb5`, `77d46f1`, `5decc41`; Option C bypass + four junction pads committed; connectivity/collision tests pass |
| 2 | P2-2 | Grid + wall snapping | Medium | [COMPLETED] Commit `49282d4`; 0.25 m grid + wall snapping tests pass |
| 2 | P2-3 | Measured egress paths | Large | [COMPLETED] Commit `5b07a10`; `js/egress.js`, egress overlay/report, advisory wording; unit + browser suites pass. Do not re-plan as future work |
| 2 | P2-4 | Project save/load files (JSON) | Medium | [COMPLETED] Commit `49282d4`; `js/project-file.js` + `js/project-io.js`, versioned schema and tests |
| 2 | P2-5 | Guided first-run flow | Small–Medium | [COMPLETED] Commit `c3784ff`; accessible one-time welcome dialog |
| 2 | P2-6 | Mobile control parity | Medium | [COMPLETED] Commit `4598f36`; palette quality/postFX commands, mobile browser tests pass |
| 2 | P2-7 | Accessibility completion | Medium | [COMPLETED] Commit `ffcada6`; dropdown semantics, dialog roles, RTL, reduced motion; a11y browser tests pass |
| 3 | P3-1 | Extract `city.js`, `furniture.js`, `analytics.js`, `export.js` | Large | [COMPLETED] Six verified extractions at commit `055cbd7`: `js/furniture.js`, `js/project-io.js`, `js/analytics.js`, `js/export.js`, `js/city-geometry.js`, `js/city-textures.js`; `app.js` 6,172 → 5,068. `js/city.js` deliberately not extracted: city construction is coupled to `districtsBuilt`, the entity registry, scene ownership and disposal, with no isolated boundary or measurable benefit. Current gates: syntax 89/89, unit 115/115, browser 97/97; see `OPENCODE_P3_1_HANDOFF.md` |
| 3 | P3-2 | Type `bus`, `ws`, `spatial-analysis`, `report`, `cost-delta` | Medium | [COMPLETED] All five modules are `@ts-check` + JSDoc and pass `tsc --noEmit`; `cost-delta.js` gains its context/snapshot types and HTML element narrowing without runtime change |
| 3 | P3-3 | Typed `ctx` interface | Medium | [COMPLETED] `js/context-types.js` documents `WorkspaceContext`/`WorkspaceState` from actual module usage; `workspace.js` type-checks against it; `ws.js` imports the shared `IssueRecord`/`WorkspaceContext` instead of its loose local copy |
| 3 | P3-4 | Shared constants module | Small | [COMPLETED] `js/constants.js` centralises `DELIVERY_RATE`, `CONTINGENCY_RATE`, `SEVERITY_COLOR`, `SEVERITY_HEX` and `SEVERITY_RGB`; the five former duplicates now import it; `tests/unit/constants.test.js` |
| 3 | P3-5 | ESLint + Prettier + ADRs | Medium | [COMPLETED] Commit `92493c9`: `eslint.config.js` (ESLint 9), `.prettierrc.json` + `.prettierignore`, `lint`/`format`/`format:check` scripts, a CI lint/format step, and ADRs 0001–0005 in `docs/decisions/`; lint 0 errors/12 warnings, format check passes. The same commit adds geometry priming and GLB fallback lifecycle fixes in `js/app.js`/`js/glb.js`; `30844e6` fixes palette command timing. Run `49095730634` is green on `30844e6` |
| 4 | P4-1 | WebGPU/TSL branch experiment | Large | [DEFERRED] Branch-only experiment; not started on `main` (production stays WebGL 2) |
| 4 | P4-2 | Custom GLSL/WGSL shader (glass/annotation) | Large | [COMPLETED] Existing production sky-dome `ShaderMaterial` verified (link + live uniforms) by `tests/browser/shaders.test.js`; no new glass/annotation shader because physical transmission glass works and has no product requirement |
| 4 | P4-3 | Multi-floor model | Large | [COMPLETED] Plan-layer model (`floorCount`/`activeFloor`, schema v2 + migration, per-floor visibility/selection/analysis/measure/report, project-wide money); `tests/unit/floors.test.js` + `tests/browser/floors.test.js`; commit `82b9e5c` |
| 4 | P4-4 | AI-assisted placement (rule-based first) | Large | [DEFERRED] Roadmap marks this speculative/product-decision; rule-based advisory insights already ship in `js/analytics.js`; no LLM/service added |
| 5 | P5-1 | Portfolio README rewrite | Small–Medium | [COMPLETED] 2026-12-12 documentation batch; README rewritten with verified 89/115/97 gates, schema v2/floors, architecture, honest limitations, and preserved attribution |
| 5 | P5-2 | Architecture diagram + ADRs | Medium | Not started; depends on P3-5 |
| 5 | P5-3 | 60–90 s demo video | Small | Not started |
| 5 | P5-4 | Performance methodology page | Medium | Not started; only handoff smoke data exists |
| 5 | P5-5 | `ATTRIBUTION.md` license ledger | Small | Not started; no file exists; asset READMEs and the README third-party section contain provenance |
| 5 | P5-6 | GitHub issue/PR workflow | Small | Not started |

**Remaining totals:** Phase 1, Phase 2, P1-R1 and **Phase 3 are complete (P3-1–P3-5), Phase 4 is complete except P4-2/P4-4 deferred, Phase 5 is partial (P5-1 complete; P5-2–P5-6 remaining)**. No Phase 1, Phase 2 or Phase 3 items remain.

### 3.3 NEW RECOMMENDATIONS (not original master-plan rows)

| ID | Item | Why |
|---|---|---|
| NEW-1 | README truth correction | [Resolved 2026-12-12, P5-1] `README.md` rewritten against source and current tests; the old stale traffic/egress/a11y claims and pre-floor schema/test counts are gone. |
| NEW-2 | Batch 3 implementation record in `docs/PHASE_1_VISUAL_ROADMAP.md` | Batch 4 record exists at `docs/PHASE_1_VISUAL_ROADMAP.md:344-351`; Batch 3 record is still absent. Historical closure, no runtime risk. |
| NEW-3 | Remove/archive unused root PNGs and `.kilo/worktrees/` | [Resolved in part 2026-12-14] `.kilo/worktrees/hallowed-meadow/` (108 tracked files, 8.7 MB) was removed after confirming it was a stale copy unchanged since `8ff92a5`, its worktree gitdir pointed at a non-existent path, and no source, test, deployment or documentation process referenced it. `.kilo/worktrees/` is now ignored. The nine root PNGs remain: seven have no tracked references, but their purpose was not confirmed, so no image was deleted. |
| NEW-4 | CI-on-GitHub verification | [Resolved 2026-12-13] GitHub Actions is green: run `49095730634` on `30844e6` passed lint/format, syntax, types, unit and the sequential browser suite. The earlier egress geometry-count failures (`08c062c`, `cd8de64`, `92493c9`) are fixed. |

---

## 4. Completed work — evidence notes (do not redo)

- **Phase 0 fixes are present, not merely planned:** XSS-safe name rendering uses `textContent` (`js/modes.js:80-107`); `roomArea` is derived from `ROOM_W * ROOM_D` (`js/app.js:192,3678`); rotation routes through `rotationValidation` with toast rejection (`js/app.js:3184-3193`); RAF handles are cancelled (`js/app.js:3953,4441,5164`); `window.jspdf?.jsPDF` is guarded (`js/app.js:5486`); every qualifying wall gap is reported (`js/spatial-analysis.js:273-285`); cost deltas use `computeCostBreakdown` (`js/cost-delta.js:24-28`).
- **Phase 1 visual work is present:** HDRI/PMREM with fallback, PBR stone/wood sets with cached lifecycle, GLB chair/table with fixed footprints and procedural fallback, GTAO/SMAA tier gating, procedural facades, 36 instanced trees, lazy manifest, and the resource-ownership guards described in §2.
- **Batch 4 fixes must be preserved:** `pbr.js` `loadGeneration`, detached-map caching on `low`, unsubscribed bus listeners; `environment.js`/`asset-manifest.js` disposal/token guards; `disposePlacedMesh()` and `glb.js` guards for `pbrKind`/`sharedGlb`; `districtsBuilt`, `disposeGreenery()` detach-before-dispose, and greenery replacement tests; composer pixel-ratio sync and full pass disposal including GTAO materials omitted by upstream r160.
- **Verification at HEAD `08b747d`:** syntax 57 files/0 failed; unit 24/0; browser 38/0 (sequential); `git diff --check` clean (LF/CRLF warnings only). Independent audit decision: `READY WITH DOCUMENTED MINOR RISKS`.
- **Verification at HEAD `82b9e5c` (2026-12-12):** syntax 89 files/0 failed; `npm run check:types` exit 0; unit 115/0; sequential browser 97/0; `git diff --check` clean. P4-3 floors and P4-1 shader verification are recorded in `AI_WORK_LOG.md` Entry 20.
- **Verification at HEAD `30844e6` (2026-12-13):** syntax 92 files/0 failed; `npm run check:types` exit 0; unit 118/0; lint 0 errors/12 warnings; `format:check` pass; sequential browser 97/0 locally at `92493c9`; GitHub Actions run `49095730634` passed the full sequential browser suite on `30844e6`. See `AI_WORK_LOG.md` Entry 28.

---

## 5. Remaining work — batch specifications

Standards applying to **every** batch below: inspect before implementation; explicit scope and acceptance criteria; small controlled changes; resource ownership/disposal analysis; async race/error/fallback handling; responsive and quality-tier behavior; unit/browser regression tests where applicable; syntax + `git diff --check` validation; performance validation when rendering changes; updated documentation/handoff; no framework/bundler/WebGPU migration; no weakening of tests.

### Phase 1 residual

**Status:** P1-R1 is [COMPLETED] at `3735f76`; this table is retained as a historical specification and contains no remaining work.

| Field | P1-R1 — Metadata, favicon & README truth |
|---|---|
| Objective | Close the last original Phase 1 row and remove contradictory README claims. |
| Deliverables | Favicon (and avoid 404), OG/Twitter cards, canonical URL, `theme-color`; README claims aligned with source (package.json, area, rotation, CI, a11y, test inventory). Optionally NEW-2 Batch 4 roadmap record. |
| Likely files | `index.html`, `app.html`, `README.md`, `docs/PHASE_1_VISUAL_ROADMAP.md`, asset/favicon file(s), `tests/browser/app.test.js` (meta assertions if added). |
| Dependencies | None. Can run in parallel with Phase 2 work. |
| Tests | Syntax, `git diff --check`, unit, browser; optional DOM assertions for meta tags/favicon; verify no 404 in browser test. |
| Performance/reliability | No rendering change; no benchmark needed. |
| Acceptance | Metadata present and correct; README claims traceable to source; no regressions in existing 38 browser tests. |
| Complexity | Small. |
| Risks/decisions | Choose a favicon consistent with the mineral/terracotta identity; do not delete or overwrite unrelated assets; README rewrite must preserve attribution/license content. |

### Phase 2 — Product & workflow improvements

| Field | P2-1 — Real traffic & pedestrian agents |
|---|---|
| Objective | Replace the deliberately still city with bounded, low-cost agent motion. |
| Deliverables | Agents following existing road/sidewalk routes; pooling/instancing; quality-tier gating (disabled or reduced on `low`); no route through the Atelier parcel. |
| Likely files | `js/app.js` (city/routes/render loop), `js/city-visuals.js` (instancing patterns), new `js/city-agents.js` if extracted. |
| Dependencies | Existing city geometry and `loopPathPoint`-style route data; Phase 1 instancing; benchmark protocol. |
| Tests | Browser: agents exist, follow route bounds, respect `low` tier, do not intersect Atelier parcel; renderer.info stability across cycles. |
| Performance/reliability | Must not regress `low` city tier; instancing/pooling required; disposal of agent resources on unload. |
| Acceptance | Visible movement in city view; no movement on `low` or when disabled; no frame-time regression beyond documented budget; no console errors. |
| Complexity | Medium–Large. |
| Risks/decisions | Agent simulation competes with editing performance; keep deterministic and bounded. Do not reintroduce the false README claim without implementation. |

| Field | P2-2 — Grid + wall snapping |
|---|---|
| Objective | Precision placement with 0.25 m grid and wall snapping, reusing validated placement path. |
| Deliverables | Snap toggle/UI, snap-to-grid and snap-to-wall during placement/drag/numeric edit, rotation still validated. |
| Likely files | `js/app.js` (`clampToRoom`, `findCollidingItem`, placement/drag paths), `js/measure.js` (existing snapping helper as reference), `js/command-palette.js` (toggle), `js/ws.js`. |
| Dependencies | Phase 0 rotation/boundary fixes (done); Phase 1 GLB fixed footprints (done). |
| Tests | Unit for snap math/edge cases; browser for place/drag near wall and another item, undo/redo, rejection toast. |
| Performance/reliability | O(1) snapping per interaction; no per-frame cost; preserve history semantics. |
| Acceptance | 0.25 m snap demonstrable; snapped positions pass the same collision/boundary checks as free placement; no overlap; tests green. |
| Complexity | Medium. |
| Risks/decisions | Avoid bypassing validation; avoid changing existing template placement (`skipBoundaryCheck` legacy path). |

| Field | P2-3 — Measured egress paths |
|---|---|
| Objective | Replace illustrative egress curves and seat-count status with geometry-derived measured paths. |
| Deliverables | Occupancy grid, pathfinding/distance-to-exit, rendered measured routes, updated report language, per-item issue reporting. |
| Likely files | `js/spatial-analysis.js`, `js/app.js` (egress overlay), `js/report.js`, `js/inspector.js`, unit/browser tests. |
| Dependencies | P2-2 snapping/grid model; Phase 0 wall-gap fix (done). |
| Tests | Unit on known layouts (single exit, blocked exit, multiple obstacles); browser overlay and report assertions; advisory-language assertions. |
| Performance/reliability | Compute on layout change, not per frame; bound grid size; cancel stale async work; advisory wording retained. |
| Acceptance | Paths derived from geometry, deterministic; no "illustrative/not measured" language where paths are measured; no legal-code compliance claim. |
| Complexity | Large. |
| Risks/decisions | Highest analysis-correctness risk; do not conflate engineering heuristic with certified code compliance. |

| Field | P2-4 — Project save/load files |
|---|---|
| Objective | JSON export/import with schema versioning, round-trip fidelity. |
| Deliverables | Versioned serializer/deserializer, file download/upload UI, validation/migration, error toasts. |
| Likely files | `js/app.js` (serialization/validation/boot), `js/command-palette.js` (commands), `app.html` (controls), tests. |
| Dependencies | Existing validated `localStorage` schema (`zkr-atelier-session-v1`); no backend. |
| Tests | Unit for schema validation/migration; browser for export→import round trip of a full template incl. measurements/rotation/GLB items and malformed-file rejection. |
| Performance/reliability | File I/O off the render loop; no auto-overwrite without confirmation; preserve localStorage behaviour. |
| Acceptance | Export then import restores identical layout/state; malformed input rejected without corrupting scene; version field present. |
| Complexity | Medium. |
| Risks/decisions | Keep local-first/no-login story; do not add cloud storage. |

| Field | P2-5 — Guided first-run flow |
|---|---|
| Objective | Restore/replace the hidden welcome modal as a dismissible one-time onboarding. |
| Deliverables | Working modal (purpose framing + city-view explanation), seen-flag handling, keyboard/focus trap, reduced-motion behavior. |
| Likely files | `app.html`, `css/polish.css` (currently `display: none !important` at line 66-68), `js/app.js`, browser tests. |
| Dependencies | Phase 0 accessibility patterns (focus trap); P2-7 if consolidated. |
| Tests | Browser: appears once, dismiss persists, Escape/backdrop, focus restored, no regressions. |
| Performance/reliability | No rendering change. |
| Acceptance | First visit shows guidance; returning users do not; no dead code left hidden. |
| Complexity | Small–Medium. |
| Risks/decisions | Product decision on copy; avoid intrusive modal on every load. |

| Field | P2-6 — Mobile control parity |
|---|---|
| Objective | Make quality/FX controls reachable on mobile via the command palette. |
| Deliverables | Palette commands for quality tiers and postFX toggle with current-state labels; hidden desktop controls remain. |
| Likely files | `js/command-palette.js` (command registry has no quality/FX entries), `js/app.js` (`setQuality`, `setPostFX` in `ctx`), `app.html`, browser tests at mobile viewport. |
| Dependencies | Phase 0 palette + quality tiers (done). |
| Tests | Browser at 390 px: palette opens, quality/postFX commands visible and act on `state`, `aria` states correct, no overflow. |
| Performance/reliability | Avoid exposing expensive tiers without clear labels; respect adaptive downgrade. |
| Acceptance | All quality tiers and postFX toggle operable without desktop toolbar; no horizontal overflow/errors. |
| Complexity | Medium. |
| Risks/decisions | Keep dense visual language; do not restructure CSS broadly. |

| Field | P2-7 — Accessibility completion |
|---|---|
| Objective | Close remaining Phase 0 deferrals and align with WCAG 2.2 AA where feasible. |
| Deliverables | Full audit (axe-core or equivalent), dropdown arrow-key/listbox semantics, cost-panel dialog role, small-label legibility pass, RTL completeness, reduced-motion for JS time cycling, real screen-reader/manual checks. |
| Likely files | `app.html`, `index.html`, `css/*.css`, `js/app.js`, `js/ui-enhancements.js`, tests. |
| Dependencies | Should follow P2-5/P2-6 UI changes to avoid rework; Phase 0 a11y baseline. |
| Tests | Automated axe/browser tests + manual keyboard/screen-reader record; keep existing a11y tests. |
| Performance/reliability | CSS/ARIA changes must not break layout or editing. |
| Acceptance | No critical axe violations; documented manual results; honest statement of any remaining gaps. |
| Complexity | Medium. |
| Risks/decisions | Do not claim full WCAG compliance without an actual audit; avoid blanket font-size changes without design pass. |

### Phase 3 — Architecture and TypeScript

**Numbering note (2026-12-08; updated 2026-12-12):** §3.2 and the user-directed work use `P3-1` for `app.js` extraction; this §5 table swaps P3-1 (shared constants) with P3-4 (extraction), and swaps P4-1/P4-2 relative to §3.2. Treat §3.2 IDs as authoritative for status. The extraction work below was executed under P3-1 and is complete with the documented `js/city.js` scope decision; `js/constants.js` (shared constants) exists and is consumed by the former duplicate sites.

| Field | P3-1 — Shared constants module |
|---|---|
| Objective | Remove duplicated magic numbers before extraction/typing. |
| Deliverables | `js/constants.js` (cost rates, weights, severity colours/status mapping, thresholds), consumers updated. |
| Dependencies | None; do first in Phase 3. P2 analysis changes should settle first where they touch the same constants. |
| Files | `js/app.js`, `js/report.js`, `js/cost-delta.js`, `js/spatial-analysis.js`, unit tests. |
| Tests | Unit asserting one source of truth; browser regression. |
| Acceptance | No duplicated rate/threshold definitions; all tests green. Complexity: Small. |
| Risks | Avoid changing computed values; snapshot outputs before/after. |

| Field | P3-2 — Type core pure modules |
|---|---|
| Objective | Gradual TypeScript for `bus.js`, `ws.js`, `spatial-analysis.js`, `report.js`, `cost-delta.js`. |
| Deliverables | `.ts` conversions or JSDoc-typed contracts, minimal TS config with **no bundler**, `tsc --noEmit` in CI. |
| Dependencies | P3-1; must preserve runtime module paths/import map. |
| Tests | Syntax, `tsc --noEmit`, unit/browser suites unchanged. |
| Acceptance | Type check passes; zero runtime behavior change. Complexity: Medium. |
| Risks | Import-map/path breakage; no framework or build step introduced. |

| Field | P3-3 — Typed `ctx` interface |
|---|---|
| Objective | Define and enforce the `ctx` contract consumed by feature modules. |
| Deliverables | `ctx` type from P3-2, `app.js` bridge annotated, module consumers updated. |
| Dependencies | P3-1, P3-2, P3-4 (extraction). |
| Tests | Type check + full browser suite (ctx errors are runtime-visible). |
| Acceptance | All modules consume typed ctx; no missing/undefined actions at boot. Complexity: Medium. |

| Field | P3-4 — Extract modules from `app.js` |
|---|---|
| Objective | Split city, furniture/catalog, analytics and export into cohesive modules. |
| Deliverables | `js/city.js`, `js/furniture.js`, `js/analytics.js`, `js/export.js` (or equivalents), `app.js` reduced to orchestration. |
| Dependencies | P3-1 first; stable Phase 2 features; full test suite green before starting. |
| Tests | Unit where pure; browser smoke/placement/export/city tests; no assertion weakening. |
| Performance/reliability | Preserve disposal ownership and import-map paths; no per-frame regressions. |
| Acceptance | `app.js` meaningfully smaller; all existing workflows and 38+ browser tests pass. Complexity: Large. |
| Risks | Highest regression risk in the plan; extract one module at a time, never all at once. |

| Field | P3-5 — ESLint + Prettier + ADRs |
|---|---|
| Objective | Consistent code style and recorded decisions (`docs/decisions/`). |
| Deliverables | Minimal lint/format config, CI lint step, ADRs for kept vanilla Three.js/r160, import map, quality tiers, disposal ownership. |
| Dependencies | Can run independently of P3-1–P3-4; coordinate with P5-2. |
| Tests | CI lint/format check; no runtime test changes. |
| Acceptance | CI green; ADR index matches actual decisions. Complexity: Medium. |
| Risks | Avoid mass reformatting unrelated files in one change; scope lint to changed files initially. |

### Phase 4 — Advanced graphics / optional experiments

| Field | P4-1 — Custom GLSL/WGSL shader |
|---|---|
| Objective | One targeted shader (glass or annotation), not a rendering-stack change. |
| Dependencies | P3 modularization; existing materials/postprocessing. |
| Tests | Browser render assertions/screenshots; fallback behavior; syntax/diff; benchmark. |
| Acceptance | Shader compiles on the WebGL path; no regression to standard materials; documented. Complexity: Large. |
| Risks | Keep GLSL vendor-compatible; WGSL only in branch experiment. |

| Field | P4-2 — WebGPU/TSL branch experiment |
|---|---|
| Objective | Evaluate `three/webgpu` + TSL with WebGL 2 fallback, in a branch only. |
| Dependencies | P3 complete; WebGL 2 remains production floor. |
| Tests | A/B render screenshots; force-WebGL fallback test; benchmark both paths. |
| Acceptance | Same scene renders on both paths; no merge into main without explicit product decision. Complexity: Large. |
| Risks | TSL node materials/postprocessing port is a rendering-layer rewrite; do not port existing materials yet. |

| Field | P4-3 — Multi-floor model |
|---|---|
| Objective | Floor abstraction and switcher with stacked plans. |
| Dependencies | P3 state/ctx refactor; analysis model updates; many workflows affected. |
| Tests | Unit for floor-aware analysis; browser for switching, placement, save/load, export. |
| Acceptance | Two floors switch correctly; analysis/export report correct floor; no workflow regressions. Complexity: Large. |
| Risks | State model rewrite; defer until modularization is proven. |

| Field | P4-4 — AI-assisted placement (rule-based first) |
|---|---|
| Objective | Rule-based recommender obeying clearance/capacity rules; no LLM headline. |
| Dependencies | P2-3 measured analysis engine; product/privacy decision for any service. |
| Tests | Unit on known layouts; browser suggestion acceptance/rejection. |
| Acceptance | Suggestions obey documented rules; advisory wording; opt-in only. Complexity: Large. |
| Risks | Speculative value; defer until core workflow and portfolio work are done. |

### Phase 5 — Portfolio presentation

**Status:** P5-1 (portfolio README rewrite) is [COMPLETED] in the 2026-12-12 documentation batch. P5-2–P5-6 remain.

| Field | P5-1 — Portfolio README rewrite | P5-2 — Architecture diagram + ADRs |
|---|---|---|
| Objective | 30-second case study: problem → constraints → architecture → verification → trade-offs. | Mermaid diagram matching actual modules; ADR index. |
| Dependencies | NEW-1 truth correction; P3 decisions. | P3-5 ADRs, P3 extraction. |
| Tests | Review/read-through; links live; claims source-backed. | Diagram matches code; no invented modules. |
| Acceptance | No false claims; live demo, screenshots, tests, honest performance notes. | Reviewer can map diagram to files. Complexity: Small / Medium. |

| Field | P5-3 — 60–90 s demo video | P5-4 — Performance methodology page |
|---|---|---|
| Objective | Recorded place → compliance → export flow. | Document device/settings/frame times with reproducible protocol; no invented numbers. |
| Dependencies | UI stable (after Phase 2); benchmark runs performed. | Actual 3–5 run benchmark data. |
| Tests | Watch-through; no stale UI. | Reproduce procedure; numbers traceable. |
| Acceptance | Shows real workflows; no fabricated metrics. Complexity: Small / Medium. |

| Field | P5-5 — `ATTRIBUTION.md` | P5-6 — GitHub issue/PR workflow |
|---|---|---|
| Objective | Per-asset license ledger with URL/license/date (HDRI, PBR, GLB, vendor). | Real PRs with descriptions and linked issues. |
| Dependencies | Asset READMEs already contain provenance; no code dependency. | User-authorized push and remote workflow. |
| Tests | Review ledger against assets/vendor headers. | GitHub history review. |
| Acceptance | All third-party components listed with correct licenses; no NC/ND assets. Complexity: Small / Small. |

---

## 6. Dependencies and what can run in parallel

- **Critical path (current):** P5-2/P5-4/P5-3/P5-5/P5-6. P3-1–P3-5 are complete; P4-2/P4-4 are deferred by recorded product decisions.
- **Independent / parallelizable:** P5-5 attribution, P5-6 PR workflow, NEW-2 Batch 3 record, NEW-3 clutter cleanup (authorization required). P5-1 is complete.
- **Must wait:** P4 experiments need a product decision (WebGPU stays branch-only); P5-2 uses the accepted P3-5 ADRs; P5-4 needs rigorous benchmark runs; P5-6 needs an authorized push workflow.
- **Defer / do not start:** P4-4 AI placement (product decision), P4-2 WebGPU merge into main (branch only), React/Next/Babylon conversion, Python backend, BIM/IFC, legal-code certification, multi-user backend, paid asset libraries, Quaternius/Sketchfab NC-ND assets.
- **Obsolete proposals:** favicon/OG/canonical/theme-color are shipped (`3735f76`); baseline screenshots exist in `verification-screenshots/`; the old README traffic/egress/a11y and pre-floor schema claims were corrected in P5-1 (2026-12-12).

---

## 7. Priority order (execution sequence)

1. ~~P1-R1 metadata/favicon/OG~~ [COMPLETED at `3735f76`].
2. ~~P2-5 guided first-run flow~~ [COMPLETED at `c3784ff`].
3. ~~P2-2 snapping~~ and ~~P2-4 project save/load~~ [COMPLETED at `49282d4`].
4. ~~P2-6 mobile parity~~ [COMPLETED at `4598f36`].
5. ~~P2-1 traffic agents / Option C redesign~~ [COMPLETED through `5decc41`; later hardening committed].
6. ~~P2-7 accessibility completion~~ [COMPLETED at `ffcada6`].
7. ~~P2-3 measured egress paths~~ [COMPLETED at HEAD `5b07a10`].
8. ~~P3-1 extraction~~ [COMPLETED at `055cbd7`; `js/city.js` deliberately retained in `app.js` by recorded ownership decision] → ~~P3-2 typed pure modules~~ [COMPLETED] → ~~P3-3 typed `ctx` interface~~ [COMPLETED] → ~~P3-4 shared constants~~ [COMPLETED] → ~~**P3-5** lint/ADRs~~ [COMPLETED at `92493c9`; run `49095730634` green on `30844e6`].
9. ~~**P5-1 — Portfolio README rewrite**~~ [COMPLETED 2026-12-12]; **P5-5 — ATTRIBUTION.md** and **P5-6 — PR workflow** remain.
10. ~~**P4-1 — Custom shader**~~ [COMPLETED as verification of the existing sky shader] → **P4-2 — WebGPU branch** [DEFERRED] → ~~**P4-3 — Multi-floor**~~ [COMPLETED at `82b9e5c`] → **P4-4 — AI placement** [DEFERRED].
11. **P5-2 — Architecture diagram/ADRs** → **P5-4 — Performance methodology page** (needs real benchmarks) → **P5-3 — Demo video** (last, after UI stable).

---

## 8. Performance and quality requirements for future rendering batches

**[Historical] indicative smoke data (do not treat as rigorous):** HP EliteBook 845 G8, Ryzen 5 PRO 5650U, AMD Radeon(TM) Graphics, 1440×900, DPR 1, ~2 s per tier, 1 run. Interior: low 55.1 / medium 47.6 / high 43.8 / ultra 44.8 FPS. City: low 59.5 / medium 37.7 / high 37.4 / ultra 39.4 FPS. Small tier differences are noise; DPR 1.25/1.5 is unmeasured and must not be extrapolated.

**Required protocol for meaningful future benchmarks (rendering batches P2-1, P4-1, P4-2):**
1. Record exact CPU/GPU, OS, Chrome version, driver, power state, viewport, `devicePixelRatio`.
2. Use a deterministic scene/camera and fixed postFX state per comparison.
3. Warm up for **60–120 frames (or 2–3 s)** so shaders/render targets settle.
4. Run **3–5 independent sampling windows of 5–10 s** per (scene, tier), alternating/cooling between runs.
5. Report **median FPS, median frame time (ms), p95 frame time (ms)**, plus `renderer.info.render.calls`, `triangles`, `memory.geometries`, `memory.textures`, and JS/GPU memory where available.
6. Separate measured numbers from estimates; never fabricate unmeasured results. Append results to the future benchmark template in `OPENCODE_HANDOFF.md` / a future `docs/PERFORMANCE.md`; do not overwrite historical smoke data.

---

## 9. Risks and technical debt

| Item | Severity | Notes |
|---|---|---|
| `js/app.js` monolith (6,172 → 5,068 lines after six P3-1 extractions) | Medium–High | Remaining city construction/UI code is coupled to `districtsBuilt`, registries, scene ownership and disposal; no further extraction recommended without isolated ownership. |
| README contradictions | Resolved | `README.md` rewritten in P5-1 (2026-12-12) against source, schema v2 and the current 89/115/97 gates. |
| No `ATTRIBUTION.md` | Medium | Asset READMEs and the README third-party section have provenance, but no central ledger; P5-5. |
| Missing favicon/OG/canonical/theme-color | Resolved | Shipped in `3735f76`; present in both entry pages. |
| PBR retains 8 1K textures on `low` tier | Low | By design after leak fix; monitor memory if tiers toggle heavily. |
| DPR > 1 performance unmeasured | Medium | Docs warn against extrapolation; benchmark protocol in §8. |
| CI execution on GitHub | Resolved | The workflow runs lint/format, syntax, `check:types`, unit and sequential browser tests; run `49095730634` passed on `30844e6`. |
| No coverage measurement; no cross-browser/device matrix | Low–Medium | Lint and format checks shipped in `92493c9`; coverage and the device matrix are still absent, so do not claim full compliance without audits. |
| Dead welcome modal hidden by CSS | Resolved | Fixed in `c3784ff`; `.open`-gated only. |
| Root PNG clutter (9 files) + `.kilo/worktrees/` | Low | NEW-3; requires authorization before deletion; none removed. |
| Cost rates/duplication and magic numbers | Low | P3-4 shipped `js/constants.js` for the rates and severity palette; unrelated tuning literals (lighting, geometry, thresholds) remain local by design. |
| Advisory compliance wording | Resolved | P2-3 uses advisory-only wording in `js/report.js`; no certified-claim regressions. |
| City texture disposal | Low | Pre-existing: window/ground textures and `cityWindowMaterials` are page-lifetime; `disposeCityVisuals()` owns only its own caches. Not changed by P3-1. |
| WebGPU/framework migration temptation | High | Explicitly out of scope for main branch. |

---

## 10. Acceptance criteria and final completion definition

**Per-batch acceptance (mandatory):**
- Inspected actual source/tests before implementation; no completed work repeated.
- Scope and acceptance criteria documented; resource ownership/disposal analyzed; async/error/fallback paths handled.
- Responsive/quality-tier behavior preserved; no editing reliability regression.
- Unit/browser tests added or updated without weakening assertions; syntax and `git diff --check` pass.
- Rendering batches include a benchmark per §8; docs/handoff updated in the same change.
- Git mutations only when explicitly authorized; no push/reset/clean/stash/force operations.

**Final project completion definition:**
1. P1-R1 and P2-1…P2-7 are implemented; P3-1–P3-5 are complete and committed; Phase 4 is complete except the recorded P4-2/P4-4 deferrals; P5-1 is complete and P5-2–P5-6 remain.
2. All required verification is green: syntax, types, unit, sequential browser suite, `git diff --check`, and at least one rigorous benchmark for rendering changes that claim performance.
3. README and this roadmap accurately describe the shipped state; historical handoff/phase documents retain dated counts but must not be presented as current.
4. `ATTRIBUTION.md` exists (P5-5); favicon/OG/canonical metadata live; accessibility audit results recorded honestly.
5. `app.js` is reduced to orchestration with typed contracts; no shared-resource disposal regressions; no duplicate scene objects or stale GPU resources.
6. No framework/bundler/WebGPU-main/backend migration occurred; vanilla Three.js r160, import map, quality tiers and mineral/terracotta identity preserved.

---

## 11. Missing or contradictory roadmap information (honest flags)

- The master plan defines Phase 1 batches 1–4 but leaves **Metadata/favicon/OG** unbatched; execution ID `P1-R1` was assigned and completed at `3735f76`. No new product feature was invented.
- `README.md` was rewritten in P5-1 (2026-12-12) and no longer contradicts the shipped traffic, egress, accessibility, floors or schema-v2 state.
- `docs/PHASE_1_VISUAL_ROADMAP.md` has a Batch 4 record at `:344-351`; Batch 3 record is absent.
- Historical per-batch test counts (29/36/41, 57/24/38, 81/104/73) predate the current suite; **2026-12-13 counts at `30844e6`: 92 syntax files, 118 unit tests, 97 sequential browser tests**, `npm run check:types` clean, lint 0 errors/12 warnings, `format:check` pass, `git diff --check` exit 0.
- **Final 2026-12-14 counts at `v1.0.0`: 92 syntax files, 118 unit tests, 99 sequential browser tests** (two new import-rendering regressions), `npm run check:types` clean, lint 0 errors/12 warnings, `format:check` pass, `npm audit` 0 vulnerabilities, `git diff --check` exit 0.
- A green GitHub CI run for `cc8aeb5` is recorded historically in `OPENCODE_HANDOFF.md`; the current workflow runs lint/format, syntax, `check:types`, unit and sequential browser tests. Run `49095730634` passed on `30844e6`, and run `49262891503` passed on the finalization code. Local `main` and `origin/main` are synchronized at tag `v1.0.0`.
- P3-2 is complete: all five named modules are typed; `cost-delta.js` gained only JSDoc/context annotations and no runtime change.
- All hour estimates from the master plan remain **[Estimate]**; this document uses Small/Medium/Large complexity labels and makes no new time claims.

---

*This document is a planning artifact only. It changed no source code, tests, assets, workflows or Git history. All future batches require explicit user authorization before implementation or Git mutation.*
