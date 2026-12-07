# ZKR Atelier — Complete Roadmap Reconciliation & Execution Plan

**Date:** 2026-12-05
**Repository:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live demo:** https://zkr-atelier.vercel.app
**Branch:** `main`
**HEAD:** `08b747d20db1eeffa6886e4b593707425890a846` (`Complete Phase 1 Batch 4 visual polish and lifecycle hardening`)
**Parent:** `e7ad5fde246a394c237861c6c5946c549d8bc04e`
**Method:** Read-only reconciliation of `ZKR_ATELIER_PRODUCT_EVOLUTION_MASTER_PLAN.md`, `docs/PHASE_1_VISUAL_ROADMAP.md`, `docs/PHASE_0_FINAL_REVIEW.md`, `docs/DEVELOPMENT_HISTORY.md`, `ZKR_ATELIER_TECHNICAL_AUDIT.md`, `README.md`, `OPENCODE_HANDOFF.md`, `AI_WORK_LOG.md`, Git history, source files, tests and assets. Claims were checked against code, not taken from reports alone.

Evidence labels: **[Verified]** = direct source/Git/test evidence in this reconciliation; **[Historical]** = documented by an earlier report; **[Estimate]** = planning estimate, not measured; **[Unverified]** = not executed/observed; **[NEW RECOMMENDATION]** = addition by this reconciliation, not in the original master plan.

---

## 1. Executive summary

- **Two full phases are complete:** Phase 0 (foundation) and the four implemented Phase 1 visual batches (HDRI/IBL, PBR, GLB furniture, visual polish/lifecycle hardening). Ten planned batches are done, with commits and tests.
- **Phase 1 is not 100% complete against the original plan.** One original Phase 1 feature row — **Metadata/favicon/OG** — has no implementation (`index.html` has no favicon, Open Graph, Twitter card, canonical or theme-color metadata). It is carried forward as the first remaining execution item.
- **Four phases remain:** Phase 2 (7 items), Phase 3 (5 items), Phase 4 (4 items), Phase 5 (6 items), plus the one Phase 1 residual item. That is **23 original-plan execution items** remaining when the residual Phase 1 row is numbered as a batch.
- **Two documentation gaps are [NEW RECOMMENDATION]** because they are not explicit master-plan rows: (a) README contains stale claims that contradict the shipped code, and (b) `docs/PHASE_1_VISUAL_ROADMAP.md` has no Batch 4 implementation record (the handoff lists this as optional wrap-up).
- **Architecture is healthy but the monolith is the dominant technical debt:** `js/app.js` is ~5,688 lines. Phase 3 exists specifically to address this; do not add features that deepen the monolith without a plan to extract.
- **No code defect requiring rework was found in this reconciliation.** Existing Batch 4 work must not be redone. The critical path is documentation truth → Phase 2 workflow features → Phase 3 modularization → Phase 4 experiments → Phase 5 portfolio.
- **Recommended next batch:** `P1-R1 — Metadata, favicon & README truth` (see §7 and §10). Small, zero runtime risk, closes the last Phase 1 item and removes credibility-damaging stale documentation before new features are added.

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
| Testing | `package.json` scripts: `test` (unit only), `test:unit`, `test:browser`, `check:syntax`. Browser suite must run sequentially: `node --test --test-concurrency=1 "tests/browser/*.test.js"`. CI: `.github/workflows/ci.yml` on push/PR to `main` and manual dispatch, Node 24, `npm ci`, syntax/unit/browser steps. |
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

**Completed totals:** 2 full phases (Phase 0, Phase 1 core) and 10 master-plan batches (6 + 4). Phase 1 has one unbatched residual feature row outstanding (see below).

### 3.2 Remaining work (original master plan)

| Phase | Batch (execution ID) | Name | Complexity | Status |
|---|---|---|---|---|
| 1 | P1-R1 | Metadata / favicon / Open Graph / canonical / theme-color | Small | Committed at `3735f76`; original Phase 1 row, numbered here for execution |
| 2 | P2-1 | Real traffic & pedestrian agents | Medium–Large | Committed through route correction; final Atelier map redesign uncommitted. U-shaped bypass + four junction pads, north walk, rendered-instance validation: 0 protected hits and 0 off-road corners across 2,520 samples |
| 2 | P2-2 | Grid + wall snapping | Medium | Implemented in working tree (uncommitted); 0.25 m grid + wall snapping reuse validated placement path |
| 2 | P2-3 | Measured egress paths | Large | Not implemented; current status is seat-count comparison, paths illustrative |
| 2 | P2-4 | Project save/load files (JSON) | Medium | Implemented in working tree (uncommitted); versioned schema, atomic import, migration structure, validation |
| 2 | P2-5 | Guided first-run flow | Small–Medium | Committed at `c3784ff`; hidden welcome modal restored as accessible one-time dialog |
| 2 | P2-6 | Mobile control parity | Medium | Implemented in working tree (uncommitted); quality tiers + postFX toggle available in command palette with current-state labels |
| 2 | P2-7 | Accessibility completion | Medium | Implemented and verified in working tree (uncommitted); dropdown keyboard semantics, dialog roles, RTL, reduced motion, 10px labels; syntax 66/66, unit 44/44, browser 68/68 |
| 3 | P3-1 | Extract `city.js`, `furniture.js`, `analytics.js`, `export.js` | Large | Not started; `app.js` ~5,688 lines |
| 3 | P3-2 | Type `bus`, `ws`, `spatial-analysis`, `report`, `cost-delta` | Medium | Not started |
| 3 | P3-3 | Typed `ctx` interface | Medium | Not started; depends on P3-1/P3-2 |
| 3 | P3-4 | Shared constants module | Small | Not started; cost rates/severity colours duplicated |
| 3 | P3-5 | ESLint + Prettier + ADRs | Medium | Not started (no linter/formatter config; no `docs/decisions/`) |
| 4 | P4-1 | WebGPU/TSL branch experiment | Large | Not started; must remain a branch with WebGL 2 floor |
| 4 | P4-2 | Custom GLSL/WGSL shader (glass/annotation) | Large | Not started |
| 4 | P4-3 | Multi-floor model | Large | Not started; needs state/model rewrite |
| 4 | P4-4 | AI-assisted placement (rule-based first) | Large | Not started; speculative, defer pending product decision |
| 5 | P5-1 | Portfolio README rewrite | Small–Medium | Not started; current README contradictorily stale |
| 5 | P5-2 | Architecture diagram + ADRs | Medium | Not started; depends on P3-5 |
| 5 | P5-3 | 60–90 s demo video | Small | Not started |
| 5 | P5-4 | Performance methodology page | Medium | Not started; only handoff smoke data exists |
| 5 | P5-5 | `ATTRIBUTION.md` license ledger | Small | Not started; no file exists; asset READMEs contain provenance |
| 5 | P5-6 | GitHub issue/PR workflow | Small | Not started |

**Remaining totals:** 4 full phases (2, 3, 4, 5) plus one Phase 1 residual item; **23 original-plan execution items** (1 + 7 + 5 + 4 + 6).

### 3.3 NEW RECOMMENDATIONS (not original master-plan rows)

| ID | Item | Why |
|---|---|---|
| NEW-1 | README truth correction | [Verified] `README.md:43,138-143` claims "no package.json", area inconsistency, rotation bypass, "CI not configured", no skip links/keyboard canvas — all contradict shipped code (`package.json`, 120 m², validation, CI workflow, a11y tests). Fold into `P1-R1` or `P5-1`; do not leave contradictory docs while doing feature work. |
| NEW-2 | Batch 4 implementation record in `docs/PHASE_1_VISUAL_ROADMAP.md` | `OPENCODE_HANDOFF.md` §F.2 lists this optional wrap-up; the roadmap ends at Batch 2. Historical closure, no runtime risk. |
| NEW-3 | Remove/archive 9 unused root PNGs | [Verified] `interior_workspace.png`, `interior_clean.png`, `index_mobile.png`, `floorplan_view.png`, `new_index_hero.png`, `new_index_full.png`, `new_app_workspace.png`, `current_index.png`, `current_app.png` remain at root. Master plan called this repository clutter; `.kilo/` is already gone. Requires explicit authorization before deletion (Git safety). |
| NEW-4 | CI-on-GitHub verification | [Unverified] CI workflow exists locally; no GitHub Actions result was observed. Run after a user-authorized push, not by this read-only reconciliation. |

---

## 4. Completed work — evidence notes (do not redo)

- **Phase 0 fixes are present, not merely planned:** XSS-safe name rendering uses `textContent` (`js/modes.js:80-107`); `roomArea` is derived from `ROOM_W * ROOM_D` (`js/app.js:192,3678`); rotation routes through `rotationValidation` with toast rejection (`js/app.js:3184-3193`); RAF handles are cancelled (`js/app.js:3953,4441,5164`); `window.jspdf?.jsPDF` is guarded (`js/app.js:5486`); every qualifying wall gap is reported (`js/spatial-analysis.js:273-285`); cost deltas use `computeCostBreakdown` (`js/cost-delta.js:24-28`).
- **Phase 1 visual work is present:** HDRI/PMREM with fallback, PBR stone/wood sets with cached lifecycle, GLB chair/table with fixed footprints and procedural fallback, GTAO/SMAA tier gating, procedural facades, 36 instanced trees, lazy manifest, and the resource-ownership guards described in §2.
- **Batch 4 fixes must be preserved:** `pbr.js` `loadGeneration`, detached-map caching on `low`, unsubscribed bus listeners; `environment.js`/`asset-manifest.js` disposal/token guards; `disposePlacedMesh()` and `glb.js` guards for `pbrKind`/`sharedGlb`; `districtsBuilt`, `disposeGreenery()` detach-before-dispose, and greenery replacement tests; composer pixel-ratio sync and full pass disposal including GTAO materials omitted by upstream r160.
- **Verification at HEAD `08b747d`:** syntax 57 files/0 failed; unit 24/0; browser 38/0 (sequential); `git diff --check` clean (LF/CRLF warnings only). Independent audit decision: `READY WITH DOCUMENTED MINOR RISKS`.

---

## 5. Remaining work — batch specifications

Standards applying to **every** batch below: inspect before implementation; explicit scope and acceptance criteria; small controlled changes; resource ownership/disposal analysis; async race/error/fallback handling; responsive and quality-tier behavior; unit/browser regression tests where applicable; syntax + `git diff --check` validation; performance validation when rendering changes; updated documentation/handoff; no framework/bundler/WebGPU migration; no weakening of tests.

### Phase 1 residual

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

- **Critical path:** P1-R1 (docs trust) → P2-2 snapping → P2-3 measured egress → P3-1 constants → P3-4 extraction → P3-3 typed ctx → P4/P5 completion.
- **Independent / parallelizable:** P2-1 traffic, P2-4 save/load, P2-5 guided flow, P2-6 mobile parity, P3-5 lint/ADRs, P5-5 attribution, P5-6 PR workflow, NEW-2 roadmap record, NEW-3 clutter cleanup (authorization required).
- **Must wait:** P2-3 needs P2-2 grid model; P3-3 needs P3-1/P3-2/P3-4; P4 experiments need P3 modularization; P5-2 needs P3 decisions; P5-4 needs real benchmark runs; P5-1 needs NEW-1 truth correction.
- **Defer / do not start:** P4-4 AI placement (product decision), P4-2 WebGPU merge into main (branch only), React/Next/Babylon conversion, Python backend, BIM/IFC, legal-code certification, multi-user backend, paid asset libraries, Quaternius/Sketchfab NC-ND assets.
- ** obsolete/outdated proposals:** "favicon/OG" belongs to Phase 1 and is still valid; "record baseline screenshots first" is satisfied by `verification-screenshots/`; "metadata/favicon/OG" is the only Phase 1 row never executed. The "no CDN / no package.json / README traffic" claims in the technical audit were valid at audit time but are now stale in README and must be corrected (NEW-1).

---

## 7. Priority order (execution sequence)

1. **P1-R1 — Metadata/favicon/OG + NEW-1 README truth correction** (Small; no runtime risk; closes Phase 1 and removes contradicting docs). Optionally add NEW-2 Batch 4 roadmap record in the same documentation batch.
2. **P2-5 — Guided first-run flow** (Small–Medium; restores dead modal; low coupling).
3. **P2-2 — Grid + wall snapping** (Medium; reuses validated placement path; foundation for measured egress).
4. **P2-4 — Project save/load files** (Medium; independent of snapping; high product value).
5. **P2-6 — Mobile control parity** (Medium; palette commands; independent).
6. **P2-1 — Real traffic/pedestrian agents** (Medium–Large; rendering change; benchmark required; can run in parallel with 2–5 if isolated in a module).
7. **P2-7 — Accessibility completion** (Medium; after UI changes to avoid rework).
8. **P2-3 — Measured egress paths** (Large; depends on snapping/grid model; highest analysis risk; do before Phase 3 extraction so analysis code is stable).
9. **P3-1 — Shared constants** → **P3-5 — Lint/ADRs** (can be parallel) → **P3-2 — Type pure modules** → **P3-4 — Extract app.js modules (one at a time)** → **P3-3 — Typed ctx**.
10. **P5-5 — ATTRIBUTION.md** and **P5-1 — Portfolio README rewrite** can start as soon as docs truth is restored; **P5-6 — PR workflow** after user-authorized push.
11. **P4-1 — Custom shader** → **P4-2 — WebGPU branch** (optional) → **P4-3 — Multi-floor** (only after P3) → **P4-4 — AI placement** (defer indefinitely).
12. **P5-2 — Architecture diagram/ADRs** → **P5-4 — Performance methodology page** (needs real benchmarks) → **P5-3 — Demo video** (last, after UI stable).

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
| `js/app.js` monolith (~5,688 lines) | High | Dominant maintainability/regression risk; Phase 3 exists to reduce it. Extract one module at a time. |
| README contradictions | High | [Verified] stale claims at `README.md:43,138-143`; fix in P1-R1/NEW-1 before further work. |
| No `ATTRIBUTION.md` | Medium | Asset READMEs have provenance, but no central ledger; P5-5. |
| Missing favicon/OG/canonical/theme-color | Low–Medium | Favicon 404 risk; P1-R1. |
| PBR retains 8 1K textures on `low` tier | Low | By design after leak fix; monitor memory if tiers toggle heavily. |
| DPR > 1 performance unmeasured | Medium | Docs warn against extrapolation; benchmark protocol in §8. |
| CI execution on GitHub unverified | Medium | Workflow exists locally; NEW-4 after authorized push. |
| No lint/format/coverage; no cross-browser/device matrix | Medium | P3-5, P2-7; do not claim compliance without audits. |
| Dead welcome modal hidden by CSS | Low | `css/polish.css:66-68`; P2-5. |
| Root PNG clutter (9 files) | Low | NEW-3; requires authorization before deletion. |
| Cost rates/duplication and magic numbers | Medium | `js/app.js`, `js/report.js`, `js/cost-delta.js`, `js/spatial-analysis.js`; P3-1. |
| Advisory compliance wording | Medium | Keep "not legal code verification"; P2-3 must not overclaim. |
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
1. All 23 original remaining items (P1-R1 + P2-1…P2-7 + P3-1…P3-5 + P4-1…P4-4 + P5-1…P5-6) are either implemented with tests/docs or explicitly deferred by a recorded product decision.
2. All required verification is green: syntax, unit, sequential browser suite, `git diff --check`, lint/type checks where adopted, and at least one rigorous benchmark for rendering changes.
3. README, `OPENCODE_HANDOFF.md`, `docs/PHASE_1_VISUAL_ROADMAP.md`, `docs/PHASE_0_FINAL_REVIEW.md` and this roadmap accurately describe the shipped state; no contradictory claims remain.
4. `ATTRIBUTION.md` exists; favicon/OG/canonical metadata live; accessibility audit results recorded honestly.
5. `app.js` is reduced to orchestration with typed contracts; no shared-resource disposal regressions; no duplicate scene objects or stale GPU resources.
6. No framework/bundler/WebGPU-main/backend migration occurred; vanilla Three.js r160, import map, quality tiers and mineral/terracotta identity preserved.

---

## 11. Missing or contradictory roadmap information (honest flags)

- The master plan defines Phase 1 batches 1–4 but leaves **Metadata/favicon/OG** unbatched; this reconciliation assigns execution ID `P1-R1`. No new product feature was invented.
- `README.md` contradicts the implemented state (see NEW-1). Treat the source/tests and this roadmap as authoritative until README is corrected.
- `docs/PHASE_1_VISUAL_ROADMAP.md` has implementation records for Batches 1–2 only; Batch 3 and 4 records are missing (NEW-2 for Batch 4; Batch 3 historical record should be added when convenient).
- Historical per-batch test counts in docs (e.g., 29/36/41) predate the current suite; the authoritative current counts are **57 syntax files, 24 unit tests, 38 browser tests** at HEAD `08b747d`.
- No GitHub Actions run result was available; CI correctness is locally verified only.
- All hour estimates from the master plan remain **[Estimate]**; this document uses Small/Medium/Large complexity labels and makes no new time claims.

---

*This document is a planning artifact only. It changed no source code, tests, assets, workflows or Git history. All future batches require explicit user authorization before implementation or Git mutation.*
