// ZKR Atelier — bounded city agents (pure geometry/data layer).
// No Three.js, DOM or app state. The app layer owns the InstancedMeshes and
// calls routePointAt() with reusable output objects on each animation frame.

// Exclusion zone is the actual Atelier parcel from addAtelierParcel() plus its
// pedestrian datum walk. Imported by app.js so the layout and exclusion share
// one source of truth.
export const ATELIER_PARCEL = Object.freeze({ x: -21.5, z: 35.2, width: 8.6, depth: 7.8 });
export const ATELIER_WALK = Object.freeze({ x: -21.5, z: 30.8, width: 1.25, depth: 5.8 });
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
  route('neighbourhood-street', 'vehicle', [[11, -16], [11, 16], [14, 16], [14, -16]]),
  route('district-spine-vertical', 'vehicle', [[-2.4, -60], [-2.4, 60], [2.4, 60], [2.4, -60]]),
  route('district-spine-horizontal', 'vehicle', [[-60, -2.4], [60, -2.4], [60, 2.4], [-60, 2.4]]),
  // Canal Quarter secondary road at z = 27 spans x -52..-8. Both lanes sit on
  // its northern half (z 25.0 / 26.2), south of the Atelier datum walk, so the
  // visible traffic beside the Atelier cannot cross the building or parcel.
  route('canal-quarter-road', 'vehicle', [[-50, 25.0], [-10, 25.0], [-10, 26.2], [-50, 26.2]]),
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

const inBox = (x, z, box, margin) =>
  x >= box.x - box.width / 2 - margin && x <= box.x + box.width / 2 + margin
  && z >= box.z - box.depth / 2 - margin && z <= box.z + box.depth / 2 + margin;

export function pointInParcel(x, z, margin = 0) {
  return inBox(x, z, ATELIER_PARCEL, margin) || inBox(x, z, ATELIER_WALK, margin);
}

// Liang–Barsky segment vs axis-aligned rectangle. Exact for crossings,
// tangential contact, corners and zero-length segments — sampling can miss a
// short chord through a rectangle corner, so it is not used here.
export function segmentIntersectsBox(x1, z1, x2, z2, box, margin = 0) {
  const eps = 1e-9; // exact boundary contact must survive floating-point arithmetic
  const minX = box.x - box.width / 2 - margin - eps, maxX = box.x + box.width / 2 + margin + eps;
  const minZ = box.z - box.depth / 2 - margin - eps, maxZ = box.z + box.depth / 2 + margin + eps;
  const dx = x2 - x1, dz = z2 - z1;
  let t0 = 0, t1 = 1;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  return clip(-dx, x1 - minX) && clip(dx, maxX - x1)
    && clip(-dz, z1 - minZ) && clip(dz, maxZ - z1);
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
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length, uz = dz / length;
  return {
    halfX: Math.abs(ux) * dims.length / 2 + Math.abs(uz) * dims.width / 2,
    halfZ: Math.abs(uz) * dims.length / 2 + Math.abs(ux) * dims.width / 2,
  };
}

export function segmentIntersectsFootprint(x1, z1, x2, z2, box, margin = 0, dims = VEHICLE_DIMS) {
  const e = segmentFootprintExtents(x2 - x1, z2 - z1, dims);
  return segmentIntersectsBox(x1, z1, x2, z2, {
    x: box.x, z: box.z,
    width: box.width + 2 * (e.halfX + margin),
    depth: box.depth + 2 * (e.halfZ + margin),
  });
}

export function routeIntersectsAtelierWithFootprint(r, margin = 0, dims = VEHICLE_DIMS) {
  for (let i = 0; i < r.segs.length; i++) {
    const s = r.segs[i];
    const x2 = s.ax + s.dx, z2 = s.az + s.dz;
    if (segmentIntersectsFootprint(s.ax, s.az, x2, z2, ATELIER_BUILDING, margin, dims)
      || segmentIntersectsFootprint(s.ax, s.az, x2, z2, ATELIER_PARCEL, margin, dims)
      || segmentIntersectsFootprint(s.ax, s.az, x2, z2, ATELIER_WALK, margin, dims)) return true;
  }
  return false;
}

// Writes into `out` — callers reuse one object, and indexed loops avoid the
// iterator allocation a for-of would create on every frame.
export function routePointAt(r, phase, out) {
  if (!Number.isFinite(phase)) {
    const first = r.segs[0];
    out.x = first.ax; out.z = first.az;
    out.dx = first.inv ? first.dx * first.inv : 0;
    out.dz = first.inv ? first.dz * first.inv : 0;
    return out;
  }
  const wrapped = ((phase % 1) + 1) % 1;
  const d = wrapped * r.length;
  let seg = r.segs[r.segs.length - 1];
  for (let i = 0; i < r.segs.length; i++) {
    const s = r.segs[i];
    if (d < s.start + s.length) { seg = s; break; }
  }
  const along = Math.min(seg.length, d - seg.start) * seg.inv;
  out.x = seg.ax + seg.dx * along;
  out.z = seg.az + seg.dz * along;
  out.dx = seg.dx * seg.inv;
  out.dz = seg.dz * seg.inv;
  return out;
}

// Deterministic phases/speeds — no Math.random, so repeated runs are identical.
export const initialPhase = (index, total) => ((index * 0.6180339887498949) % 1 + index / Math.max(1, total)) % 1;
export const agentSpeed = (index, kind) => (kind === 'vehicle' ? 0.012 + (index % 5) * 0.002 : 0.006 + (index % 4) * 0.0015);
