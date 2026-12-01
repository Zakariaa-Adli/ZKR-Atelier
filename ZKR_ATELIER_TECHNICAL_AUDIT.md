# ZKR Atelier — Technical, Product & Portfolio Audit

**Date:** 2026-12-01
**Repository:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live site:** https://zkr-atelier.vercel.app
**Branch audited:** `main` at `980f830` (`Add MIT license and copyright notices`)
**Scope:** complete repository inspection, source-code audit, live-browser smoke tests, screenshot review, and external research on free resources and 2026 graphics technology.

---

## Evidence conventions

- **[Verified]** — read directly from repository files or observed in the live browser session.
- **[Runtime]** — observed while driving the deployed site with a browser automation session.
- **[Inference]** — code-derived conclusion that was not exercised at runtime.
- **[Research]** — external source; URLs and license status included.
- **[Estimate]** — planning estimate, not a measured result.

**Limitations (important):** No GPU profiling or frame-time benchmark was completed — an attempted headless `requestAnimationFrame` sampling run timed out, so **no FPS or memory numbers are reported**. No physical mobile device, no Firefox/Safari matrix, no Lighthouse run, no legal advice, and no user-session testing were performed. Visual judgments are based on the repository screenshots and the headless browser view, not a calibrated monitor or a designer review.

---

## 0. Executive summary

ZKR Atelier is a **substantial, working, single-page architectural planning prototype** with a distinctive visual identity and more real functionality than a typical portfolio demo. It is worth keeping. It is **not** currently a production-grade architectural tool, and several claims in its README overstate what the code actually does.

**What is genuinely strong [Verified/Runtime]:**

- A large, functional 3D editor: procedural room/city geometry, furniture catalog (24 templates), placement/drag/rotate/duplicate/delete, boundary and overlap checks, undo/redo, measurement, cost rollups, HTML/PDF reports, keyboard shortcuts, command palette, three working modes, and responsive panels.
- The landing page has a coherent editorial design system ("Plate I–V"), strong typography, honest "reference rules only" language, and a responsive image pipeline.
- The deployed site loads with **zero console errors**; WebGL initializes; the default 36-item café template renders; placement, undo and redo were exercised successfully; localStorage persistence is active; city-view switching works **[Runtime]**.

**What is weak or misleading [Verified]:**

- `js/app.js` is roughly **5,500 lines** and owns scene, city, UI, analytics, persistence and export in one module scope. This is the dominant maintainability liability.
- **City traffic and pedestrians are not implemented** — the source states the street is "deliberately still" (`js/app.js:1439-1441, 4818-4819`) and "activity %" is a sine-wave formula, while `README.md:251-254` claims a working system.
- **Fire-egress compliance is illustrative**, not measured: status is a seat-count comparison (`js/app.js:3650-3653, 4192-4295`) and report text admits paths are not measured (`js/report.js:147,155,259,267`).
- No `package.json`, bundler, linter, formatter, test suite, CI, CSP, or SRI; four large CSS layers use overlapping breakpoints and `!important` overrides.
- Multiple correctness issues: area inconsistency (120 m² geometry vs 80 m² reported), an unsanitized `innerHTML` sink for the editable project name (`js/modes.js:79-89` + `app.html:59`), rotation bypassing placement rules, and non-cancellable animation loops.
- Accessibility gaps: no skip links, non-keyboard-operable landing drafter canvas, incomplete dialog focus management, several contrast ratios below WCAG AA, and very small (8–11 px) workspace labels.
- Graphics are **diagrammatic, not photoreal** — screenshots show checkerboard-textured blocks and flat urban geometry [Verified visually]. This is the largest opportunity for visible improvement.

**Verdict:** Keep and **gradually modernize**. Do not rebuild. The existing implementation contains years of accumulated domain logic that would be expensive to recreate; the highest-return work is modularization, truthful documentation, accessibility fixes, and a free PBR/HDRI/lighting upgrade.

---

## 1. Current architecture [Verified]

### 1.1 Deployment model

| Item | Finding |
|---|---|
| Build tooling | None. No `package.json`, lockfile, bundler, TS config, linter or tests. |
| Hosting | Static root deployment; `vercel.json` is only `{"outputDirectory": "."}`. |
| Module system | Native ES modules via import map in `app.html:19-26`, mapping `three` and `three/addons/` to `js/vendor/three/`. |
| Entrypoints | `index.html` (landing, inline CSS/JS including a 2D drafter at `index.html:1413-1778`) and `app.html` (workspace). |
| Scripts | `js/app.js` and `js/ui-enhancements.js` (`app.html:729-730`). |
| CSS | Four local layers: `main.css`, `enhancements.css`, `polish.css`, `workspace.css` (`app.html:8-11`). |
| Vendored libraries | Three.js r160 + addons, jsPDF 2.5.1, Tailwind browser build 4.3.3, Font Awesome 6.4.0 + webfonts. Only Google Fonts is remote. **README.md:17-19 incorrectly says these load from CDNs.** |
| Licensing | MIT `LICENSE`, © 2026 Zakariaa Adli; third-party notices preserved in vendor headers and README. |

### 1.2 Module ownership

- `js/app.js` (~5,500 lines) owns renderer/scene (`:200-214`), lights/sky (`:513-573`), room (`:575-743`), city (`:747-2047`), furniture factories and catalog (`:2049-3623`), analytics (`:3631-3893`), cost (`:3926-3983`), camera/views (`:4297-4448`), render loop (`:4732-4850`), persistence (`:4897-4971`), keyboard (`:4973-5036`), export (`:5038-5423`) and boot (`:5425-5514`).
- `js/ws.js:5-10` holds shared workspace state (`ctx`, `mode`, `overlay`, `issue`).
- `js/bus.js:12-23` is a 24-line `Map<string, Set<fn>>` emitter; `emit()` wraps handlers in try/catch. `app.js` emits `layout`, `selection`, `itemchange`, `scale`, `baseline`; other modules subscribe.
- `js/workspace.js:16-30` receives a `ctx` object from `app.js:5443-5457`, wires modules, and returns a per-frame callback invoked at `app.js:4764`.
- Feature modules: `inspector.js` (322 lines), `report.js` (282), `spatial-analysis.js` (302), `command-palette.js` (183), `measure.js` (162), `spatial-overlay.js` (141), `ui-enhancements.js` (125), `modes.js` (103), `cost-delta.js` (56), `ws.js` (36), `bus.js` (24).

### 1.3 Technical debt [Verified]

1. **Monolith:** `app.js` has no module boundaries for its own concerns; `updateStats()` alone is ~136 lines (`:3631-3767`) and `drawExportSheet()` ~248 lines (`:5112-5359`).
2. **DOM coupling:** state functions write UI text/style directly; `inspector.js:45-54` physically moves DOM nodes between panel and bottom sheet; `ui-enhancements.js:89-127` rewires the DOM at boot.
3. **Duplication:** severity colours (`measure.js:15`, `spatial-overlay.js:18-19`, `report.js:12-13`), cost rates (`app.js:3928-3929`, `report.js:58`, `cost-delta.js:3-5`), status mapping, disposal loops and presentation-summary calculations repeated instead of shared.
4. **Magic numbers:** score weights `0.35/0.25/0.2/0.2` (`app.js:3722`), efficiency multiplier `×3.1` (`:3705`), `cityValueBase = 96400000` (`:192`), hardcoded export-sheet geometry (`:5173-5191`).
5. **Error handling:** try/catch only around localStorage, the welcome flag, bus dispatch and palette commands. Many unguarded DOM dereferences (`:3391-3395, 4441, 4522, 5362, 5380`); a missing element aborts initialization.
6. **Listener/RAF lifecycle:** no `removeEventListener` in first-party code; `runExportAnimation()` (`:5064-5110`) and `focusOnPoint()` (`:3141-3149`) have no cancellation handle.
7. **Performance-sensitive paths:** per-frame composer chain (SSAO + Bloom + Outline + Output, `:362-389, 4847`), per-frame `egressGroup.traverse` (`:4753-4761`), several `getBoundingClientRect()` reads per frame (`measure.js:161`, `spatial-overlay.js:145`, `app.js:2865, 4627`), per-event raycasting, O(n²) `analyzeLayout` on layout changes. Pixel ratio capped at 2 (`:208, 427`); 2048 shadow map with PCFSoft (`:556-557, 210`).
8. **README staleness:** CDN claim, "app.js unchanged", circle-based collision claim, "index.html no inline CSS/JS", and traffic claim all contradict the code.

---

## 2. Feature-by-feature audit

Statuses are based on source inspection; Runtime rows were exercised on the live deployment.

| Feature | Evidence | Status | Notes |
|---|---|---|---|
| 3D scene initialization | `js/app.js:200-214, 513-743` | Implemented | WebGLRenderer, ACES tone mapping, PCFSoft shadows, procedural room/lights. Runtime: WebGL context active, no console errors. |
| Camera orbit / first-person / views | `js/app.js:242-350, 4297-4448` | Implemented | OrbitControls + PointerLockControls, WASD, view transitions. No collision in walkthrough (`:329-333`). Runtime: City/Floor/3D toggles switch `body.dataset.view`. |
| Furniture placement / drag / rotate / duplicate / delete | `js/app.js:2735-2749, 2804-2827, 3026-3093, 3116-3124, 4655-4668` | Implemented | Runtime: selecting "Dining Chair" then clicking the floor changed 36 → 37 items; cost delta showed `+$114`. |
| Boundary + collision | `js/app.js:2961-3015`, `js/spatial-analysis.js:63-77, 168-206` | Implemented (heuristic) | Oriented/circle footprints with 0.08 m buffer; rotation skips checks (`app.js:3109-3114`). |
| Undo / redo | `js/app.js:3306-3392` | Implemented | Runtime: undo returned 37 → 36, redo 36 → 37. Not persisted across reload. |
| Templates / catalog | `js/app.js:2639-2718, 3414-3623` | Implemented | 24 templates; template placement uses legacy `skipBoundaryCheck` (`:3167-3173`). |
| City visualization | `js/app.js:747-2047, 4818-4819` | Implemented as static procedural scene | Buildings/roads/trees render; activity value is a sine formula, not simulation. |
| Traffic / pedestrians | `js/app.js:1439-1441` | **Not implemented** | Street is "deliberately still"; README claim is false. |
| Fire-egress compliance | `js/app.js:3650-3653, 4192-4295`, `js/report.js:147,155,259,267` | Partial / illustrative | Status based on seat count; paths are fixed curves and explicitly not measured. |
| Capacity / accessibility analysis | `js/app.js:3631-3697`, `js/spatial-analysis.js:28-51, 227-285` | Implemented as heuristic | Real geometry checks with 0.90 m / 0.495 m / 0.08 m thresholds; not legal code verification. Runtime: "Tight clearance" shown in analytics. |
| Cost estimation | `js/app.js:3926-3983`, `js/cost-delta.js:10-60` | Implemented | One shared breakdown (12% delivery, 8% contingency); rates duplicated in three files. |
| Measurement tool | `js/measure.js:24-175`, `js/app.js:5458` | Implemented | Persistent, snapping, serialized to localStorage. |
| Export / PDF reports | `js/report.js:16-305`, `js/app.js:5038-5423` | Implemented | HTML report, vector PDF report, layout-sheet PDF, quote PDF; jsPDF guarded inconsistently (`workspace.js:41-44` vs `app.js:5363`). |
| Shortcuts / command palette | `js/app.js:4973-5036`, `js/command-palette.js:13-197` | Implemented | Ctrl/⌘K, mode-aware commands, Escape precedence. |
| Responsive / mobile panels | `js/app.js:4670-4713`, `js/inspector.js:45-54`, `css/enhancements.css:85-88` | Implemented | Drawers, scrim, bottom-sheet inspector; render FX/quality controls unavailable on mobile. |
| Modes (Design/Inspect/Present) | `js/modes.js:20-112` | Implemented | Mostly CSS class switching with JS gesture/resize handling. |
| Persistence | `js/app.js:4897-4971` | Implemented | `zkr-atelier-session-v1` key observed in localStorage at runtime. |

### Concrete code-derived defects [Verified; Inference where noted]

1. **Area inconsistency:** room is 12 × 10 m (`app.js:576`) but `loadTemplate` sets `state.roomArea` from imperial conversion to 80 m² (`:3602`); reports show 12 × 10 m alongside 80 m² (`report.js:19,54`).
2. **Single wall-gap report:** `spatial-analysis.js:263-279` uses `gaps.find(...) || gaps[0]`, so only one wall issue is recorded even if several walls fail.
3. **Rotation bypasses placement rules** (`app.js:3109-3114, 4655-4668`) despite inspector copy claiming parity with dragging (`inspector.js:164`).
4. **Potential HTML injection [Inference]:** project name is `contenteditable` (`app.html:59`) and injected into `innerHTML` in `js/modes.js:79-89` without the `esc()` helper available in `ws.js:12`.
5. **Concurrent animations [Inference]:** `focusOnPoint` and `transitionToView` can both write camera/control state; `runExportAnimation` RAF chains can stack.
6. **Cost-delta explanation mismatch:** `cost-delta.js:24-26` explains with raw item prices while the displayed delta includes 20% fees — matching the runtime observation (`+$114` for "Dining Chair added · $95 + fees").
7. **Undo margin drift:** history stores only id/type/x/z/rotation (`app.js:3215-3217`); undo/redo use the flat 0.5 m margin path (`:3354,3372`).
8. **Two-page model mismatch:** landing drafter hardcodes 12 × 5 m and 0.90 m (`index.html:1440-1443, 1609`) vs the app's 12 × 10 m and three-tier analysis, despite "single source of truth" copy.
9. **jsPDF inconsistency:** layout/quote buttons destructure `window.jspdf` unguarded (`app.js:5363,5380`); `workspace.js` guards it.

---

## 3. Graphics and visual audit

### 3.1 Verified visual state

The landing page is genuinely well designed: editorial plate numbering, hairline rules, mono labels, Syne/Plus Jakarta/JetBrains type scale, terracotta-on-paper palette, responsive `clamp()` sizing (`index.html:13-34, 75-108, 885-911, 921-1333`). Screenshots use responsive WebP/JPG srcsets and descriptive alt text.

The workspace graphics are **diagrammatic**: screenshots show checkerboard-textured tower blocks, flat road ribbons, uniform trees and a light blueprint grid. It reads as an architectural *instrument* or massing study, not a photorealistic visualization. The UI is dense — three information bands in the header, four CSS layers, 8–11 px labels — and sits somewhere between a design tool and an engineering dashboard.

### 3.2 What is already technically present [Verified]

- ACES filmic tone mapping, PCF soft shadows, 2048 shadow map (`app.js:200-214, 556-557`).
- EffectComposer chain with SSAO, Bloom, Outline and OutputPass (`app.js:362-389, 4847`) — a real post-processing pipeline.
- Day/night lighting presets and brand-colour recolouring (`app.js`, lighting UI in `app.html:488-509`).
- QUALITY tiers adjusting pixel ratio and effects (`app.js:361,422,427`).
- Procedural geometry helpers for furniture (`roundedBoxGeometry`, `materialVariant`, `taperedLegGeometry`) documented in README and present in `app.js:2049-2640`.

### 3.3 Biggest visual gaps [Verified / Research]

1. No IBL/HDRI environment — lighting is fully synthetic.
2. No PBR texture maps for wood, stone, concrete, fabric, glass or metal; materials are mostly flat colours/procedural checkerboards.
3. No imported real furniture models; all furniture is generated from primitives.
4. No model LOD/instancing strategy; repeated items are individual meshes.
5. No contact-shadow/AO ground treatment beyond SSAO; no soft area lights.
6. Cyan/cobalt remnants from an older theme fight the mineral/terracotta retheme (`css/main.css:369-423`, `css/enhancements.css:54,76,111`).
7. Welcome modal markup exists but is hidden with `display:none !important` (`css/polish.css:65-68`) — dead onboarding.
8. Landing metadata has no Open Graph, Twitter card, canonical, theme-color or favicon; the favicon request 404s **[Runtime]**.

### 3.4 Accessibility summary [Verified]

Strengths: `lang`, semantic landmarks on landing, broad ARIA labelling in the workspace, focus-visible styles, focus traps for export/cost dialogs, command-palette combobox semantics.

Gaps: no skip links; landing drafter canvas has no `tabindex`/role/label and no keyboard equivalent (`index.html:1075, 1712-1773`); help dialog declares `aria-modal` without focus trap (`app.html:684`, `app.js:4574`); view/city chips lack `aria-pressed`; notification container uses `role="menu"` without `menuitem` children; contrast risks (`#7D7971` on paper ≈ 4.12:1, terracotta on paper ≈ 4.02:1, white on terracotta ≈ 4.23:1) below WCAG AA 4.5:1; reduced-motion does not disable smooth scroll or JS time cycling.

---

## 4. Technology strategy

### 4.1 Recommendation: keep vanilla Three.js, modernize incrementally [Research + Verified]

The current stack has zero dependency-management overhead, full control of the render loop, and direct compatibility with the vendored Three.js r160 code. A framework migration would cost far more than it returns for a single-page viewer.

| Option | Performance | Maintainability / migration cost | Portfolio value | Verdict |
|---|---|---|---|---|
| **Vanilla Three.js (current)** | Direct `renderer.render`; no reconciler overhead. | Imperative; manual UI/state wiring; cheapest to keep and to adopt WebGPU/TSL later. | Strongest signal of raw graphics/engine competence. | **Keep.** |
| TypeScript (additive) | No runtime cost. | Typed state/ctx/bus contracts would catch many current bugs; gradual `.js` → `.ts` migration possible. | Strong signal of engineering discipline. | **Recommended, gradual.** |
| React Three Fiber | Same underlying Three.js call; differences typically within a few percent; bad React patterns, not R3F, cause slowdowns. | Declarative scene graph, Suspense, drei helpers; full rewrite of 5,500-line imperative app. | Good for product configurators / React teams. | **Not now.** Revisit only if UI moves to React. |
| Next.js + R3F | Same R3F plus SSR boundaries; canvas must be client-only. | Highest setup complexity; marketing/SEO benefits. | Full-stack 3D product signal. | **Optional later**, mainly for landing SEO. |
| Babylon.js | Strong large-scene/XR tooling; larger bundle; different API. | Effectively a rewrite. | Relevant for XR/enterprise. | **No evidence-based reason to switch.** |
| WebGPU / TSL (Three.js) | WebGPURenderer in `three/webgpu`; async init; falls back to WebGL 2. TSL node materials and node postprocessing exist. | Must port `ShaderMaterial`/`onBeforeCompile` to TSL and postprocessing to `RenderPipeline`; test with `forceWebGL`. | Forward-looking, but risky as a first migration. | **Experiment in a branch after modularization** — not a priority now. |

**WebGPU reality check [Research]:** WebGPU reached W3C Candidate Recommendation status in 2026 with broad Chrome/Edge support, Safari 26+ support, and Firefox support expanding by platform; roughly 84% of page views had support by mid-2026 (secondary tracker, not caniuse direct). The WebGL 2 fallback in Three.js means a WebGPU experiment does not have to abandon existing users. Treat specific browser version cutoffs as **partially verified**.

**Python:** useful only as an optional offline tool for geometry/cost analysis or asset batch processing. Adding a Python backend to a local-first static app would add hosting and security scope without user benefit. **Not recommended now.**

**GLSL/WGSL:** worthwhile later for a specific custom shader (e.g., better glass, water, or stylized annotations), not as a stack change. The project already consumes GLSL indirectly through Three.js materials.

---

## 5. Free tools and resources (licensing checked)

| Resource | What it improves | Free? | License / attribution [Research] | Difficulty | Perf cost | Integration |
|---|---|---|---|---|---|---|
| **Poly Haven** (polyhaven.com/license) | HDRI environment lighting; PBR textures; some GLB models. | Yes | **CC0 1.0**; no attribution required. Credit appreciated; do not claim authorship. API needs descriptive User-Agent; credit only if displaying live API content. | Easy | 1–2K HDRI + KTX2 textures: low–medium | `RGBELoader`/`EXRLoader` → `PMREMGenerator.fromEquirectangular()` → `scene.environment`; combine with ACES. |
| **ambientCG** (ambientcg.com/license) | Wood, marble, concrete, fabric, metal PBR sets; HDRIs. | Yes | **CC0 1.0**; no attribution required; suggested credit optional. | Easy | 1–2K JPG/PNG maps: low | Feed Color/NormalGL/Roughness/Metalness/AO into `MeshStandardMaterial`/`MeshPhysicalMaterial`. |
| **Blender** (blender.org/about/license) | Authored, optimized furniture GLB models; better facades. | Yes | Software GPL; **exported artwork is yours**, no attribution for models you create. | Medium–Hard | Depends on polycount; use instancing and ≤1–2K textures | Model → apply scale/modifiers → export glTF 2.0 GLB → `GLTFLoader`; optionally `DRACOLoader` (Apache 2.0, retain NOTICE) or meshopt (MIT, attribution requested). |
| **Three.js addons/examples** (threejs.org) | `RoomEnvironment`, `PMREMGenerator`, `GTAOPass`, `SMAAPass`, `OutputPass`, `GLTFLoader`, `CSS2DRenderer`. | Yes | **MIT**; include existing notice. Per-asset licenses in examples vary — check before shipping example assets. | Easy–Medium | GTAO/SMAA: medium GPU cost | Replace/upgrade existing composer chain; use CSS2D for room labels. |
| **Kenney.nl** | Coherent low-poly placeholder furniture/props. | Yes | **CC0**, keep pack `LICENSE.txt`. | Easy | Low | GLB/OBJ import via loaders. |
| **Khronos glTF Sample Assets** | Loader/material test models. | Yes | Repo **CC BY 4.0**; **per-model licenses vary** — check each directory. | Easy | Low | Testing only, not a content library. |
| **Quaternius** | Stylized low-poly sets. | Yes | Site says CC0 but publications contradict on redistribution ⚠️ — verify per pack. | Easy | Low | Use only after license check. |
| **Sketchfab downloads** | Realistic furniture/models. | Some | Per-model CC0 / CC BY / NC / SA / ND; **exclude NC/ND for commercial portfolio use**. | Medium | Varies | Filter "Downloadable", record license per model. |
| **Google Fonts** | Typography. | Yes | Mostly **SIL OFL 1.1**; keep `OFL.txt` if redistributing files. | Easy | Low | Already used; self-host only with license files. |

**No paid asset or service is required** for any recommendation in this report. Do not use Google Poly (shut down 2021).

---

## 6. New feature opportunities (not already implemented)

| Feature | User problem solved | Implementation | Difficulty | Dependencies | Portfolio value |
|---|---|---|---|---|---|
| Real traffic + pedestrians | City view currently looks frozen; README claims otherwise. | Agent-based movement along existing `loopPathPoint` routes; pooling + instancing. | Medium | Existing city geometry, no new library | High — turns a false claim into a real simulation. |
| Measured egress paths | Fire-egress is currently illustrative. | Pathfinding on occupancy grid; distance-to-exit computation; render measured routes. | Hard | `spatial-analysis.js`, grid model | Very high — genuine engineering depth. |
| 2D/3D synchronized editor | Faster floor planning; currently two disconnected models. | Shared model; SVG/2D canvas plan bound to 3D scene; two-way selection. | Hard | Refactor state first | Very high. |
| Snapping + grid assist | Placement precision; current rotation bypasses checks. | Snap to 0.25 m grid/wall; route rotation through same validation. | Medium | Existing footprint helpers | Medium–high. |
| Automatic room dimensions | Manual HUD values are hardcoded. | Compute from room geometry, expose editable walls. | Medium | Geometry refactor | High. |
| Material editor | Current materials are mostly flat colours. | PBR presets from CC0 textures; per-material roughness/metalness UI. | Medium | Poly Haven/ambientCG, texture loader | High visual + product value. |
| GLTF/GLB import library | Real furniture models instead of primitives. | `GLTFLoader`, model registry, LOD and instancing, license manifest. | Medium–Hard | Blender/CC0 models | Very high graphics signal. |
| Multi-floor support | Only one 12 × 10 m room today. | Floor abstraction, floor switcher, stacked plans. | Hard | State/model rewrite | High, but only after modularization. |
| Project save/load files | localStorage only; no portability. | JSON export/import with schema versioning. | Easy–Medium | Existing serialization | Medium. |
| Shareable links | Collaboration/demo convenience. | Compressed state in URL or small backend. | Medium | Hosting decision | Medium. |
| Lighting presets with real HDRI | Flat lighting. | HDRI presets from Poly Haven, time-of-day rotation. | Easy | HDRI loader | **Very high visual ROI.** |
| AI-assisted layout | Novel but optional. | Rule-based recommender first; LLM only as opt-in service. | Hard | Backend + privacy policy | Speculative — do not promise. |

**Do not add:** anything duplicating the existing catalog, undo/redo, templates, measurement, cost, PDF export, command palette, or modes.

---

## 7. Portfolio and employability assessment

### 7.1 Current state

- **GitHub:** clean structure, MIT license, attribution section, but `.kilo/` tool artifacts and ~10 unused iteration PNGs at root; README is an internal QA changelog with false claims, not a portfolio document.
- **README gaps:** no embedded screenshots, no architecture diagram, no setup verification section, no performance notes, no decision log, no API/feature table, live URL buried at line 272.
- **Live demo:** strong landing page; workspace works but has no guided first-run flow (welcome modal is hidden), no favicon, no OG tags, no visible "how to use" guide.
- **Testing:** zero automated tests. This is the single biggest credibility gap for engineering recruiters.
- **Performance:** no measured data. Do not publish invented FPS numbers.

### 7.2 Recommended portfolio structure

1. Rewrite README as: one-paragraph product pitch → screenshot → live demo link → features → architecture diagram → technical decisions → setup → tests → performance methodology → licensing/attribution.
2. Keep a `docs/` folder: `ARCHITECTURE.md`, `DECISIONS.md` (ADRs), `PERFORMANCE.md`, `ACCESSIBILITY.md`.
3. Remove `.kilo/` and unused root iteration PNGs from the repository (keep them in a private backup), or move them to `docs/archive/` with an explanation.
4. Add favicon, OG/Twitter cards, canonical URL, theme-color.
5. Add a short screen-capture demo (workspace → place furniture → undo → export) as a GIF/MP4 in `docs/`.
6. Add tests: `node:test` for `spatial-analysis.js`, `report.js`, `cost-delta.js` (pure logic) and Playwright smoke tests for load/place/undo/export. Add CI running them on push.
7. Add ESLint + Prettier with a minimal config; no build step needed.
8. Add an error boundary equivalent: guard DOM lookups at boot, log a user-facing "failed to initialize" state instead of silent aborts.

### 7.3 Strongest technical achievements to highlight (factual)

- Roughly 5,500-line imperative 3D application with 13 first-party modules and an event-bus bridge — evidence of large-scale state management without a framework.
- Procedural architecture/city generation, 24 interior templates, footprint/collision analysis with explicit thresholds.
- Undo/redo with typed history actions; localStorage persistence with schema validation.
- Multi-format client-side export (HTML report, jsPDF vector report, layout-sheet PDF, quote PDF).
- Command palette with ~30 contextual commands, modal focus traps, three working modes, responsive panel system.
- Postprocessing pipeline (SSAO, bloom, outline) with quality tiers and pixel-ratio caps.
- MIT-licensed with documented third-party attribution.

**Professional description [Estimate, no fabricated metrics]:**
> ZKR Atelier is a browser-native architectural planning instrument: a vanilla Three.js application for interior layout, spatial-clearance analysis, cost planning and client-ready PDF export. It combines a procedural 3D city and furniture catalog with an event-driven workspace architecture, local-first persistence and a responsive editorial interface.

**Measurable but honest achievements:** "24 scenario templates", "13 first-party modules", "36-item default template", "4 export formats", "3 working modes", "~30 palette commands" — all verifiable from code. Do not claim FPS, load times, or user counts without measuring them.

---

## 8. Prioritized roadmap

Time estimates are **[Estimate]** planning ranges for one developer, not commitments. "Free" means no paid assets/services required.

### Priority 1 — Essential fixes

| Task | Expected result | Difficulty | Time | Dependencies | Portfolio impact | Free |
|---|---|---|---|---|---|---|
| Fix README factual errors + portfolio rewrite | Truthful docs, live link, screenshots | Easy | 2–4 h | None | High | Yes |
| Fix area inconsistency (80 vs 120 m²) | Reports agree with geometry | Easy | 1–2 h | `app.js:3602`, `report.js:19` | Medium | Yes |
| Escape/encode project name in presentation summary | Close potential HTML injection | Easy | 1 h | `ws.js:12`, `modes.js:79` | High (security) | Yes |
| Route rotation through placement validation | Rotation obeys overlap rules | Easy–Medium | 2–3 h | `app.js:3109,4655` | Medium | Yes |
| Cancel animation loops; guard jsPDF access | No stacked RAF; no crash if vendor fails | Easy–Medium | 2–4 h | `app.js:5064,5363` | Medium | Yes |
| Accessibility blockers (skip links, keyboard drafter, dialog focus, aria-pressed, notif roles) | WCAG-aligned interactions | Medium | 6–10 h | HTML/JS/CSS | High | Yes |
| Contrast + minimum font-size pass | AA contrast for small labels | Easy | 3–5 h | CSS tokens | High | Yes |
| Add favicon + OG/canonical metadata | Professional share previews | Easy | 1 h | `index.html` | Medium | Yes |
| Add pure-logic unit tests + Playwright smoke test | Credible engineering signal | Medium | 6–10 h | `node:test`, Playwright | **Very high** | Yes |

### Priority 2 — High-impact improvements

| Task | Expected result | Difficulty | Time | Dependencies | Portfolio impact | Free |
|---|---|---|---|---|---|---|
| HDRI environment from Poly Haven (1–2K) + PMREM | Immediate realism in glass/metal/reflections | Easy | 3–5 h | `RGBELoader`, PMREM | **Very high** | Yes (CC0) |
| PBR texture library from ambientCG (wood/stone/concrete/fabric) | Materials stop looking flat | Medium | 8–12 h | Texture loader, KTX2 optional | **Very high** | Yes (CC0) |
| Upgrade to GTAO + SMAA + OutputPass | Cleaner shadows/edges | Medium | 4–6 h | Three.js addons | High | Yes (MIT) |
| Import a small set of CC0/self-modelled GLB furniture | Real silhouettes, better visual quality | Medium | 10–20 h | Blender, GLTFLoader | **Very high** | Yes |
| Replace checkerboard city material with simple PBR + varied facades | Remove "basic demo" look | Medium | 8–12 h | Textures/instancing | High | Yes |
| Modularize `app.js` into scene/city/catalog/analytics/export modules | Maintainability, testability | Hard | 20–40 h | State/ctx refactor | **Very high** | Yes |
| Implement real traffic/pedestrian agents | Remove false README claim; add life | Medium | 8–12 h | Existing routes | High | Yes |
| Measured egress paths + single-wall-gap fix | Real compliance feature | Hard | 15–25 h | `spatial-analysis.js` | Very high | Yes |

### Priority 3 — Advanced features

| Task | Expected result | Difficulty | Time | Dependencies | Portfolio impact | Free |
|---|---|---|---|---|---|---|
| 2D/3D synchronized plan editor | Genuine pro-tool workflow | Hard | 30–60 h | Shared model | Very high | Yes |
| Multi-floor building model | Scalability | Hard | 30–50 h | State rewrite | High | Yes |
| GLB import + model library with license manifest | Extensible catalogue | Medium–Hard | 15–25 h | Loaders, storage | High | Yes |
| Shareable project links / JSON project files | Collaboration story | Medium | 8–15 h | Serialization | Medium | Yes |
| Rule-based smart placement assistant | Differentiating feature | Hard | 20–40 h | Analysis engine | High | Yes |
| Guided first-run onboarding (restore/replace dead modal) | Better demo experience | Easy–Medium | 4–8 h | HTML/CSS | Medium | Yes |

### Priority 4 — Optional modernization

| Task | Expected result | Difficulty | Time | Dependencies | Portfolio impact | Free |
|---|---|---|---|---|---|---|
| Gradual TypeScript migration (start with `ws.js`, `bus.js`, `spatial-analysis.js`) | Safer contracts | Medium | 10–20 h | TS config (no bundler required initially) | High | Yes |
| WebGPU/TSL experiment in a branch | Forward-looking graphics signal | Hard | 20–40 h | Three.js `three/webgpu`, TSL | Medium–High | Yes |
| React/R3F conversion | Declarative scene graph | Hard | 60–120 h | Full rewrite | Low incremental value | Yes |
| Next.js landing with client-only canvas | SEO + content workflows | Hard | 30–60 h | Next, R3F or vanilla iframe | Medium (mostly SEO) | Yes |
| Python optimization/backend service | Offline tooling only | Medium | 10–20 h | Hosting, API | Low for this app | Yes |

### Top 10 highest-value improvements

1. Truthful, portfolio-facing README + docs.
2. HDRI + PBR material upgrade (biggest visual gain per hour).
3. Real traffic/pedestrian agents (or remove the false claim).
4. Measured egress paths.
5. Modularize `app.js`.
6. Unit + smoke tests with CI.
7. Accessibility and contrast fixes.
8. GLB furniture models from Blender/CC0 sources.
9. Fix area inconsistency and validation bypasses.
10. Favicon/OG metadata + recorded demo.

### Top 5 graphics improvements

1. Poly Haven HDRI with PMREM (free, CC0).
2. ambientCG PBR materials for wood/stone/concrete/fabric (free, CC0).
3. Self-modelled/CC0 GLB furniture replacing primitive proxies (free, GPL tool/CC0 assets).
4. GTAO + SMAA + OutputPass upgrade (free, MIT).
5. Varied facades + instanced greenery/street props instead of checkerboard blocks (free).

### Top 5 engineering improvements

1. Split `app.js` into cohesive modules with explicit state contracts.
2. Automated tests for spatial analysis, cost, report, plus Playwright smoke tests.
3. Security fix for `innerHTML` project-name sink and guarded vendor loading.
4. Deterministic animation lifecycle (cancellable RAF, guarded jsPDF).
5. Performance instrumentation and documented measurement methodology (no invented numbers).

### Top 5 differentiators

1. Genuine spatial-clearance analysis with explicit thresholds, not just a layout toy.
2. Local-first, no-backend persistence with validated schema.
3. Four client-side export formats including vector PDF.
4. Procedural city + interior in one scene, with a command-palette-driven workflow.
5. Distinct editorial visual identity on the landing page tied to a real product UI.

---

## 9. Risks and migration recommendations

| Risk | Severity | Mitigation |
|---|---|---|
| Large monolith makes changes risky | High | Extract modules behind the existing `ctx`/bus bridge before feature work; add tests first. |
| README overclaims damage credibility | High | Rewrite docs now; describe approximations honestly. |
| Vendored library updates break import map | Medium | Pin versions, record upgrade notes, smoke test after any vendor change. |
| Accessibility/compliance claims (WCAG, building code) | Medium | Fix AA contrast/keyboard basics; state clearly that analysis is advisory, not certified code compliance. |
| Third-party asset licensing | Medium | Keep a `ATTRIBUTION.md`/manifest per model; prefer CC0; record CC BY credit where required. |
| WebGPU migration churn | Medium | Keep WebGL path; experiment in a branch; do not port shaders until modularized. |
| Framework rewrite loses working behavior | High | Do not rewrite; incremental changes only. |
| Performance degradation from textures/HDRI | Medium | 1–2K maps, KTX2, dispose sources, instancing, quality tiers; measure before/after. |

---

## 10. Final recommendation

**Keep the existing ZKR Atelier and gradually modernize it. Do not rebuild it in React, Next.js or Babylon.js, and do not migrate to WebGPU as a primary renderer yet.**

Reasons:

1. The current code contains a large amount of working, domain-specific logic (procedural city, 24 templates, clearance analysis, undo/redo, exports) that would be slow and error-prone to recreate.
2. Vanilla Three.js has no framework overhead, full control of the render loop, and the cleanest path to future TSL/WebGPU experiments. Runtime performance is not the bottleneck — architecture and documentation are.
3. The highest-value moves are cheap and safe: honest documentation, bug fixes, accessibility, tests, and free CC0 lighting/textures/models. These improve both the product and the portfolio without discarding working code.
4. TypeScript can be adopted file-by-file (starting with pure modules) to improve safety without a build-time rewrite. R3F/Next become reasonable only if you deliberately move the surrounding UI into React; there is no evidence-based reason to do that now.
5. WebGPU is mature enough to **evaluate** in 2026, with Three.js fallback to WebGL 2, but porting materials/postprocessing to TSL is a rewrite of the rendering layer. Do it in a branch after modularization, not as the next step.

**Immediate next step after approval:** Priority 1 (documentation truthfulness, the four correctness/security fixes, accessibility basics, and tests), then Priority 2 HDRI/PBR upgrade. That sequence produces the largest visible and engineering-quality gain with the least risk to the working application.

---

*This report is an audit and plan only. No application code, Git history, licensing, or deployment was changed as part of this audit. All time estimates, difficulty ratings and portfolio recommendations are proposals, not measured results.*
