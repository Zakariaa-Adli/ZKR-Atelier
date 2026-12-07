# ZKR Atelier — P2-3 Audit & Implementation Handoff (OpenCode)

**Last updated:** 2026-12-07 (OpenCode independent re-verification)
**Status:** Checkpoint 5 (OpenCode verified) — Antigravity's P2-3 implementation and both fixes independently reproduced on the target hardware: `check:syntax` 69/69, `test:unit` 64/64, `test:browser` 73/73 (360.9 s), `git diff --check` exit 0. No critical issue found; no commit/push performed (awaiting explicit authorization).
**Protected artifact:** `OPENCODE_MIGRATION_HANDOFF.md` must **never** be modified, staged, or deleted.

---

## A. Project Baseline

- **Repository:** `ZKR-Atelier` (Vanilla JavaScript, Three.js r160, static deployment, Node.js built-in test runner, Playwright sequential browser tests).
- **Branch / HEAD / `origin/main`:** `main` at `5decc413c96f1b39c98f69d0d57b23e84df5f0c8` (`Add lightweight Living City atmosphere`), matching `origin/main`.
- **Working tree (`git status -sb`):**
  - `M app.html`
  - `M js/app.js`
  - `M js/report.js`
  - `M tests/browser/app.test.js`
  - `?? OPENCODE_MIGRATION_HANDOFF.md` (protected historical handoff — do not touch)
  - `?? js/egress.js`
  - `?? tests/browser/egress.test.js`
  - `?? tests/unit/egress.test.js`
  - `?? OPENCODE_P2_3_AUDIT_HANDOFF.md` (this handoff)

---

## B. P2-3 Implementation Map

- **`js/egress.js`** (pure, no DOM, no Three.js):
  - `analyzeEgress(items, room, exits, options)` — returns `{ status, routes, maxDistance, unreachableIds, blockedExits, originsAnalyzed, reachableCount, assumptions, diagnostics, gridSize }`.
  - `defaultRoomExits(room)` — `[{ id: 'main-east', label: 'Main East Exit', wall: 'east', x: hx, z: Math.min(hz - 0.6, 4.0), width: 1.2 }]` matching `doorMarker` (`x = ROOM_W/2 - 0.1 = 5.9, z = 4, width = 1.2`) in `js/app.js:739-745`.
  - `defaultRoomWalls(room)` — north back wall (`wallBack`), west left wall (`wallLeft`), east front stub (`wallFrontStub`, `2.6 m`), matching `js/app.js:675-692`.
  - `createMinHeap(capacity)` — typed-array (`Int32Array` + `Float64Array`) binary min-heap for zero-allocation Dijkstra.
  - `hasLineOfSight(...)` — supercover grid traversal preventing diagonal corner leaks during string-pulling.
- **`js/app.js` integration:**
  - `updateStats()` — calls `analyzeEgress()`, stores `state.egress`, updates `#egressDot`, `#egressStatus`, `#egressSummaryText`, `#complianceEgressIcon`, `#complianceEgressValue` (decoupled from `overCapacity`). Re-renders `showEgressPaths({ silent: true })` if `state.fireSafety` is active.
  - `showEgressPaths(opts)` / `hideEgressPaths()` — renders computed `state.egress.routes` with `TubeGeometry`, animated `egressArrows`, unreachable item rings, and exit rings/posts; disposes geometries/materials on hide/rebuild.
  - `tick()` — animates `egressArrows` using pre-allocated `_egressPos` / `_egressTan` `Vector3` scratch objects.
- **`js/report.js` & `app.html`:**
  - `buildReport()`, `reportHtml()`, `reportPdf()` consume `state.egress` and `EGRESS_BASIS` with advisory-only wording (`Not a certified fire-safety approval`).

---

## C. Independent Audit Findings & Fixes Applied

1. **Confirmed Defect 1 (Medium — Fixed in `js/egress.js`):**
   - *Root cause:* When `occupiedItems.length === 0` (obstacle-only or empty layout) and fallback corner candidates (`zone-nw`, `zone-ne`, `zone-sw`) were cut off from all exits, `originsAnalyzed` was set to `origins.length` (`0`) and unreachable fallback corners were skipped, causing `status` to evaluate to `'clear'` instead of `'blocked'` or `'warning'`.
   - *Fix:* Track `fallbackAnalyzed = candidates.length`, record unreachable fallback corners in `unreachableIds`, and set `originsAnalyzed = occupiedItems.length > 0 ? occupiedItems.length : fallbackAnalyzed`.
   - *Regression test:* `obstacle-only room with all fallback corners cut off reports blocked (never clear)` in `tests/unit/egress.test.js`.

2. **Confirmed Defect 2 (Medium — Fixed in `js/egress.js`):**
   - *Root cause:* Occupied-item approach selection used `searchR = fp.r + inflationRadius + 0.6` without checking wall intersections, allowing an occupied item behind a thin interior wall/partition to pick an approach cell on the opposite side of the wall.
   - *Fix:* Tightened `searchR` to `fp.r + inflationRadius + 0.3` and added `segmentsIntersect()` checks against `walls` before accepting a candidate approach cell.
   - *Regression test:* `occupied item behind a solid interior wall cannot jump across the wall to an exit` in `tests/unit/egress.test.js`.

3. **Verified Clean (No Defect):**
   - `defaultRoomWalls()` matches `wallBack`, `wallLeft`, `wallFrontStub` in `js/app.js:675-692`; `defaultRoomExits()` matches `doorMarker` in `js/app.js:739-745`.
   - Previous audit fixes (`exactPlacement: true` in `undo`/`redo`/`loadProjectFromStorage` and capacity/egress separation) remain intact.
   - `hideEgressPaths()` disposes all geometries/materials cleanly; `tick()` uses `_egressPos`/`_egressTan` scratch vectors with zero per-frame allocations.

---

## D. Verification & Benchmarks

- **Syntax (`npm run check:syntax`):** 69 files, 0 failed (verified after final edit).
- **Unit (`npm run test:unit`):** 64/64 passed, 0 failed (verified after final edit).
- **Diff (`git diff --check`):** exit 0 (verified after final edit).
- **Benchmarks (`12 m × 10 m`, `0.10 m` grid = `12,000` cells, Node.js):**
  - Empty room: `18.127 ms` (`3` origins, `3` reachable, `0` unreachable, `clear`)
  - Normal furnished room (`8` chairs, `4` tables): `12.036 ms` (`8` origins, `8` reachable, `0` unreachable, `clear`)
  - Dense furnished room (`20` chairs, `10` tables): `21.418 ms` (`20` origins, `16` reachable, `4` unreachable, `warning`)
- **Browser (`node --test --test-concurrency=1 "tests/browser/*.test.js"`):** **73/73 passed**, 0 failed (368.28 s, verified after final edit).

---

## E. Remaining Work & Next Actions for OpenCode

1. ~~Manual hardware benchmark~~ **Completed by OpenCode (2026-12-07):** profiled on the actual **HP EliteBook 845 G8 (Ryzen 5 PRO 5650U, 16 GB RAM)**; see Section G. No frame-time regression was identified: `analyzeEgress()` runs on commit points only (not per pointermove/frame), and `tick()` egress arrows use pre-allocated scratch vectors.
2. **Known limitations:** Exits use `defaultRoomExits(room)` (user-editable doors/exits are not yet in the room model); `updateStats()` still runs `analyzeEgress()` synchronously on each layout commit (median 2–6 ms here, p95 ≤14 ms). Egress results are advisory by design, never certified.
3. **Next roadmap step:** After explicit user authorization to commit Fix A, Fix B, and P2-3, proceed to Phase 3 (`P3-1` modular extraction of `js/app.js`); see recommendation in Section G.4.

---

## F. Git & Safety Instructions for OpenCode

- Preserve all existing user changes. Never use `git add .` or `git add -A`.
- Never run `reset`, `clean`, `stash`, `checkout --`, or other destructive Git commands.
- Never modify, stage, or delete `OPENCODE_MIGRATION_HANDOFF.md`.
- Do not commit or push without explicit user authorization.

---

## G. OpenCode Independent Re-Verification (2026-12-07)

OpenCode did not rely on the handoff claims; all evidence below was reproduced locally.

### G.1 Repository state (unchanged throughout)
- HEAD: `5decc413c96f1b39c98f69d0d57b23e84df5f0c8` (`Add lightweight Living City atmosphere`), matching `origin/main`.
- `git status --porcelain`: ` M app.html`, ` M js/app.js`, ` M js/report.js`, ` M tests/browser/app.test.js`, `?? OPENCODE_MIGRATION_HANDOFF.md` (protected — never touched), `?? OPENCODE_P2_3_AUDIT_HANDOFF.md`, `?? js/egress.js`, `?? tests/browser/egress.test.js`, `?? tests/unit/egress.test.js`.
- `git diff --check`: exit 0. No commit, push, add, reset, clean, or stash performed. All profiling scripts were kept outside the repo (`C:\Users\admin\AppData\Local\Temp\opencode`), so no new repo files appeared.

### G.2 Verification reproduced
- `npm run check:syntax`: **69 files, 0 failed**.
- `npm run test:unit`: **64/64 passed**, 0 failed (includes both new geometry regression tests).
- `node --test --test-concurrency=1 "tests/browser/*.test.js"`: **73/73 passed**, 0 failed, 360.9 s. (An initial run was killed by a 120 s harness timeout, not by a test failure; the rerun with an adequate timeout passed in full.)
- `defaultRoomExits()` / `defaultRoomWalls()` cross-checked against `js/app.js:675-692` (`wallBack`, `wallLeft`, `wallFrontStub` 2.6 m) and `js/app.js:739-745` (`doorMarker`: x 5.9, z 4, width 1.2). Match confirmed.
- `updateStats()` call sites inspected (lines 175, 3344, 3473, 3511, 3522, 3591, 3603, 5406, 5498, 6133): egress analysis runs on commit points, not per pointermove/frame. `hideEgressPaths()` disposes shared geometries/materials; `tick()` uses `_egressPos`/`_egressTan` scratch vectors.

### G.3 Geometry fixes verified (non-vacuous) and adversarial probes
- **Fix 1 falsification test:** reverting `fallbackAnalyzed`/`originsAnalyzed` in a temp copy makes the sealed-obstacle case return `clear` with `originsAnalyzed = 0`; the committed code returns `blocked` with `originsAnalyzed = 3`, `reachableCount = 0`, 3 unreachable zones. A one-corner enclosure correctly returns `warning` with `['zone-sw']`; an empty room returns `clear` with 3/3 reachable.
- **Fix 2 falsification test:** widening `searchR` to `+0.6` and disabling `segmentsIntersect()` in a temp copy makes the wall-entrapped-seat case return `clear` with a route; the committed code returns `blocked` with `['trapped']`. The tightened radius produces **no false negatives** in probed cases: same seat without the divider stays `clear` (route 11.12 m), a 1.5 m door gap in the divider is routed through (9.74 m), and a 2.4 m sofa behind a full wall is correctly `blocked`. Short, medium and long partial walls (ending z = 0, 2, 4) all remain `clear` around the wall end; a wall ending z = 4.8 leaves only a sub-inflation gap and is correctly `blocked`.
- **Heap-capacity stress:** instrumented temp copy over 250 randomized dense scenes — 0 heap overflows, max heap size 149 against capacity 24,000 (`cellCount × 2`); all statuses valid. 8-connected Dijkstra + supercover LOS behaved deterministically; input immutability covered by the unit suite.

### G.4 Performance & memory on the actual target hardware
- Machine verified via WMI: `HP EliteBook 845 G8 Notebook PC`, `AMD Ryzen 5 PRO 5650U with Radeon Graphics` (6 cores / 12 threads), `16,442,781,696 B` RAM; Node v24.21.0 x64, Windows.
- 12 m × 10 m room, 0.10 m grid (12,000 cells), 60 runs each after warmup (`--expose-gc`):
  - Empty room: median **6.15 ms**, p95 14.19 ms, min 4.02 ms; `clear`, 3/3 reachable, max 13.99 m.
  - Normal (8 chairs + 4 tables): median **4.18 ms**, p95 6.29 ms; `clear`, 8/8 reachable, max 11.46 m.
  - Dense (20 chairs + 10 tables, tighter spacing): median **2.67 ms**, p95 3.89 ms; `warning`, 5/20 reachable; max 12.18 m.
  - (Layout-dependent reachable counts differ from Antigravity's benchmark because this probe used tighter spacing; timings are the same order, ~3–21 ms cold.)
- Resolution scaling on dense scene: 0.10 m 16.6 ms / 12,000 cells; 0.08 m 17.1 ms / 18,750 cells; 0.06 m 21.7 ms / 33,400 cells.
- Retained heap after 300 consecutive dense analyses with forced GC: **+4.7 KiB** (no leak). Per-call typed-array allocations (~0.7–1.4 MiB) are reclaimed by GC. Browser test also asserts `renderer.info.memory.geometries` is unchanged after 8 overlay toggles.
- Conclusion: synchronous `analyzeEgress()` at commit points is not a frame-time risk on the target machine. A debounce is optional, not required.

### G.5 Critical-issue assessment and P3-1 recommendation
- **No critical P2-3 issue remains.** Both confirmed defects are fixed with non-vacuous regression coverage; the reported clean checks reproduce on this machine. Residual items are limitations, not defects: exits are still model-default only, `updateStats()` analysis remains synchronous on commits, and the egress result is explicitly advisory (never a certified fire-safety approval).
- **Recommendation:** proceed to **P3-1 (modular extraction of `js/app.js`)** once the user explicitly authorizes a commit. Suggested commit scope, with explicit paths only: `js/egress.js`, `tests/unit/egress.test.js`, `tests/browser/egress.test.js`, plus the P2-3 modifications in `app.html`, `js/app.js`, `js/report.js`, `tests/browser/app.test.js`, and this handoff. Do **not** stage `OPENCODE_MIGRATION_HANDOFF.md`. Keep P3-1 as a separate change set so egress verification remains bisectable; extract one module at a time with syntax/unit/browser re-runs after each extraction.
