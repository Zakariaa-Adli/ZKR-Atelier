# ZKR Atelier — Hero Atelier Traffic Collision Fix Handoff (Option C)

**Date:** 2026-12-08
**Branch / HEAD:** `main` @ `5b07a10f48008c542061f39f2cd53e70b9ba9c9b` (no commit or push performed; P3-1 extraction work preserved).
**Implemented Option:** **Option C — Hybrid Redesign** (per [ZKR_ATELIER_TRAFFIC_GEOMETRY_AUDIT.md](file:///c:/Users/admin/Documents/zkr-atelier/ZKR_ATELIER_TRAFFIC_GEOMETRY_AUDIT.md)).

---

## 1. Confirmed Original Root Cause

- `buildDistricts()` in `js/app.js` and `CITY_ROADS` in `js/city-agents.js` placed two `14 m`-wide primary arterial roads (`primary-vertical`: `14 × 148 m` at `(0, 0)` and `primary-horizontal`: `148 × 14 m` at `(0, 0)`) intersecting directly through the active Hero Atelier (`roomGroup`, `12 × 10 m` at `(0, 0)`), its east canopy (`(6.7, 3.6)`), the `46 × 38 m` neighborhood block, and `park (-4, 24)`.
- `ROUTES` in `js/city-agents.js` routed `district-spine-vertical` (`x = ±2.4`) and `district-spine-horizontal` (`z = ±2.4`) straight through `(0, 0)` at `y = 0.35 m`, causing vehicles to drive through the interior Atelier when the app opened (`state.cityScale === 'interior'`, `state.cityVisible === true`).
- Existing P2-1 tests only checked the Canal Quarter proxy (`ATELIER_PARCEL` / `ATELIER_BUILDING` at `(-21.5, 35.2)`), leaving `(0, 0)` unguarded.

---

## 2. Old vs. New Road Geometry

| Old Road ID | Old `(x, z, W, D)` | New Road IDs | New `(x, z, W, D)` | Extent |
|---|---|---|---|---|
| `primary-vertical` | `(0, 0, 14, 148)` | `primary-north` | `(0, -47.5, 14, 53)` | `x ∈ [-7, +7], z ∈ [-74, -21]` |
| `primary-vertical` | `(0, 0, 14, 148)` | `primary-south` | `(0, 52.5, 14, 43)` | `x ∈ [-7, +7], z ∈ [31, 74]` |
| `primary-horizontal` | `(0, 0, 148, 14)` | `primary-west` | `(-49.5, 0, 49, 14)` | `x ∈ [-74, -25], z ∈ [-7, +7]` |
| `primary-horizontal` | `(0, 0, 148, 14)` | `primary-east` | `(49.5, 0, 49, 14)` | `x ∈ [25, 74], z ∈ [-7, +7]` |

- `buildDistricts()` (`js/app.js:1986`) now iterates `PRIMARY_ARTERIAL_ROADS` imported from `js/city-agents.js` so rendered geometry and collision/route validation share a single source of truth.
- Preserved unchanged: `roomGroup` `(0, 0)`, `sidewalk` (`46 × 38 m`), `STREET_X = 12.5` (`neighbourhood-street`), all four `CITY_DISTRICTS`, `ATELIER_PARCEL` / `ATELIER_BUILDING` / `ATELIER_WALK` at `(-21.5, 35.2)`, `ATELIER_BYPASS_ROADS`, and `ATELIER_JUNCTIONS`.

---

## 3. Vehicle Route Changes (`ROUTES` in `js/city-agents.js`)

Replaced `district-spine-vertical` and `district-spine-horizontal` with four arterial spur loops (all waypoints `≥ 2.0 m` inside road edges):
- `district-spine-north`: `[[-2.4, -70], [-2.4, -23], [2.4, -23], [2.4, -70]]`
- `district-spine-south`: `[[-2.4, 33], [-2.4, 70], [2.4, 70], [2.4, 33]]`
- `district-spine-west`: `[[-70, -2.4], [-27, -2.4], [-27, 2.4], [-70, 2.4]]`
- `district-spine-east`: `[[27, -2.4], [70, -2.4], [70, 2.4], [27, 2.4]]`
- `neighbourhood-street` and `canal-quarter-bypass` remain intact and verified on rendered roads.

---

## 4. Collision & Clearance Verification

- **Hero Atelier (`roomGroup` `12 × 10 m` at `(0, 0)`) minimum road-edge clearances:**
  - `neighbourhood-street`: `3.25 m` east (`1.80 m` east of `HERO_CANOPY`)
  - `primary-north`: `16.0 m` north (`2.0 m` north of `NEIGHBORHOOD_BLOCK`)
  - `primary-south`: `26.0 m` south (`1.0 m` south of `CENTRAL_PARK`)
  - `primary-west` / `primary-east`: `19.0 m` west / east (`2.0 m` clear of `NEIGHBORHOOD_BLOCK`)
- **Canal Quarter Atelier (`(-21.5, 35.2)`):** `2.45 m` minimum road-edge clearance (`west-link` / `east-link`), `3.35 m` (`north-bypass`).
- **Swept Turning Envelope (`1.1 × 2.6 m`, half-diagonal `1.4116 m` + `0.5 m` margin):** Zero intersections with `HERO_ATELIER`, `HERO_CANOPY`, `CENTRAL_PARK`, neighboring houses/perimeter buildings, or `ATELIER_BUILDING`/`ATELIER_PARCEL`/`ATELIER_WALK`.
- **Pedestrian Routes:** `park-path-horizontal`, `park-path-vertical`, and `neighbourhood-sidewalk` have zero overlap with `CITY_ROADS`.

---

## 5. Verification Results

- `npm run check:syntax`: **73 files, 0 failed**
- `npm run test:unit`: **78/78 passed, 0 failed** (`7.39 s`) — includes new non-vacuous geometry assertions in `tests/unit/city-agents.test.js` proving old `(0, 0)` crossing roads and routes fail `roadsIntersectProtectedZone()` and `routeIntersectsAtelierWithFootprint()`.
- `node --test --test-concurrency=1 "tests/browser/*.test.js"`: **73/73 passed, 0 failed, 0 skipped** (`416.0 s`) — includes extended `tests/browser/city-agents.test.js` checking live vehicle footprints against both `HERO_ATELIER` + `HERO_CANOPY` and `ATELIER_BUILDING` + `ATELIER_WALK`.
- `git diff --check`: **exit 0** (CRLF warnings only).
- **Visual Verification (Playwright Chromium, `1440×900` & `390×844`, `0` page errors):**
  - `interior`: Hero Atelier `(0, 0)` is free of crossing roads and vehicles.
  - `city`: Four primary arterial spurs cleanly terminate outside the `46 × 38 m` neighborhood block and `park (-4, 24)` with vehicles traveling on the spur lanes.
  - `street`: Canal Quarter Atelier `(-21.5, 35.2)` and U-shaped bypass remain intact and functional.

---

## 6. Remaining Limitations

- Pre-existing `1.0 m` gaps between `east-approach` / `north-secondary` / `east-south-secondary` and `x = ±7` (and `1.0 m` overlap of `east-approach` with `CENTRAL_PARK` west edge `x = -9`) were preserved untouched per the Option C scope ("Keep unchanged: Existing U-shaped bypass geometry unless a proven connectivity issue requires a targeted correction").
- `ZKR_ATELIER_TRAFFIC_GEOMETRY_AUDIT.md` and `ZKR_ATELIER_TRAFFIC_FIX_HANDOFF.md` are untracked in the working tree; no `git add`, `git commit`, or `git push` was executed.
