// ZKR Atelier — pure city geometry primitives (P3-1 Checkpoint 5).
// No Three.js, DOM, timers, listeners, app state or module-level mutable state.
// Every input (including vehicle dimensions) is passed in explicitly, so these
// functions can be tested independently of the traffic scene and reuse the
// exact numerical behavior of js/city-agents.js.
// @ts-check

/** @typedef {{ x: number, z: number, width: number, depth: number }} Box */
/** @typedef {{ length: number, width: number }} VehicleDims */
/** @typedef {{ halfX: number, halfZ: number }} Extents */
/** @typedef {{ ax: number, az: number, dx: number, dz: number, length: number, inv: number, start: number }} Segment */
/** @typedef {{ segs: Segment[], length: number }} Route */
/** @typedef {{ x: number, z: number, dx: number, dz: number }} RoutePoint */

/**
 * @param {number} x
 * @param {number} z
 * @param {Box} box
 * @param {number} [margin]
 * @returns {boolean}
 */
export function inBox(x, z, box, margin = 0) {
  return x >= box.x - box.width / 2 - margin && x <= box.x + box.width / 2 + margin
    && z >= box.z - box.depth / 2 - margin && z <= box.z + box.depth / 2 + margin;
}

// Liang–Barsky segment vs axis-aligned rectangle. Exact for crossings,
// tangential contact, corners and zero-length segments — sampling can miss a
// short chord through a rectangle corner, so it is not used here.
/**
 * @param {number} x1
 * @param {number} z1
 * @param {number} x2
 * @param {number} z2
 * @param {Box} box
 * @param {number} [margin]
 * @returns {boolean}
 */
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

/**
 * @param {Box} a
 * @param {Box} b
 * @param {number} [margin]
 * @returns {boolean}
 */
export function boxesOverlap(a, b, margin = 0) {
  return Math.abs(a.x - b.x) <= (a.width + b.width) / 2 + margin
    && Math.abs(a.z - b.z) <= (a.depth + b.depth) / 2 + margin;
}

// Vehicle-aware extents derived from the segment direction: a car turning at a
// distant corner is checked conservatively at that corner.
/**
 * @param {number} dx
 * @param {number} dz
 * @param {VehicleDims} dims
 * @returns {Extents}
 */
export function footprintExtents(dx, dz, dims) {
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length, uz = dz / length;
  return {
    halfX: Math.abs(ux) * dims.length / 2 + Math.abs(uz) * dims.width / 2,
    halfZ: Math.abs(uz) * dims.length / 2 + Math.abs(ux) * dims.width / 2,
  };
}

/**
 * @param {number} x1
 * @param {number} z1
 * @param {number} x2
 * @param {number} z2
 * @param {Box} box
 * @param {number} margin
 * @param {VehicleDims} dims
 * @returns {boolean}
 */
export function segmentIntersectsFootprintBox(x1, z1, x2, z2, box, margin = 0, dims) {
  const e = footprintExtents(x2 - x1, z2 - z1, dims);
  return segmentIntersectsBox(x1, z1, x2, z2, {
    x: box.x, z: box.z,
    width: box.width + 2 * (e.halfX + margin),
    depth: box.depth + 2 * (e.halfZ + margin),
  });
}

// Writes into `out` — callers reuse one object, and indexed loops avoid the
// iterator allocation a for-of would create on every frame.
/**
 * @param {Route} r
 * @param {number} phase
 * @param {RoutePoint} out
 * @returns {RoutePoint}
 */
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
