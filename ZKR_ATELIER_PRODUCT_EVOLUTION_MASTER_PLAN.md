# ZKR Atelier — Product Evolution & Portfolio Master Plan

**Date:** 2026-12-01
**Project:** ZKR Atelier — Architectural Planning Instrument
**Local path:** `C:\Users\DELL\Documents\zkr-atelier`
**GitHub:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live demo:** https://zkr-atelier.vercel.app
**Deliverable type:** Read-only plan. No code, assets, Git history, licensing, or deployment was changed.

---

## Method and evidence key

Before writing this plan I read `ZKR_ATELIER_TECHNICAL_AUDIT.md` in the repository, plus the graphics-research and UI/UX-audit findings from the preceding sessions, and then **re-checked the important claims directly in source**:

- `js/app.js:1439` — "The street is deliberately still: no simulated traffic or pedestrians." **[Verified]**
- `js/app.js:2014` — activity is `(night ? 38 : 74) + Math.sin(state.cityTime * 0.8) * 7`. **[Verified]**
- `js/app.js:182` (`roomArea: 120`) vs `js/app.js:3602` (`state.roomArea = Math.round(tpl.area * 0.0929)`). **[Verified]**
- `js/modes.js:79-81` — `el.innerHTML` includes `${$('projectName').textContent.trim()}` from the `contenteditable` field at `app.html:59`. **[Verified]**
- `js/app.js:3109-3114` (`setItemRotationRad`) and `:4655-4668` (`rotateSelected`) mutate rotation without `clampToRoom`/`findCollidingItem`, which are used for placement at `:2822-2823` and `:3062-3063`. **[Verified]**
- RAF loops without cancellation: `focusOnPoint` `:3130-3147`, `runExportAnimation` `:5064-5101`, main loop `:4849`. **[Verified]**
- No `package.json`, `tsconfig.json`, linter, bundler or test config in the repository. **[Verified]**
- Live deployment check: page loads with zero console errors, WebGL active, furniture placement and undo/redo work, localStorage key `zkr-atelier-session-v1` present **[Runtime, prior session]**.
- Licenses re-checked from publisher pages: Poly Haven CC0, ambientCG CC0, Khronos glTF Sample Assets repository CC BY 4.0 with **per-model** licenses, Kenney CC0 (confirmed via Khronos README), Three.js MIT (vendored header), jsPDF MIT (vendored header), Font Awesome notice (vendored file). **[Verified / Research]**

**Correction to the prior audit:** `js/app.js` contains **5,220 lines** by direct count, not ~5,500. The architecture conclusions are unchanged. `index.html` is 1,675 lines and `app.html` 688 lines. **[Verified]**

**Evidence markers:** **[Verified]** source/file fact; **[Runtime]** observed in a browser session; **[Research]** external source with URL; **[Inference]** code-derived but untested; **[Estimate]** planning estimate, not a measured result.

**Limitations:** No new browser test, GPU benchmark, Lighthouse run, device matrix, legal advice, or visual capture was made for this plan. No FPS, memory, load-time or user metrics are claimed. All hours and difficulty ratings are **[Estimate]**.

---

## 1. Executive verdict

**Keep ZKR Atelier and evolve it. Do not rebuild it.**

The project is a real, working, feature-dense architectural planning prototype with a distinctive landing-page identity. Its weaknesses are concentrated in **documentation accuracy, correctness edge cases, accessibility, a monolithic `app.js`, and diagrammatic graphics** — all of which are fixable incrementally without discarding working functionality.

The 80/20 split:

- **Essential 20% (do first):** truthful docs; four correctness/security fixes; accessibility basics; automated smoke tests; HDRI + a small PBR texture set. These produce most of the credibility and visual gain.
- **Optional 80% (later):** WebGPU, framework conversion, multi-floor, AI assistance, measured code compliance. High cost, uncertain return at this stage.

**Honest portfolio potential:** strong upper-second-tier portfolio project. With Phase 0 + Phase 1 + Phase 5 done, it becomes a *strong* engineering portfolio piece; with the modularization and tests of Phase 3, it becomes a genuinely competitive one. It is **not** currently a BIM/CAD replacement and should not be presented as one.

---

## 2. Current project strengths and weaknesses

### Strengths [Verified / Runtime]

1. Working 3D editor: procedural room/city, 24 scenario templates, furniture catalog, placement/drag/rotate/duplicate/delete, collision/boundary heuristics, undo/redo, measurement, cost rollups, four export formats.
2. Event-bus bridge (`js/bus.js`, `js/ws.js`, `js/workspace.js`) already separates 13 feature modules from the main app — a usable foundation for modularization.
3. Real post-processing pipeline: SSAO, Bloom, Outline, OutputPass, quality tiers, pixel-ratio caps (`js/app.js:362-389, 4847`).
4. Local-first persistence with a validated schema (`js/app.js:4897-4971`).
5. Distinct editorial landing-page design system and responsive image pipeline (`index.html`).
6. MIT license with preserved third-party notices (`LICENSE`, `README.md`).

### Weaknesses [Verified]

1. `js/app.js` is 5,220 lines and mixes scene, city, UI, analytics, persistence and export.
2. README contains false claims: CDN-loaded dependencies (actually vendored), working traffic/pedestrians (absent), "index.html no inline CSS/JS" (it is mostly inline), circle-based collision (source uses oriented/circle footprints).
3. Correctness defects: area inconsistency, single-wall-gap reporting, rotation bypassing validation, potential HTML injection, unguarded jsPDF use, non-cancellable RAF loops.
4. No automated tests, no package.json, no CI, no linter, no error boundary.
5. Accessibility gaps: no skip links, non-keyboard drafter canvas, incomplete dialog focus management, sub-AA contrast, 8–11 px labels.
6. Graphics are diagrammatic: checkerboard city blocks, flat roads, primitive furniture, no HDRI/PBR texture maps.
7. `.kilo/` tool worktree and ~10 unused iteration PNGs clutter the repository root.
8. Metadata gaps: no favicon, OG/Twitter cards, canonical or theme-color.

---

## 3. Recommended product direction

### Strongest target audience

Architecture/interior-design **students, educators, and small studios** needing a fast browser-based concept-planning and client-presentation tool. Secondary audience: frontend/3D recruiters evaluating the codebase.

### Clearest user problem

"Quickly test a commercial interior layout for clearance, capacity, cost and presentation without installing CAD or BIM software."

### Competitors (honest framing)

- **Professional:** SketchUp, Revit, Archicad, AutoCAD — far deeper; ZKR Atelier must not claim parity.
- **Consumer planning:** Planner 5D, Roomtodo, Floorplanner — easier but cloud/account based; ZKR's differentiator is local-first, no-login operation and visible analysis.
- **Generic Three.js demos** — ZKR beats them on workflow depth and documentation.

### Differentiation

1. Local-first privacy: no account, no server round-trip.
2. Visible, deterministic clearance/capacity/cost analysis tied to the same model.
3. Procedural interior + city in one scene with a command-palette workflow.
4. Client-ready HTML/PDF output generated entirely in the browser.
5. A polished editorial product site attached to a real tool, not just a demo.

### Top 5 product opportunities (ranked by feasibility × differentiation × value)

| Rank | Opportunity | Feasibility | Differentiation | Value | Notes |
|---|---|---|---|---|---|
| 1 | **Credible concept-planning tool** (fix claims, measured egress, snapping, documentation) | High | High | High | Uses existing code; biggest trust gain. |
| 2 | **Client presentation + quotation generator** (polished PDF, saved/loaded projects) | High | Medium-High | High | Directly monetizable story; builds on current exports. |
| 3 | **Visualization showcase** (HDRI/PBR/GLB upgrade + recorded demo) | High | High | High | Biggest visual ROI for portfolio. |
| 4 | **Educational planning tool** (guided scenarios, rule explanations) | Medium | Medium | Medium | Good for students; needs content work. |
| 5 | **Browser 3D configurator** (catalog-driven material/furniture choices) | Medium | Medium | Medium | Reuses catalog; competes with mature configurators. |

**Do not pursue:** full BIM IFC support, structural engineering, legal code certification, multi-user collaboration backend, or AI-generated interiors as a headline feature. They are expensive, require domain/legal validation, and would dilute the portfolio story.

---

## 4. Graphics upgrade strategy

No performance numbers are available; costs below are qualitative **[Estimate]**. All named resources were license-checked in §8.

| Current limitation [Verified] | Proposed improvement | Visual impact | Difficulty | Performance cost | License |
|---|---|---|---|---|---|
| Synthetic lighting, no IBL | 1–2K HDRI from Poly Haven via `RGBELoader`/`EXRLoader` + `PMREMGenerator`; keep ACES | Very high — believable glass/metal/reflections | Easy | Low–medium; 1–2K HDRI, dispose source | CC0, no attribution |
| Flat procedural materials, checkerboard city | ambientCG PBR sets (wood, concrete, marble, fabric, metal), 1–2K maps, normal/roughness/AO | Very high | Medium | Medium; KTX2 recommended | CC0, no attribution |
| Primitive furniture | 6–10 self-modelled GLB pieces in Blender + a few Kenney CC0 props | Very high | Medium–Hard | Medium; instancing for repeats | Blender GPL tool, output yours; Kenney CC0 |
| SSAO + Bloom + Outline only | Add GTAO + SMAA + OutputPass from Three.js addons | Medium–High — cleaner contact shading and edges | Medium | Medium GPU cost | MIT |
| Flat roads/buildings | Varied facade materials, instanced trees/street props, subtle sidewalk curbs | High | Medium | Low–medium with instancing | CC0 assets |
| Abrupt camera jumps | Eased transitions already exist; extend with preset "cinematic" viewpoints and a guided tour | Medium | Easy–Medium | Negligible | Own code |
| All assets loaded eagerly | Manifest-based lazy loading, KTX2/Draco/meshopt, texture disposal, quality tiers | Medium (UX/perf) | Medium | Reduces initial load | Apache 2.0 Draco; MIT meshopt (attribution requested) |
| Mobile GPU risk | Cap pixel ratio (already capped at 2), reduce shadow map on mobile, disable GTAO/SMAA on low tier, 1K textures | Medium | Medium |Protects mobile | Own code |

**Integration sequence:** HDRI → PBR textures → GTAO/SMAA → GLB furniture → city facades → lazy loading. Each step is independently verifiable and reversible. **Never** upgrade all at once; no baseline benchmark exists yet, so record frame times before and after each step using a real device (not headless Chromium).

**Free resources recommended specifically:** Poly Haven HDRIs (`studio_small_08`, `kloppenheim_06` style studio/sky sets), ambientCG wood/concrete/fabric/marble sets, Kenney "Furniture Kit"/"City Kit" for coherent low-poly placeholders, self-modelled Blender GLB furniture, Three.js official addons. Khronos sample models are useful for loader testing, not as a content library.

---

## 5. Technology comparison and final stack recommendation

| Option | Migration complexity | Runtime performance | Maintainability | Ecosystem | Learning value | Portfolio value | Breakage risk |
|---|---|---|---|---|---|---|---|
| **Vanilla Three.js (keep)** | None | Direct render loop, no reconciler | Low today; improvable by extracting modules from `app.js` | Three.js addons, import map | High for 3D fundamentals | High for 3D/graphics roles | None |
| **Gradual TypeScript** | Low–medium; file-by-file | No runtime cost | High — types for `state`, `ctx`, bus events, templates | Strong | High — type-safe architecture | High — engineering discipline signal | Low if gradual |
| **React Three Fiber** | Very high — imperative 5,220-line rebuild | Comparable when used correctly | High once converted | drei/ecosystem | Medium–High for React roles | Medium-High for product roles | Very high |
| **React + plain Three.js** | High — UI rewrite | Same as vanilla | Medium | React UI ecosystem | Medium | Medium | High |
| **Next.js wrapper** | High — SSR boundaries, client-only canvas | Same + runtime overhead | Medium-High | SEO, routing | Medium | Medium (mostly SEO story) | High |
| **Babylon.js** | Rewrite | Strong large-scene/XR | High | Strong tooling | Medium | Low for this brief | Very high |
| **Three.js WebGPU / TSL** | High renderer/materials port | Potentially better; WebGL 2 fallback | Medium | Evolving | High | Medium-High if done well | High if used as main path |

### Explicit answers

1. **Should this remain vanilla Three.js?** **Yes, for the next 6–12 months.** It has zero framework overhead, full control of the loop, and the vendored r160 code already works. No evidence justifies a rewrite.
2. **Is TypeScript worth introducing gradually?** **Yes.** Start with pure modules (`bus.js`, `ws.js`, `spatial-analysis.js`, `report.js`, `cost-delta.js`), then type the `ctx` contract. This would catch the area/type/validation bugs found in the audit without changing runtime behavior.
3. **When would React or Next.js add value?** Only if you deliberately move the surrounding UI into React (componentized panels, shared UI library) or need SEO/content pages. Next.js is a *wrapper* improvement, not a rendering improvement. Not now.
4. **Would Babylon.js justify a rewrite?** **No.** Its advantages (XR, large-scene tooling) are not project requirements. The migration cost would destroy working domain logic.
5. **Should WebGPU be an experiment or main renderer?** **Optional branch experiment only.** In 2026 WebGPU ships broadly (Chrome/Edge 113+, Safari 26+, Firefox on major desktop platforms) but platform gaps remain (older macOS/iOS, Firefox Linux/Intel Mac, WebViews); Three.js `WebGPURenderer` falls back to WebGL 2. Keep WebGL 2 as the production floor. **[Research]** migration requires TSL node materials and `RenderPipeline` postprocessing — not a first refactor.
6. **Which technologies most improve your engineering skills?** TypeScript, automated testing (`node:test` + Playwright), profiling/devtools, Three.js internals (render targets, loaders, PMREM), accessibility standards, and CI. **GLSL later** for a specific shader. **Python** only as an optional offline asset/analysis script. **C++/Rust add no value here** and should not be added to inflate the stack.

### Final recommended stack (next 6–12 months)

- **Runtime:** vanilla JavaScript ES modules + Three.js (keep vendored r160, plan a pinned incremental upgrade) + EffectComposer addons + jsPDF, all static on Vercel.
- **Quality:** TypeScript in selected modules via a incremental config, ESLint, Prettier, `node:test` for pure logic, Playwright smoke tests, GitHub Actions CI.
- **Assets:** CC0 HDRIs/textures/models, GLB + KTX2/Draco where useful, local manifest with attribution file.
- **Deferred:** React/R3F, Next.js, Babylon.js, WebGPU main path, Python/C++/Rust.

---

## 6. Prioritized engineering backlog

Ordered by severity; correctness before features.

| # | Issue | File/module | Severity | User impact | Recommended fix | Dependencies | Test required |
|---|---|---|---|---|---|---|---|
| 1 | Project name injected into `innerHTML` | `js/modes.js:79-81`, `app.html:59` | High | Potential script/markup injection from user-editable field | Use `textContent` or `esc()` from `js/ws.js:12`; sanitize on input | None | Unit test with `<img onerror=...>` string in name |
| 2 | Room area contradiction (120 vs 80 m²) | `js/app.js:182,3602`, `js/report.js:19,54` | High | Incorrect density, cost/m², reports | Derive `roomArea` from room geometry or make template area authoritative everywhere | None | Assert report area === geometry area for all 24 templates |
| 3 | Rotation bypasses overlap/boundary checks | `js/app.js:3109-3114,4655-4668` | High | Items can overlap walls/furniture, breaking analysis | Route through same `clampToRoom`/`findCollidingItem` path as drag; reject invalid rotation | `spatial-analysis.js` | Test rotate near wall and near another item |
| 4 | Non-cancellable RAF loops / stacked animations | `js/app.js:3130-3147,5064-5101,4362-4365` | Medium-High | Camera/export animations fight; potential memory growth | Store handles, cancel on new action/dispose; single RAF owner | None | Playwright: rapid export open/close + view switches, count RAF handles |
| 5 | Unguarded `window.jspdf` use | `js/app.js:5363,5380` | Medium | PDF buttons crash if vendor script fails | Reuse `workspace.js:41-44` guard; show toast fallback | None | Test with jsPDF script blocked |
| 6 | Only one wall-gap issue reported | `js/spatial-analysis.js:263-279` | Medium | Multiple clearance failures hidden | Iterate all gaps, emit one issue per wall | None | Unit test with two failing walls |
| 7 | Undo margin drift | `js/app.js:3215-3217,3354,3372` | Medium | Item jumps after undo near walls | Store resolved x/z/rotation in history; validate on restore | None | Place near wall → undo → redo → assert position |
| 8 | Cost delta explanation mismatch | `js/cost-delta.js:24-26,45-50` | Low-Medium | Confusing quotation UI | Show base + fees explicitly | Shared cost constants | Unit test delta text vs value |
| 9 | Landing/app model mismatch | `index.html:1440-1443,1609` vs `js/app.js:576` | Medium | "Single source of truth" claim false | Drive drafter from shared constants or reword copy | Shared config module | Compare displayed dimensions to app |
| 10 | Accessibility blockers | `index.html:1075`, `app.html:684`, CSS tokens | High | Keyboard/screen-reader users blocked | Skip links, keyboard drafter, dialog focus trap, aria-pressed, contrast ≥4.5:1 | None | axe-core / Playwright keyboard tests |
| 11 | No tests / no CI | Repository-wide | High | Regressions undetectable | Add package.json, node:test, Playwright smoke, GitHub Actions | npm deps (dev only) | CI green on push |
| 12 | README factual errors | `README.md:17-19,251-254` | High | Credibility damage | Rewrite as portfolio docs with accurate claims | Audit file | Review checklist |
| 13 | Save/load data integrity | `js/app.js:4897-4971` | Medium | Malformed localStorage can corrupt scene | Validate numeric ranges and item types on load; schema version + migration | None | Fuzz localStorage payload |
| 14 | Render-loop hotspot | `js/app.js:4753-4761`, `measure.js:161` etc. | Medium | Frame cost on mid-range laptops | Cache DOM rects, avoid per-frame traversal/allocations, instancing | Profiling baseline | Measure frame time on real device |
| 15 | Repository clutter | root PNGs, `.kilo/` | Low | Reviewer confusion | Move to private backup/archive with explanation | None | `git ls-files` review |

---

## 7. Feature roadmap phases

All hour figures are **[Estimate]** for one developer. "Free" means no paid assets/services needed. Every row includes priority, value, difficulty, hours, free tools, dependencies, acceptance criteria and verification.

### Phase 0 — Critical bugs and reliability (P0)

| Feature/task | User value | Technical value | Difficulty | Hours | Free tools/assets | Dependencies | Acceptance criteria | Verify |
|---|---|---|---|---|---|---|---|---|
| Escape project-name HTML sink | Safe editing | Secure DOM handling | Easy | 1 | None | `ws.js:12` | Typing `<b>x</b>` displays literal text | Unit test + browser |
| Fix area inconsistency | Correct reports | Single source of truth | Easy | 2 | None | None | Geometry area === reported area for all templates | Unit test loop |
| Rotate through validation | Reliable layout | Reused rules | Medium | 3 | None | `spatial-analysis.js` | Invalid rotations rejected with toast | Playwright rotate tests |
| Cancel RAF loops | Stable UI | Lifecycle correctness | Medium | 4 | None | None | No stacked export animations; camera flights cancel | Browser stress test |
| Guard jsPDF + error boundary | App never silently dies | Robustness | Easy | 2 | None | None | PDF failure shows toast, app continues | Block script in browser |
| Fix wall-gap reporting | Complete compliance | Analysis correctness | Easy | 2 | None | None | Two failing walls produce two issues | Unit test |
| Truthful README + docs | Trust | Documentation | Easy | 3 | Markdown | Audit | All claims match source | Manual review |
| Add tests + CI | Confidence | Engineering credibility | Medium | 8 | node:test, Playwright, GitHub Actions | npm (dev) | CI green; ≥ pure-logic tests + smoke test | `npm test` / CI run |

**Phase 0 total [Estimate]: ~25 hours.** Essential, not optional.

### Phase 1 — Visual upgrade (P1)

| Feature/task | User value | Technical value | Difficulty | Hours | Free tools/assets | Dependencies | Acceptance criteria | Verify |
|---|---|---|---|---|---|---|---|---|
| HDRI IBL (1–2K) | Believable materials | PMREM/RGBELoader pipeline | Easy | 4 | Poly Haven CC0 HDRI | `RGBELoader`, `PMREMGenerator` | Environment reflections visible; source texture disposed | Screenshot before/after |
| PBR texture library | Real wood/stone/fabric | Material system | Medium | 8 | ambientCG CC0 maps | Texture/KTX2 loader | At least 5 material presets applied | Screenshot + smoke test |
| GTAO + SMAA + OutputPass | Cleaner shading | Modern postprocessing | Medium | 5 | Three.js addons (MIT) | Existing composer | No visual regressions; quality tiers respected | Screenshot per tier |
| GLB furniture set | Real silhouettes | Loader + LOD basics | Medium | 12 | Blender, Kenney CC0 | `GLTFLoader`, optional Draco/meshopt | 6–10 items load with correct scale and collisions | Placement test |
| City facade/texture pass | Removes checkerboard look | Instancing/material reuse | Medium | 8 | ambientCG/Poly Haven | Phase 1 assets | Buildings have varied PBR facades | Screenshot city view |
| Lazy asset manifest | Faster start | Loading/memory management | Medium | 6 | JSON manifest | Loader queue | Assets load on demand; no console errors | Network panel |
| Metadata/favicon/OG | Shareability | SEO basics | Easy | 1 | Existing logo | None | OG preview renders; no favicon 404 | Live share debugger |

**Phase 1 total [Estimate]: ~44 hours.** Highest visual ROI. Record baseline screenshots first.

### Phase 2 — Product and workflow improvements (P1–P2)

| Feature/task | User value | Technical value | Difficulty | Hours | Free tools/assets | Dependencies | Acceptance criteria | Verify |
|---|---|---|---|---|---|---|---|---|
| Real traffic/pedestrian agents | City feels alive | Simulation loop | Medium | 10 | Own code | Existing city routes | Moving agents follow roads; no frame drop at low tier | Browser observation |
| Grid + wall snapping | Precision placement | Geometry helpers | Medium | 6 | Own code | `spatial-analysis.js` | 0.25 m snap; rotation validated | Unit + browser |
| Measured egress paths | Real compliance feature | Pathfinding on grid | Hard | 20 | Own code | Analysis model | Paths derived from geometry, not fixed curves | Unit tests on known layouts |
| Project save/load files | Portability | Schema versioning | Medium | 6 | JSON | Serializer | Export then import restores identical layout | Round-trip test |
| Guided first-run flow | Onboarding | UX state | Easy | 4 | Existing modal markup | CSS fix | Welcome appears once and is dismissible | Browser test |
| Mobile control parity | Mobile usability | Responsive UI | Medium | 5 | CSS/HTML | None | Quality/FX reachable via palette on mobile | Emulated viewport |
| Accessibility completion | Inclusive product | WCAG alignment | Medium | 8 | axe-core | Phase 0 | No critical axe violations; keyboard drafter works | axe + manual keyboard |

**Phase 2 total [Estimate]: ~59 hours.** Do only after Phases 0–1.

### Phase 3 — Architecture and TypeScript (P2)

| Feature/task | User value | Technical value | Difficulty | Hours | Free tools/assets | Dependencies | Acceptance criteria | Verify |
|---|---|---|---|---|---|---|---|---|
| Extract `city.js`, `furniture.js`, `analytics.js`, `export.js` from `app.js` | Fewer regressions | Modular architecture | Hard | 24 | None | Phase 0 tests | `app.js` reduced to orchestration; all smoke tests pass | CI + diff review |
| Type `bus`, `ws`, `spatial-analysis`, `report`, `cost-delta` | Safer contracts | TypeScript adoption | Medium | 12 | TypeScript (dev) | None | `tsc --noEmit` passes; no runtime change | CI |
| Typed `ctx` interface | Clear module boundary | Architecture documentation | Medium | 6 | TS types | Module extraction | All modules consume typed ctx | Build |
| Shared constants module | Removes magic numbers | Configuration hygiene | Easy | 4 | None | None | Cost rates/weights defined once | Unit test |
| ESLint + Prettier + ADRs | Consistent code | Process maturity | Easy | 4 | ESLint/Prettier | package.json | CI lint passes; `docs/decisions/` populated | CI |

**Phase 3 total [Estimate]: ~50 hours.** Do not start before Phase 0 tests exist.

### Phase 4 — Advanced graphics / optional WebGPU (P3)

| Feature/task | User value | Technical value | Difficulty | Hours | Free tools/assets | Dependencies | Acceptance criteria | Verify |
|---|---|---|---|---|---|---|---|---|
| WebGPU branch experiment | Forward-looking skill | Renderer/TSL knowledge | Hard | 24 | Three.js `three/webgpu` (MIT) | Phase 3 modules | Branch renders same scene with WebGL 2 fallback | Manual A/B comparison |
| Custom GLSL/WGSL shader (glass or annotation) | Distinct visual | Shader skill | Hard | 16 | Three.js | Phase 4 branch | Shader compiles on both backends | Screenshot both |
| Multi-floor model | Product depth | Data model redesign | Hard | 40 | Own code | Major state refactor | Two floors switch correctly | Playwright |
| AI-assisted placement (rule-based first) | Differentiator | Algorithm work | Hard | 30 | Own rules; no paid API | Analysis engine | Suggestions obey clearance rules | Unit test |

**Phase 4 total [Estimate]: ~110 hours.** Optional experiments; postpone until Phases 0–3 and 5 are complete.

### Phase 5 — Portfolio presentation (P1 for employability)

| Feature/task | User value | Technical value | Difficulty | Hours | Free tools/assets | Dependencies | Acceptance criteria | Verify |
|---|---|---|---|---|---|---|---|---|
| Portfolio README rewrite | Recruiter comprehension | Documentation | Easy | 4 | Markdown + screenshots | Phase 0 doc fixes | 30-second understanding test with a peer | Read-through |
| Architecture diagram + ADRs | Engineering communication | Design documentation | Easy | 4 | Mermaid | Phase 3 | Diagram matches actual modules | Review |
| 60–90 s demo video | Live proof | Demonstration | Easy | 3 | Screen recorder | Stable demo | Shows place → compliance → export | Watch |
| Performance methodology page | Honest measurement | Profiling discipline | Medium | 6 | DevTools, Playwright | Baseline device | Documents device, settings, frame times (no invented numbers) | Reproduce |
| ATTRIBUTION.md | Legal clarity | License hygiene | Easy | 2 | Existing vendor headers | None | All third-party assets listed with license URLs | Review |
| GitHub issue/PR workflow | Process evidence | Collaboration signal | Easy | 2 | GitHub | None | Real PRs with descriptions and linked issues | GitHub history |

**Phase 5 total [Estimate]: ~21 hours.** Highest portfolio ROI per hour; can start in parallel with Phase 0 documentation work.

---

## 8. Free resources and verified license matrix

| Source | License (verified) | Attribution obligation | Commercial use | Recommended types / formats | Notes |
|---|---|---|---|---|---|
| **Poly Haven** https://polyhaven.com/license | **CC0 1.0** — verified from publisher page | None required; credit appreciated; don't claim authorship | Unrestricted | HDRIs (`.hdr`/`.exr`, 1–2K), PBR textures, some GLB models | Website ToS forbids scraping; use API with User-Agent if automating. |
| **ambientCG** https://ambientcg.com/license | **CC0 1.0** — verified | None required; suggested credit optional | Unrestricted | 1K/2K Color/NormalGL/Roughness/Metalness/AO sets, HDRIs | Use NormalGL for Three.js; include raw files freely. |
| **Kenney** https://kenney.nl/assets | **CC0** — verified via Khronos official README; keep pack `LICENSE.txt` | None | Unrestricted | Low-poly 3D kits, furniture/city props (`.glb`/`.obj`) | Ideal coherent placeholders. |
| **Khronos glTF Sample Assets** https://github.com/KhronosGroup/glTF-Sample-Assets | Repo **CC BY 4.0**; **each model has its own license** — verified from README | Per model: many CC0, some CC BY with named credit | Per model; exclude restrictive ones | `.glb` for loader/material testing | Not a content library; check each model directory README. |
| **Blender** https://www.blender.org/about/license | Software GPL; **artwork you create/export is yours** | None for exported models | Unrestricted | Self-modelled furniture → glTF 2.0 `.glb`, Principled BSDF PBR | GPL applies to distributing Blender itself/add-ons, not your models. |
| **Three.js** MIT (vendored header verified) | MIT | Keep existing notice | Unrestricted | Addons: RoomEnvironment, PMREM, GTAO, SMAA, GLTFLoader, KTX2Loader | Example **assets** inside examples have separate licenses — check. |
| **jsPDF 2.5.1** MIT (vendored header verified) | MIT | Keep header | Unrestricted | PDF generation | Already integrated. |
| **Tailwind browser build 4.3.3** MIT [Research] | MIT | Keep license if redistributed | Unrestricted | Utility CSS runtime | No embedded header in vendored minified file; record in ATTRIBUTION. |
| **Font Awesome Free 6.4.0** (vendored header verified) | Icons CC BY 4.0, Fonts SIL OFL 1.1, Code MIT | Already preserved in `all.min.css` | Unrestricted with notice | Icons/webfonts | Do not remove header. |
| **Google Fonts** SIL OFL 1.1 for these families [Research] | OFL | None in designs; keep `OFL.txt` if self-hosting | Unrestricted | JetBrains Mono, Plus Jakarta Sans, Syne | Already used via CDN link. |
| **Sketchfab downloads** | Per model: CC0/CC BY/NC/SA/ND + Fab terms [Research] | Depends on model | Exclude NC/ND | Downloadable CC0/CC BY furniture | Record license per model; never assume platform-wide. |
| **Quaternius** | Site says CC0 but redistribution statements conflict [Research] | Verify per pack | Conditional | Low-poly props | ⚠️ Do not rely on until pack license text is checked. |
| **Draco / meshopt** | Apache 2.0 / MIT [Research] | Draco NOTICE; meshopt attribution requested | Unrestricted | Geometry compression | Include third-party notices in ATTRIBUTION. |

**Rule for implementation:** download assets individually, save the source URL + license + date in `ATTRIBUTION.md`, and prefer CC0. Never bulk-scrape. Never remove existing vendor notices or the project MIT LICENSE.

---

## 9. Difficulty and realistic time estimates per phase

| Phase | Focus | Hours [Estimate] | Essential? | 80/20 verdict |
|---|---|---|---|---|
| 0 | Bugs, security, truthful docs, tests, CI | ~25 | **Yes** | Do first. Non-negotiable. |
| 5 (partial) | README, demo, attribution | ~10 of 21 | **Yes** | Do with Phase 0 for credibility. |
| 1 | HDRI, PBR, postprocessing, GLB, city | ~44 | **Visually essential** | Do next; biggest visible ROI. |
| 2 | Traffic, snapping, measured egress, save/load, a11y | ~59 | Mostly valuable | Pick 2–3 items only (snapping, save/load, accessibility). |
| 3 | Modularization + TypeScript + tooling | ~50 | **Engineering essential long-term** | Start only after tests exist. |
| 5 (rest) | Video, ADRs, perf methodology, PR workflow | ~11 | Yes | Finish after Phase 1–3. |
| 4 | WebGPU, shaders, multi-floor, AI | ~110 | **No** | Optional experiments only. |

**Essential 80/20 plan (~90–110 hours):** Phase 0 (25) + Phase 1 (44) + Phase 5 full (21) + selective Phase 2 items (~15). This delivers a trustworthy, better-looking, well-presented project with functioning tests. Everything else is optional.

---

## 10. Risks, dependencies, and what NOT to build

| Risk | Severity | Mitigation |
|---|---|---|
| Breaking working features during modularization | High | Phase 0 tests first; extract one module at a time; keep smoke tests green. |
| Visual upgrade hurts frame time on laptops/mobile | Medium | 1K/2K assets, KTX2, instancing, quality tiers; measure on real device. |
| License mistakes with third-party models | Medium | Per-asset license ledger; prefer CC0; avoid NC/ND and unverified packs. |
| Overclaiming compliance/legal accuracy | High | Label analysis as advisory; implement measured egress only if validated. |
| WebGPU migration churn | Medium | Branch only; keep WebGL 2 fallback; do not port existing materials yet. |
| Framework rewrite destroys domain logic | High | Do not rewrite; incremental TypeScript only. |
| Headless-only verification | Medium | Use real device browser checks and screenshots for visual claims; no invented FPS. |
| README/audit drift | Medium | Update docs in the same PR as code changes. |

**What NOT to build now:** BIM/IFC, structural engineering, legal building-code certification, multi-user backend, AI interior generation as headline, full React/Next/R3F conversion, Babylon.js rewrite, WebGPU as the only renderer, Python/C++/Rust additions, paid asset libraries, or more root-level screenshot clutter.

---

## 11. Final recommended portfolio narrative

**What a recruiter should understand in 30 seconds:** "A browser-native architectural planning instrument built with vanilla Three.js — place furniture in a 3D interior, see clearance/capacity/cost analysis live, and export a client PDF, with local-first persistence and a documented engineering architecture."

**Recommended case-study structure:** Problem → constraints (no backend, no paid assets) → architecture (module map + event bus) → hard problems (collision/clearance, undo/redo, PDF generation) → graphics pipeline (HDRI/PBR/postprocessing) → verification (tests, screenshots, measured frame times if available) → trade-offs (why no framework, why WebGL) → attribution.

### 10 highest-value improvements, in exact order

1. Rewrite README/docs to match the code (truthfulness).
2. Escape the project-name `innerHTML` sink (security).
3. Fix the 120/80 m² area inconsistency (correctness).
4. Route rotation through placement validation (correctness).
5. Add `node:test` unit tests + Playwright smoke test + CI (credibility).
6. Make a 60–90 s recorded demo and refresh screenshots (proof).
7. Add 1–2K Poly Haven HDRI with PMREM (visual impact per hour).
8. Add ambientCG PBR materials for wood/stone/fabric/concrete (visual impact).
9. Cancel RAF loops and guard jsPDF (stability).
10. Extract one module (`city.js` or `export.js`) from `app.js` (maintainability).

### First 3 tasks to implement

1. **Documentation truth pass** — README + `docs/` + `ATTRIBUTION.md` (≈6 hours, no risk).
2. **P0 correctness/security batch** — items 1–5 of the backlog (≈8 hours, test-covered).
3. **Baseline verification** — add tests/CI and capture before-screenshots + a real-device frame-time measurement method (≈8 hours).

### Deliberately postpone

WebGPU main renderer, React/R3F/Next/Babylon conversion, multi-floor, AI assistance, legal code compliance, backend collaboration, additional languages, and any paid assets.

### Recommended technology stack (6–12 months)

Vanilla JS ES modules + Three.js (pinned, incrementally upgraded) + Three.js addons + jsPDF + Tailwind/Font Awesome as currently vendored; static Vercel hosting; TypeScript added file-by-file; `node:test` + Playwright + GitHub Actions; CC0 HDRI/textures/models with a license ledger. WebGPU remains a branch experiment.

### Honest assessment of portfolio potential

ZKR Atelier already demonstrates more engineering depth than a typical 3D portfolio toy: a 5,220-line application, 13 modules, procedural geometry, analysis heuristics, undo/redo, exports and a real product site. Its current ceiling is limited by **inaccurate documentation, weak testing, accessibility gaps, and diagrammatic visuals** — not by the choice of vanilla Three.js. Completing Phases 0, 1, 3 and 5 would make it a **strong, defensible portfolio project** for frontend, full-stack and 3D graphics roles. It will not be mistaken for commercial CAD/BIM, and it should not be presented as such; its strength is being an honest, local-first, visually coherent planning instrument with verifiable engineering decisions behind it.

---

*This document is a plan only. No implementation, asset download, package installation, Git operation, license change, or deployment change was performed. All hours, difficulty ratings and portfolio judgments are estimates and recommendations.*
