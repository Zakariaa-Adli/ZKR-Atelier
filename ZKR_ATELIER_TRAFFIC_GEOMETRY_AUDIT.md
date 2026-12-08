# ZKR Atelier — Critical Urban Layout & Traffic Geometry Audit

**Date:** 2026-12-08
**Scope:** Read-only spatial and traffic geometry audit (`AUDIT ONLY` — zero source, asset, or test files modified).
**Verdict:** **OPTION C — HYBRID REDESIGN**

---

## 1. Executive Summary

An independent, coordinate-level audit of `js/app.js`, `js/city-agents.js`, `js/egress.js`, `tests/unit/city-agents.test.js`, and `tests/browser/city-agents.test.js` confirms why vehicles drive directly through the ZKR Atelier building when the application opens, and why two primary road segments cross the Atelier's central area:

1. **The application contains two separate geometric representations of ZKR Atelier:**
   - **Hero Atelier (`roomGroup`) at `(0, 0)`** (`12 m × 10 m`, `x ∈ [-6, +6]`, `z ∈ [-5, +5]`, `y = 0..3.4`), surrounded by the `46 m × 38 m` neighborhood block (`sidewalk`, `STREET_X = 12.5`, 5 houses, 6 perimeter buildings, 11 trees, lamps, benches, and planters). This is the active Atelier visible on startup (`state.cityScale === 'interior'`, `state.cityVisible === true`).
   - **City-Scale Atelier Proxy (`addAtelierParcel()`) at `(-21.5, 35.2)`** (`ATELIER_BUILDING`: `6.7 m × 5.5 m`; `ATELIER_PARCEL`: `8.6 m × 7.8 m`; `ATELIER_WALK`: `(-21.5, 39.6)`, `1.25 m × 3.4 m`), surrounded by the P2-1 U-shaped bypass (`ATELIER_BYPASS_ROADS` + `ATELIER_JUNCTIONS`).
2. **Confirmed Root Cause:** `buildDistricts()` (`js/app.js:1984-1985`) and `CITY_ROADS` (`js/city-agents.js:86-87`) place two `14 m`-wide primary arterial roads (`primary-vertical` and `primary-horizontal`, each `148 m` long) **intersecting at `(0, 0)`** — directly through `roomGroup` and the `46 m × 38 m` neighborhood block. Simultaneously, `ROUTES` (`js/city-agents.js:41-42`) routes `district-spine-vertical` (`x = ±2.4`) and `district-spine-horizontal` (`z = ±2.4`) straight through `(0, 0)` at `y = 0.35 m`.
3. **Why Existing Tests Missed It:** All P2-1 unit and browser geometry checks (`routeIntersectsParcel`, `routeIntersectsAtelierWithFootprint`, `roadsIntersectProtectedZone`) validate **only** `ATELIER_BUILDING` / `ATELIER_PARCEL` / `ATELIER_WALK` at `(-21.5, 35.2)`. They have zero awareness of `roomGroup` at `(0, 0)`, the `46 m × 38 m` neighborhood block, or the `(0, 0)` park at `(-4, 24)`.

**Recommendation:** **Option C — Hybrid Redesign.** Keep `roomGroup` at `(0, 0)`, the `46 m × 38 m` neighborhood block, all four `CITY_DISTRICTS`, and the Canal Quarter Atelier proxy (`-21.5, 35.2`) in place. Split the two crossing primary arterial roads (`primary-vertical`, `primary-horizontal`) at the neighborhood/park perimeter into four non-intersecting arterial spurs (North, South, West, East) and update `ROUTES` accordingly. Add automated geometry assertions covering **both** `(0, 0)` and `(-21.5, 35.2)`.

---

## 2. Confirmed Root Cause

The failure has **two coupled geometric sources** at `(0, 0)`, plus a **validation blind spot**:

1. **Primary Road Intersection Overlaps Hero Atelier (`js/app.js:1984-1985`, `js/city-agents.js:86-87`):**
   - `addCityRoad(0, 0, 14, 148, 'primary')` (`primary-vertical`) covers `x ∈ [-7, +7], z ∈ [-74, +74]` at `y = -0.028`.
   - `addCityRoad(0, 0, 148, 14, 'primary')` (`primary-horizontal`) covers `x ∈ [-74, +74], z ∈ [-7, +7]` at `y = -0.028`.
   - Their `14 m × 14 m` intersection (`x ∈ [-7, +7], z ∈ [-7, +7]`) completely engulfs `roomGroup` (`x ∈ [-6, +6], z ∈ [-5, +5]`) and its east storefront canopy (`x ∈ [5.95, 7.45], z ∈ [2.6, 4.6]`). Because `sidewalk` sits at `y = -0.01` (`46 m × 38 m`), it masks the road plane inside `[-23, 23] × [-19, 19]`, while the arterial roads visually terminate at the sidewalk edges and geometrically pass underneath the entire block.
2. **Vehicle Spine Routes Drive Through Hero Atelier (`js/city-agents.js:41-42`, `js/app.js:2287`):**
   - `district-spine-vertical` (`[[-2.4, -60], [-2.4, 60], [2.4, 60], [2.4, -60]]`) and `district-spine-horizontal` (`[[-60, -2.4], [60, -2.4], [60, 2.4], [-60, 2.4]]`) follow the centerlines of those two primary roads at `y = 0.35 m` (above the `y = 0` interior floor).
   - On startup (`state.cityScale === 'interior'`, `state.cityVisible === true`), `roomGroup` and `cityGroup` (`cityAgents`) are both visible, so vehicles visibly drive straight through the interior floor, walls, and placed furniture of ZKR Atelier at `(0, 0)`.
3. **Secondary Overlap at `(-4, 24)` Park & Pedestrian Routes (`js/app.js:2057`, `js/city-agents.js:52-53`):**
   - `primary-vertical` (`x ∈ [-7, +7]`) also overlaps `addCityPark(-4, 24, 10, 12)` (`x ∈ [-9, +1], z ∈ [18, 30]`).
   - `park-path-horizontal` (`z = 24, x ∈ [-7.8, -0.2]`) routes pedestrians across the southbound `x = -2.4` vehicle lane of `district-spine-vertical`.
4. **Canal Quarter Proxy (`-21.5, 35.2`) Is Already Clear, With Minor Connectivity Gaps:**
   - `ATELIER_BUILDING` at `(-21.5, 35.2)` is clear of `ATELIER_BYPASS_ROADS` and `ATELIER_JUNCTIONS` (`2.45 m` minimum road-edge clearance). However, `east-approach` (`x ∈ [-13, -8]`), `north-secondary` (`x ∈ [-52, -8]`), and `east-south-secondary` (`x ∈ [8, 52]`) each have a `1.0 m` gap before `primary-vertical` (`x ∈ [-7, +7]`).

---

## 3. Actual Coordinate & Collision Findings

### 3.1 Inventory of Atelier & Neighborhood Coordinates

| Entity | Source | Center `(x, z)` | Dimensions `(W × D)` | Extent `x` | Extent `z` |
|---|---|---|---|---|---|
| **Hero Atelier (`roomGroup`)** | `js/app.js:716-777` | `(0, 0)` | `12.0 × 10.0` | `[-6.0, +6.0]` | `[-5.0, +5.0]` |
| **Hero Atelier Canopy** | `js/app.js:783` | `(6.7, 3.6)` | `1.5 × 2.0` | `[+5.95, +7.45]` | `[+2.6, +4.6]` |
| **Main East Exit** | `js/egress.js:27-34` | `(6.0, 4.0)` | `width 1.2` | `x = +6.0` | `[+3.4, +4.6]` |
| **Neighborhood Sidewalk** | `js/app.js:1452-1460` | `(0, 0)` | `46.0 × 38.0` | `[-23.0, +23.0]` | `[-19.0, +19.0]` |
| **Neighbourhood Street** | `js/app.js:1472-1480` | `(12.5, 0)` | `6.5 × 34.0` | `[+9.25, +15.75]` | `[-17.0, +17.0]` |
| **Central Park** | `js/app.js:2057` | `(-4, 24)` | `10.0 × 12.0` | `[-9.0, +1.0]` | `[+18.0, +30.0]` |
| **Canal Quarter Parcel** | `js/city-agents.js:8` | `(-21.5, 35.2)` | `8.6 × 7.8` | `[-25.8, -17.2]` | `[+31.3, +39.1]` |
| **Canal Quarter Building** | `js/city-agents.js:13` | `(-21.5, 35.2)` | `6.7 × 5.5` | `[-24.85, -18.15]` | `[+32.45, +37.95]` |
| **Canal Quarter Walk** | `js/city-agents.js:11` | `(-21.5, 39.6)` | `1.25 × 3.4` | `[-22.125, -20.875]` | `[+37.9, +41.3]` |

### 3.2 Road Polygon Collision & Clearance Report

Measured edge-to-edge clearances (`0.000 m` = direct overlap):

| Road ID (`CITY_ROADS`) | Center `(x, z)` | `W × D` | Dist to `roomGroup` `(0,0)` | Dist to `ATELIER_BUILDING` `(-21.5,35.2)` | Collisions Observed |
|---|---|---|---|---|---|
| `primary-vertical` | `(0, 0)` | `14 × 148` | **`0.000 m` (OVERLAP)** | `11.150 m` | Overlaps `roomGroup`, `canopy`, `sidewalk`, `perim-bldg-4/5`, `park (-4, 24)` |
| `primary-horizontal` | `(0, 0)` | `148 × 14` | **`0.000 m` (OVERLAP)** | `25.450 m` | Overlaps `roomGroup`, `canopy`, `sidewalk`, `neighbourhood-street`, `perim-bldg-1/2`, `house-A..E` |
| `neighbourhood-street` | `(12.5, 0)` | `6.5 × 34` | `3.250 m` (`1.80 m` to canopy) | `31.456 m` | Overlaps `sidewalk` (intentional street cut); `1.50 m` west of east perimeter buildings |
| `west-approach` | `(-41, 27)` | `22 × 5.4` | `30.798 m` | `5.838 m` | Clear |
| `west-link` | `(-30, 35.5)` | `5.4 × 17` | `30.622 m` | `2.450 m` | Clear (`1.50 m` to `ATELIER_PARCEL`) |
| `north-bypass` | `(-21.5, 44)` | `17 × 5.4` | `36.969 m` | `3.350 m` | Clear (`2.20 m` to `ATELIER_PARCEL`; south edge `z=41.3` meets `ATELIER_WALK`) |
| `east-link` | `(-13, 35.5)` | `5.4 × 17` | `22.416 m` | `2.450 m` | Clear (`1.50 m` to `ATELIER_PARCEL`) |
| `east-approach` | `(-10.5, 27)` | `5 × 5.4` | `19.403 m` | `5.838 m` | `1.0 m` gap to `primary-vertical` (`x = -8` vs `-7`) |
| `junction-*` (4 pads) | `(±30/-13, 27/44)` | `6 × 6` | `19.416–41.677 m` | `3.260–3.732 m` | Clear (`1.769–2.247 m` to `ATELIER_PARCEL`) |

---

## 4. Road, Vehicle & Pedestrian Route Analysis

### 4.1 Vehicle Dimensions & Turning Envelopes
- **Rendered Vehicle (`js/app.js:2223`, `js/city-agents.js:15`):** `1.1 m` wide × `2.6 m` long × `0.75 m` tall, center at `y = 0.35 m`.
- **Swept Turning Radius:** `Math.hypot(1.1 / 2, 2.6 / 2) = 1.4116 m` from vehicle center during corner easing (`angleV[i] += diff * Math.min(1, dt * 8)` at `js/app.js:2285`).

### 4.2 Vehicle Route Audit (`ROUTES`, `js/city-agents.js:39-51`)

| Route ID | Waypoints / Envelope | Hits `roomGroup` `(0,0)`? | Hits `ATELIER_BUILDING` `(-21.5,35.2)`? | Other Conflicts |
|---|---|---|---|---|
| `district-spine-vertical` | `[[-2.4,-60],[-2.4,60],[2.4,60],[2.4,-60]]` | **YES (2 segments)** | No | Hits `perim-bldg-4/5`, `park (-4,24)`, crosses `park-path-horizontal` |
| `district-spine-horizontal` | `[[-60,-2.4],[60,-2.4],[60,2.4],[-60,2.4]]` | **YES (2 segments)** | No | Hits `canopy`, `house-B/C/D/E`, `perim-bldg-1/2`, crosses `neighbourhood-sidewalk` |
| `neighbourhood-street` | `[[11,-15.5],[11,15.5],[14,15.5],[14,-15.5]]` | No (`3.59 m` min swept clearance) | No | Passes `0.15 m` from `PLOT/06` (`(18,-18)`) at `z = -15.5` (with `1.41 m` swept corner) |
| `canal-quarter-bypass` | 15-point loop around `(-21.5, 35.2)` | No | No (`≥ 2.40 m` clearance) | Makes U-turn at `x = -11.7` inside `east-approach` due to `1 m` gap to `primary-vertical` |

### 4.3 Pedestrian Route Audit (`ROUTES`, `js/city-agents.js:52-55`)

| Route ID | Coordinates | Status |
|---|---|---|
| `park-path-horizontal` | `[[-7.8, 24], [-0.2, 24]]` | **Conflict:** Crosses `primary-vertical` and `district-spine-vertical` (`x = -2.4`). |
| `park-path-vertical` | `[[-4, 19.4], [-4, 28.6]]` | **Conflict:** Runs longitudinally inside `primary-vertical` (`x ∈ [-7, +7]`). |
| `neighbourhood-sidewalk` | `[[7.4, -12], [7.4, 12]]` | **Conflict:** Crosses `primary-horizontal` (`z ∈ [-7, +7]`); passes `0.12 m` from planters at `(7.3, 3.6)` and `(7.3, 5.2)`. |

---

## 5. Comparison of Architectural Solutions

| Criterion | Option A — Redesign the Map | Option B — Relocate the Atelier | Option C — Hybrid Redesign |
|---|---|---|---|
| **Building–road clearance** | High (full city grid redesigned around `(0,0)` and `(-21.5,35.2)`). | **Fails at `(-21.5,35.2)`:** U-shaped bypass interior is `11.6 × 11.6 m`; `12 × 10 m` `roomGroup` overlaps roads by `0.2 m` on each side (`-0.2 m` clearance). | **High:** `roomGroup` gains `3.25 m` east (`neighbourhood-street`), `16 m` north, `26 m` south, `19 m` west/east. `(-21.5,35.2)` keeps `2.45 m`. |
| **Vehicle collision risk** | Eliminated if all spines & plots are rebuilt. | **High:** New conflicts with `Canal Quarter` (`-30,27`) and bypass; if only proxy moves, `(0,0)` collision remains! | **Eliminated:** All 4 arterial routes terminate outside `sidewalk` and `park (-4,24)`. |
| **Road connectivity** | Continuous grid possible, but requires moving districts/parks. | Poor: leaves `(0,0)` intersection unused or breaks `STREET_X = 12.5` frontage. | Good: 4 arterial spurs + `neighbourhood-street` + `canal-quarter-bypass` remain intact. |
| **Pedestrian accessibility** | Preserved if neighborhood & parks are re-laid out. | **Broken:** `roomGroup` east exit (`x=6, z=4`) loses `STREET_X = 12.5` crosswalk & sidewalk; `egress.js` assumes `(0,0)` orientation. | **Preserved:** `roomGroup` east entrance, canopy, crosswalk (`z=3.3..6.05`), and `ATELIER_WALK` (`z=37.9..41.3`) remain untouched. |
| **Visual quality** | High, but alters established city silhouette and district camera framing. | **Degraded:** Separates interior Atelier from its `46 × 38` neighborhood, trees, houses, and crosswalk. | **Improved:** Removes cars driving through the Atelier and park while preserving all 4 districts and neighborhood aesthetics. |
| **Implementation complexity** | **High** (moves districts, parks, roads, routes, cameras). | **Very High** (breaks `roomGroup`, `egress.js`, `spatial-analysis.js`, `project-file.js`, cameras, shadows). | **Low–Medium** (targeted edits to `buildDistricts()` in `app.js` and `CITY_ROADS`/`ROUTES` in `city-agents.js`). |
| **Regression risk** | **High** (risks `city-visuals`, `focusDistrict`, `PLOT/05–07`, and P3-1 modules). | **Critical** (breaks saved JSON layouts, templates, snapping, egress, and 73 browser tests). | **Low** (zero changes to `roomGroup`, furniture, templates, egress, or P3-1 modules). |
| **Changes to existing coordinates** | Extensive across all city coordinates. | **Destructive** to `(0,0)` room/furniture/camera/lighting coordinates. | **Minimal:** Only the two `primary-*` road rectangles and their two vehicle routes change. |
| **Long-term scalability** | Best for a ground-up city v2. | Poor (constrains `ROOM_W`/`ROOM_D` inside a tight parcel). | Good (cleanly separates protected `(0,0)` neighborhood from arterial traffic). |

---

## 6. Preferred Solution & Justification

**Selected Solution: Option C — Hybrid Redesign.**

1. **Why it is superior:** It solves the exact geometric defect—the `(0, 0)` primary road intersection and its two vehicle routes passing through `roomGroup` and `park (-4, 24)`—with the smallest, safest change set.
2. **Why Option B is rejected:** The `11.6 × 11.6 m` U-shaped bypass interior cannot physically fit the `12 × 10 m` `roomGroup`, and moving `roomGroup` off `(0, 0)` would break `TEMPLATES`, `project-file.js` saved coordinates, `egress.js`, `spatial-analysis.js`, `cameraViews`, and the `46 × 38 m` neighborhood block.
3. **Why Option A is unnecessary:** A full map rebuild would disturb all four `CITY_DISTRICTS`, `focusDistrict()` framing, and `ATELIER_PARCEL` (`-21.5, 35.2`) when only the two crossing `primary-*` spines at `(0, 0)` are defective. Note also that a continuous `14 m` perimeter ring around `sidewalk` (`[-23, 23] × [-19, 19]`) cannot fit without colliding with `Civic Core` flank `(20.3, -23.4)` and `Makers Yard`/`Canal Quarter` landmarks (`x = -30`), so **splitting the primary spines at the neighborhood/park perimeter** is the geometrically sound local solution.
4. **What remains unchanged:** `roomGroup` `(0, 0)`, `sidewalk` `(0, 0)`, `STREET_X = 12.5`, all houses, perimeter buildings, `CITY_DISTRICTS`, `ATELIER_PARCEL`/`ATELIER_BUILDING`/`ATELIER_WALK` at `(-21.5, 35.2)`, `ATELIER_BYPASS_ROADS`, `ATELIER_JUNCTIONS`, and `canal-quarter-bypass`.

---

## 7. Exact Implementation Blueprint

### 7.1 Target Files
1. `js/city-agents.js` — `CITY_ROADS`, `ROUTES`, protected-zone constants/helpers (`HERO_ATELIER`, `NEIGHBORHOOD_BLOCK`, `CENTRAL_PARK`), and `roadsIntersectProtectedZone()` / `routeIntersectsAtelierWithFootprint()`.
2. `js/app.js` — `buildDistricts()` (`lines 1984-1985`) to render the 4 split primary arterial spurs from `CITY_ROADS` (or matching constants) instead of the two crossing `(0, 0)` roads, plus `window.__zkr` debug exposure if needed.
3. `tests/unit/city-agents.test.js` & `tests/browser/city-agents.test.js` — add assertions for `roomGroup` `(0, 0)`, `canopy`, `sidewalk`, and `park (-4, 24)`.

### 7.2 Current vs. Proposed Coordinates

**ASCII Plan View (Not to scale; `+z` down/south, `+x` right/east):**

```text
                    z = -74
                       |
              [primary-north] (x: 0, z: -47.5, 14 x 53, z in [-74, -21])
                       |
                    z = -21  (2.0 m clear of sidewalk z = -19)
       +---------------+---------------+  z = -19
       |  Neighborhood Sidewalk        |
       |  46 x 38 (x in [-23, 23])     |  [primary-east]
[primary-west]  +-----------+   |      |  (x: 49.5, z: 0, 49 x 14, x in [25, 74])
(x: -49.5, z:0) |roomGroup  |   |St.   |
x in [-74,-25]  |(0,0) 12x10|   |x=12.5|
       |        +-----------+   |      |
       +---------------+---------------+  z = +19
                |  park (-4,24) |
                |  10x12 z:[18,30]
                +---------------+         z = +30
                       |                  z = +31 (1.0 m clear of park)
              [primary-south] (x: 0, z: +52.5, 14 x 43, z in [31, 74])
                       |
                    z = +74
```

**Exact Road Changes (`CITY_ROADS` & `buildDistricts()`):**
Replace `primary-vertical` (`0, 0, 14, 148`) and `primary-horizontal` (`0, 0, 148, 14`) with:
- `primary-north`: `{ id: 'primary-north', x: 0, z: -47.5, width: 14, depth: 53 }` (`x ∈ [-7, +7], z ∈ [-74, -21]`)
- `primary-south`: `{ id: 'primary-south', x: 0, z: 52.5, width: 14, depth: 43 }` (`x ∈ [-7, +7], z ∈ [31, 74]`)
- `primary-west`: `{ id: 'primary-west', x: -49.5, z: 0, width: 49, depth: 14 }` (`x ∈ [-74, -25], z ∈ [-7, +7]`)
- `primary-east`: `{ id: 'primary-east', x: 49.5, z: 0, width: 49, depth: 14 }` (`x ∈ [25, 74], z ∈ [-7, +7]`)

**Exact Vehicle Route Changes (`ROUTES` in `js/city-agents.js`):**
Replace `district-spine-vertical` and `district-spine-horizontal` with four arterial spur loops (all points `≥ 2 m` inside road edges, `≥ 17.5 m` from `roomGroup`):
- `district-spine-north`: `[[-2.4, -70], [-2.4, -23], [2.4, -23], [2.4, -70]]`
- `district-spine-south`: `[[-2.4, 33], [-2.4, 70], [2.4, 70], [2.4, 33]]`
- `district-spine-west`: `[[-70, -2.4], [-27, -2.4], [-27, 2.4], [-70, 2.4]]`
- `district-spine-east`: `[[27, -2.4], [70, -2.4], [70, 2.4], [27, 2.4]]`
- Optional polish: shift `neighbourhood-sidewalk` from `x = 7.4` to `x = 7.75` (`z ∈ [-12, 12]`) so pedestrians clear the entrance planters at `(7.3, 3.6)` and `(7.3, 5.2)` while staying clear of the `x = 8.2` tree line.

### 7.3 Verification Plan (Tests, Visuals, Performance)
- **Unit (`tests/unit/city-agents.test.js`):** Assert `HERO_ATELIER` (`0, 0, 12, 10`), `HERO_CANOPY` (`6.7, 3.6, 1.5, 2.0`), and `CENTRAL_PARK` (`-4, 24, 10, 12`) have zero overlap with `CITY_ROADS` (`margin = 0.5`) and zero intersection with any vehicle route (`routeIntersectsAtelierWithFootprint` expanded to check `HERO_ATELIER` + `HERO_CANOPY` + `ATELIER_BUILDING`).
- **Browser (`tests/browser/city-agents.test.js`):** Run 30-frame live modulation check against `[z.atelierBuilding, z.atelierWalk, { x: 0, z: 0, width: 12, depth: 10 }]` and verify `hits === 0` and `offroad === 0`.
- **Visual Checks:** Verify at `1440×900` (desktop) and `390×844` (mobile) in `interior` (startup), `top`, `city`, and `street` views that no vehicles enter `roomGroup` or `park (-4, 24)`.
- **Performance:** Zero new geometries/draw calls per frame (`InstancedMesh` counts unchanged; `buildDistricts()` adds 2 static road planes vs 2 removed, net +2 small planes).

---

## 8. Regression Prevention Strategy (Non-Negotiable Constraints)

Every future city/traffic change must enforce these invariants in `js/city-agents.js` and `tests/unit/city-agents.test.js`:
1. **Single Source of Truth:** `buildDistricts()` must render primary roads from `CITY_ROADS` (just as it already does for `ATELIER_BYPASS_ROADS`), preventing `app.js` and `city-agents.js` from diverging.
2. **Both Ateliers Protected:** Protected-zone checks must include **both** `HERO_ATELIER` (`0, 0, 12, 10` + canopy) and `ATELIER_BUILDING`/`ATELIER_PARCEL` (`-21.5, 35.2`).
3. **Swept-Footprint Clearance:** All vehicle segments and corner-eased positions (`1.1 × 2.6 m`, swept radius `1.4116 m`) must remain inside rendered `CITY_ROADS` and outside all protected zones with `≥ 0.5 m` margin.
4. **Pedestrian–Vehicle Separation:** Pedestrian routes (`park-path-*`, `neighbourhood-sidewalk`) must not overlap any `CITY_ROADS` vehicle surface.
5. **No Unrelated Architecture Changes:** Preserve `roomGroup` at `(0, 0)`, `egress.js`, `spatial-analysis.js`, `project-io.js`, and `furniture.js`.

---

## 9. Uncertainties & Limitations

- **Runtime Visuals Not Modified/Re-screenshotted:** Per the `AUDIT ONLY` constraint, no code was edited and no live browser screenshots were taken; all collision findings were verified mathematically against `js/app.js` and `js/city-agents.js` and cross-checked with `npm run test:unit` (77/77 passing against the current unpatched code).
- **City-Wide Local Road Continuity:** The `1.0 m` gaps between `east-approach` / `north-secondary` / `east-south-secondary` and `primary-vertical` (`x = ±7` vs `±8`) are pre-existing in `CITY_ROADS` and are not part of the `(0, 0)` collision; they can be closed in a separate pass if desired.

---

## 10. Final Verdict

**OPTION C — HYBRID REDESIGN**

Keep the Hero ZKR Atelier (`roomGroup`) at `(0, 0)` and the Canal Quarter proxy (`ATELIER_PARCEL`) at `(-21.5, 35.2)` unchanged. Split the two crossing primary arterial roads (`primary-vertical`, `primary-horizontal`) into four non-intersecting arterial spurs (`primary-north`, `primary-south`, `primary-west`, `primary-east`) outside the `(0, 0)` neighborhood block and `park (-4, 24)`, update `ROUTES` to match, and expand `city-agents.js` + its unit/browser tests to guard both `(0, 0)` and `(-21.5, 35.2)`.
