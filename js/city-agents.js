// ZKR Atelier — bounded city agents (pure geometry/data layer).
// No Three.js, DOM or app state. The app layer owns the InstancedMeshes and
// calls routePointAt() with reusable output objects on each animation frame.
import { inBox, segmentIntersectsBox, boxesOverlap, footprintExtents, segmentIntersectsFootprintBox, routePointAt } from './city-geometry.js';
export { segmentIntersectsBox, routePointAt };


// Hero Atelier at (0, 0) (roomGroup 12 x 10 m, east canopy, 46 x 38 m
// neighborhood block, and central park at (-4, 24)). Shared with app.js and
// regression tests so arterial roads and traffic can never cross them.
export const HERO_ATELIER = Object.freeze({ x: 0, z: 0, width: 12, depth: 10 });
export const HERO_CANOPY = Object.freeze({ x: 6.7, z: 3.6, width: 1.5, depth: 2.0 });
export const NEIGHBORHOOD_BLOCK = Object.freeze({ x: 0, z: 0, width: 46, depth: 38 });
export const CENTRAL_PARK = Object.freeze({ x: -4, z: 24, width: 10, depth: 12 });

// Exclusion zone is the actual Atelier parcel from addAtelierParcel() plus its
// pedestrian datum walk. Imported by app.js so the layout and exclusion share
// one source of truth.
export const ATELIER_PARCEL = Object.freeze({ x: -21.5, z: 35.2, width: 8.6, depth: 7.8 });
// The walk now connects the Atelier's north-facing entrance to the redesigned
// bypass road (its south end meets the road's south edge at z = 41.3).
export const ATELIER_WALK = Object.freeze({ x: -21.5, z: 39.6, width: 1.25, depth: 3.4 });
// Rendered building footprint from addAtelierParcel() (6.7 x 5.5, unrotated).
export const ATELIER_BUILDING = Object.freeze({ x: -21.5, z: 35.2, width: 6.7, depth: 5.5 });
// Rendered vehicle box from app.js (1.1 wide x 2.6 long).
export const VEHICLE_DIMS = Object.freeze({ width: 1.1, length: 2.6 });

// Routes are derived from geometry already present in app.js:
//  - neighbourhood street at STREET_X = 12.5, z in [-16, 16]
//  - district primary cross at x = 0 / z = 0, extent +/- 74 (roads, vehicles only)
//  - park cross paths at (-4, 24): pathA spans x -7.9..-0.1 at z 24, pathB
//    spans z 19.32..28.68 at x -4 (these are the actual PlaneGeometry extents)
//  - west neighbourhood sidewalk at x ≈ 7.4, clear of the x=8.2 tree line and
//    the x=6.6 bench line, inside the 46x38 sidewalk plane
// Pedestrian paths are out-and-back loops along those exact surfaces; the app
// layer eases orientation at the turnaround so agents never snap direction.
const route = (id, kind, points) => {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    segs.push({ ax: a[0], az: a[1], dx, dz, length, inv: length ? 1 / length : 0, start: total });
    total += length;
  }
  return Object.freeze({ id, kind, points: Object.freeze(points), segs: Object.freeze(segs), length: total });
};

export const ROUTES = Object.freeze([
  route('neighbourhood-street', 'vehicle', [[11, -15.5], [11, 15.5], [14, 15.5], [14, -15.5]]),
  // Four non-intersecting arterial spur loops terminating outside the (0, 0)
  // neighborhood block (46 x 38 m) and the central park (-4, 24).
  route('district-spine-north', 'vehicle', [[-2.4, -70], [-2.4, -23], [2.4, -23], [2.4, -70]]),
  route('district-spine-south', 'vehicle', [[-2.4, 33], [-2.4, 70], [2.4, 70], [2.4, 33]]),
  route('district-spine-west', 'vehicle', [[-70, -2.4], [-27, -2.4], [-27, 2.4], [-70, 2.4]]),
  route('district-spine-east', 'vehicle', [[27, -2.4], [70, -2.4], [70, 2.4], [27, 2.4]]),
  // Two-lane loop on the redesigned Atelier bypass: west approach → north
  // around the protected parcel → east approach → return on the opposite lane.
  // Every point sits on a rendered road surface; no segment enters the parcel.
  route('canal-quarter-bypass', 'vehicle', [
    [-50, 25.8], [-31.2, 25.8], [-31.2, 42.6], [-28.6, 42.6],
    [-14.5, 42.6], [-14.5, 27.6], [-11.7, 27.6], [-11.7, 28.2],
    [-13.6, 28.2], [-13.6, 45.4], [-28.6, 45.4], [-28.6, 43.0],
    [-31.2, 43.0], [-31.2, 28.2], [-50, 28.2],
  ]),
  route('park-path-horizontal', 'pedestrian', [[-7.8, 24], [-0.2, 24]]),
  route('park-path-vertical', 'pedestrian', [[-4, 19.4], [-4, 28.6]]),
  route('neighbourhood-sidewalk', 'pedestrian', [[7.4, -12], [7.4, 12]]),
]);

export const AGENT_COUNTS = Object.freeze({
  ultra: Object.freeze({ vehicles: 14, pedestrians: 20 }),
  high: Object.freeze({ vehicles: 10, pedestrians: 14 }),
  medium: Object.freeze({ vehicles: 6, pedestrians: 8 }),
  low: Object.freeze({ vehicles: 0, pedestrians: 0 }),
});

// Rendered road rectangles (x/z centre + width/depth) shared with app.js.
// The old straight west secondary road at z=27 is replaced by a continuous
// bypass: west approach → north around the Atelier → east approach.
export const ATELIER_BYPASS_ROADS = Object.freeze([
  Object.freeze({ id: 'west-approach', x: -41, z: 27, width: 22, depth: 5.4 }),
  Object.freeze({ id: 'west-link', x: -30, z: 35.5, width: 5.4, depth: 17 }),
  Object.freeze({ id: 'north-bypass', x: -21.5, z: 44, width: 17, depth: 5.4 }),
  Object.freeze({ id: 'east-link', x: -13, z: 35.5, width: 5.4, depth: 17 }),
  Object.freeze({ id: 'east-approach', x: -10.5, z: 27, width: 5, depth: 5.4 }),
]);

// Junction pads are real rendered road surfaces placed just below the main
// road planes so they merge visually without z-fighting. They widen the four
// bypass corners for the eased vehicle turn rather than patching route points.
export const ATELIER_JUNCTIONS = Object.freeze([
  Object.freeze({ id: 'junction-west-south', x: -30, z: 27, width: 6, depth: 6 }),
  Object.freeze({ id: 'junction-west-north', x: -30, z: 44, width: 6, depth: 6 }),
  Object.freeze({ id: 'junction-east-north', x: -13, z: 44, width: 6, depth: 6 }),
  Object.freeze({ id: 'junction-east-south', x: -13, z: 27, width: 6, depth: 6 }),
]);

// Primary arterial spurs: split at the (0, 0) neighborhood block and
// central park (-4, 24) so no arterial road crosses the Hero Atelier.
export const PRIMARY_ARTERIAL_ROADS = Object.freeze([
  Object.freeze({ id: 'primary-north', x: 0, z: -47.5, width: 14, depth: 53 }),
  Object.freeze({ id: 'primary-south', x: 0, z: 52.5, width: 14, depth: 43 }),
  Object.freeze({ id: 'primary-west', x: -49.5, z: 0, width: 49, depth: 14 }),
  Object.freeze({ id: 'primary-east', x: 49.5, z: 0, width: 49, depth: 14 }),
]);

export const CITY_ROADS = Object.freeze([
  ...PRIMARY_ARTERIAL_ROADS,
  Object.freeze({ id: 'north-secondary', x: -30, z: -28, width: 44, depth: 5.4 }),
  Object.freeze({ id: 'east-north-secondary', x: 29, z: -30, width: 44, depth: 5.4 }),
  Object.freeze({ id: 'east-south-secondary', x: 30, z: 27, width: 44, depth: 5.4 }),
  Object.freeze({ id: 'neighbourhood-street', x: 12.5, z: 0, width: 6.5, depth: 34 }),
  ...ATELIER_BYPASS_ROADS,
  ...ATELIER_JUNCTIONS,
]);


export function pointInParcel(x, z, margin = 0) {
  return inBox(x, z, ATELIER_PARCEL, margin) || inBox(x, z, ATELIER_WALK, margin);
}

export function pointInHeroAtelier(x, z, margin = 0) {
  return inBox(x, z, HERO_ATELIER, margin) || inBox(x, z, HERO_CANOPY, margin);
}


export function routeIntersectsParcel(r, margin = 0) {
  for (let i = 0; i < r.segs.length; i++) {
    const s = r.segs[i];
    if (segmentIntersectsBox(s.ax, s.az, s.ax + s.dx, s.az + s.dz, ATELIER_PARCEL, margin)
      || segmentIntersectsBox(s.ax, s.az, s.ax + s.dx, s.az + s.dz, ATELIER_WALK, margin)) return true;
  }
  return false;
}

// Vehicle-aware validation: a centreline check is not enough because a 2.6 m
// long car has real extent. Extents are derived from the segment direction, so
// a car turning at a distant corner is checked conservatively at that corner.
export function segmentFootprintExtents(dx, dz, dims = VEHICLE_DIMS) {
  return footprintExtents(dx, dz, dims);
}

export function segmentIntersectsFootprint(x1, z1, x2, z2, box, margin = 0, dims = VEHICLE_DIMS) {
  return segmentIntersectsFootprintBox(x1, z1, x2, z2, box, margin, dims);
}

export function routeIntersectsAtelierWithFootprint(r, margin = 0, dims = VEHICLE_DIMS) {
  for (let i = 0; i < r.segs.length; i++) {
    const s = r.segs[i];
    const x2 = s.ax + s.dx, z2 = s.az + s.dz;
    if (segmentIntersectsFootprint(s.ax, s.az, x2, z2, HERO_ATELIER, margin, dims)
      || segmentIntersectsFootprint(s.ax, s.az, x2, z2, HERO_CANOPY, margin, dims)
      || segmentIntersectsFootprint(s.ax, s.az, x2, z2, ATELIER_BUILDING, margin, dims)
      || segmentIntersectsFootprint(s.ax, s.az, x2, z2, ATELIER_PARCEL, margin, dims)
      || segmentIntersectsFootprint(s.ax, s.az, x2, z2, ATELIER_WALK, margin, dims)) return true;
  }
  return false;
}


// Road surfaces must clear both the Hero Atelier (0, 0) + canopy and the
// Canal Quarter Atelier parcel (walkway contact is intentional on north-bypass).
export function roadsIntersectProtectedZone(roads = CITY_ROADS, margin = 0.5) {
  return roads.some(road => boxesOverlap(road, HERO_ATELIER, margin)
    || boxesOverlap(road, HERO_CANOPY, margin)
    || boxesOverlap(road, ATELIER_BUILDING, margin)
    || boxesOverlap(road, ATELIER_PARCEL, margin));
}

// A vehicle segment is valid only if sampled points, expanded by the real
// vehicle extents, remain inside a rendered road rectangle.
export function vehicleRouteOnRoads(r, roads = CITY_ROADS, dims = VEHICLE_DIMS) {
  for (let i = 0; i < r.segs.length; i++) {
    const s = r.segs[i];
    const e = segmentFootprintExtents(s.dx, s.dz, dims);
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const x = s.ax + s.dx * t, z = s.az + s.dz * t;
      const isCorner = k === 0 || k === 4; // orientation eases through corners in app.js
      const onRoad = roads.some(road => {
        const halfW = road.width / 2 - (isCorner ? 0 : e.halfX);
        const halfD = road.depth / 2 - (isCorner ? 0 : e.halfZ);
        return halfW > 0 && halfD > 0
          && Math.abs(x - road.x) <= halfW && Math.abs(z - road.z) <= halfD;
      });
      if (!onRoad) return false;
    }
  }
  return true;
}


// Deterministic phases/speeds — no Math.random, so repeated runs are identical.
export const initialPhase = (index, total) => ((index * 0.6180339887498949) % 1 + index / Math.max(1, total)) % 1;
export const agentSpeed = (index, kind) => (kind === 'vehicle' ? 0.012 + (index % 5) * 0.002 : 0.006 + (index % 4) * 0.0015);

// Subtle, bounded speed variation prevents synchronized/robotic movement
// without changing routes, counts or deterministic replay. The sine phase is
// derived from the agent's own phase, so every agent varies independently.
export const MOTION_AMPLITUDE = Object.freeze({ vehicle: 0.08, pedestrian: 0.05 });
export function agentSpeedAt(base, phase, elapsed = 0, kind = 'vehicle') {
  if (!Number.isFinite(base) || !Number.isFinite(phase) || !Number.isFinite(elapsed)) return base;
  const amp = MOTION_AMPLITUDE[kind] ?? MOTION_AMPLITUDE.vehicle;
  return base * (1 + amp * Math.sin(elapsed * 0.7 + phase * Math.PI * 2));
}
