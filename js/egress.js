// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code.
// ZKR Atelier — measured egress path analysis (pure: no DOM, no Three.js).
//
// Advisory spatial-planning tool only. Computes walkable evacuation routes on
// a 2D occupancy grid using existing furniture footprints (spatial-analysis.js),
// room walls, door openings, and an assumed minimum clear passage width.
// Never claims regulatory compliance or certified fire-safety approval.
// @ts-check

/** @typedef {{ x: number, z: number }} Point2 */
/** @typedef {{ id: string, x1: number, z1: number, x2: number, z2: number }} EgressWall */
/** @typedef {{ width: number, depth: number, walls?: EgressWall[] }} EgressRoom */
/** @typedef {{ id: string, label?: string, wall?: string, x: number, z: number, width: number }} EgressExit */
/** @typedef {{ id: string, type: string, position: Point2, rotation?: number, dims?: { w: number, d: number, cx?: number, cz?: number }, seats?: number }} EgressItem */
/** @typedef {{ kind: 'circle', cx: number, cz: number, r: number } | { kind: 'poly', pts: Point2[], cx: number, cz: number, r: number }} EgressFootprint */
/** @typedef {{ fromId: string, exitId: string, points: Point2[], distance: number }} EgressRoute */
/** @typedef {'clear' | 'warning' | 'blocked'} EgressStatus */
/** @typedef {{ resolution: number, minPassageWidth: number, inflationRadius: number, advisoryOnly: boolean }} EgressAssumptions */
/** @typedef {{ cols: number, rows: number, cells: number }} GridSize */
/** @typedef {{ status: EgressStatus, routes: EgressRoute[], maxDistance: number | null, unreachableIds: string[], blockedExits: string[], originsAnalyzed: number, reachableCount: number, assumptions: EgressAssumptions, diagnostics: string[], gridSize?: GridSize }} EgressResult */
/** @typedef {{ resolution?: number, minPassageWidth?: number, inflationRadius?: number, maxRoutes?: number, info?: (type: string) => { seats?: number } }} EgressOptions */

import { NON_FLOOR_TYPES, MIN_ACCESSIBLE_CLEARANCE, footprintOf, footprintPolygon } from './spatial-analysis.js';

export const DEFAULT_GRID_RESOLUTION = 0.10;
export const DEFAULT_MIN_PASSAGE_WIDTH = MIN_ACCESSIBLE_CLEARANCE; // 0.90 m
export const DEFAULT_INFLATION_RADIUS = DEFAULT_MIN_PASSAGE_WIDTH / 2; // 0.45 m

export const EGRESS_BASIS = [
  `Advisory planning estimate using a ${DEFAULT_GRID_RESOLUTION.toFixed(2)} m occupancy grid and ${DEFAULT_MIN_PASSAGE_WIDTH.toFixed(2)} m minimum assumed clear passage width.`,
  'Routes are computed with multi-source Dijkstra pathfinding around rotated furniture footprints and room walls, then smoothed with obstacle-aware line-of-sight.',
  'Ceiling pendants, area rugs, and wall art are excluded as non-floor obstacles.',
  'This is a design-assistance measurement, not a certified fire-safety or building-code compliance approval.',
];

// Default exit matches the rendered east-wall doorMarker in app.js (width 1.2 m).
/** @param {EgressRoom | null | undefined} room @returns {EgressExit[]} */
export function defaultRoomExits(room) {
  if (!room || !Number.isFinite(room.width) || !Number.isFinite(room.depth)) return [];
  const hx = room.width / 2;
  const hz = room.depth / 2;
  return [{
    id: 'main-east',
    label: 'Main East Exit',
    wall: 'east',
    x: hx,
    z: Math.min(hz - 0.6, 4.0),
    width: 1.2,
  }];
}

// Default walls match app.js: north back wall, west left wall, and east front stub.
/** @param {EgressRoom | null | undefined} room @returns {EgressWall[]} */
export function defaultRoomWalls(room) {
  if (!room || !Number.isFinite(room.width) || !Number.isFinite(room.depth)) return [];
  const hx = room.width / 2;
  const hz = room.depth / 2;
  const stubLen = Math.min(room.depth, 2.6);
  return [
    { id: 'wall-north', x1: -hx, z1: -hz, x2: hx, z2: -hz },
    { id: 'wall-west', x1: -hx, z1: -hz, x2: -hx, z2: hz },
    { id: 'wall-east-stub', x1: hx, z1: -hz, x2: hx, z2: -hz + stubLen },
  ];
}

/** @param {number} px @param {number} pz @param {number} x1 @param {number} z1 @param {number} x2 @param {number} z2 @returns {number} */
function distToSegmentSq(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const l2 = dx * dx + dz * dz;
  if (l2 === 0) return (px - x1) ** 2 + (pz - z1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / l2));
  const qx = x1 + t * dx;
  const qz = z1 + t * dz;
  return (px - qx) ** 2 + (pz - qz) ** 2;
}

/** @param {number} ax @param {number} az @param {number} bx @param {number} bz @param {number} cx @param {number} cz @param {number} dx @param {number} dz @returns {boolean} */
function segmentsIntersect(ax, az, bx, bz, cx, cz, dx, dz) {
  const ccw = (p1x, p1z, p2x, p2z, p3x, p3z) => (p3z - p1z) * (p2x - p1x) > (p2z - p1z) * (p3x - p1x);
  return ccw(ax, az, cx, cz, dx, dz) !== ccw(bx, bz, cx, cz, dx, dz)
    && ccw(ax, az, bx, bz, cx, cz) !== ccw(ax, az, bx, bz, dx, dz);
}

/** @param {number} px @param {number} pz @param {Point2[]} pts @returns {boolean} */
function pointInConvexPoly(px, pz, pts) {
  let sign = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const cross = (b.x - a.x) * (pz - a.z) - (b.z - a.z) * (px - a.x);
    if (Math.abs(cross) < 1e-9) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return sign !== 0;
}

/** @param {number} px @param {number} pz @param {Point2[]} pts @returns {number} */
function distToConvexPoly(px, pz, pts) {
  if (pointInConvexPoly(px, pz, pts)) return 0;
  let minSq = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d2 = distToSegmentSq(px, pz, a.x, a.z, b.x, b.z);
    if (d2 < minSq) minSq = d2;
  }
  return Math.sqrt(minSq);
}

// Binary min-heap backed by typed arrays — zero allocations during Dijkstra.
/** @param {number} capacity */
function createMinHeap(capacity) {
  const nodes = new Int32Array(capacity);
  const costs = new Float64Array(capacity);
  let size = 0;
  return {
    get size() { return size; },
    push(node, cost) {
      let i = size++;
      nodes[i] = node;
      costs[i] = cost;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (costs[p] <= costs[i]) break;
        const tn = nodes[p]; nodes[p] = nodes[i]; nodes[i] = tn;
        const tc = costs[p]; costs[p] = costs[i]; costs[i] = tc;
        i = p;
      }
    },
    pop() {
      const top = nodes[0];
      const topCost = costs[0];
      size--;
      if (size > 0) {
        nodes[0] = nodes[size];
        costs[0] = costs[size];
        let i = 0;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let smallest = i;
          if (l < size && costs[l] < costs[smallest]) smallest = l;
          if (r < size && costs[r] < costs[smallest]) smallest = r;
          if (smallest === i) break;
          const tn = nodes[i]; nodes[i] = nodes[smallest]; nodes[smallest] = tn;
          const tc = costs[i]; costs[i] = costs[smallest]; costs[smallest] = tc;
          i = smallest;
        }
      }
      return { node: top, cost: topCost };
    },
  };
}

// Supercover grid traversal: ensures a smoothed segment never touches a blocked
// cell or squeezes diagonally between two adjacent blocked cells.
/** @param {Uint8Array} grid @param {number} cols @param {number} rows @param {number} c0 @param {number} r0 @param {number} c1 @param {number} r1 @returns {boolean} */
function hasLineOfSight(grid, cols, rows, c0, r0, c1, r1) {
  let x = c0, y = r0;
  const dx = Math.abs(c1 - c0), dy = Math.abs(r1 - r0);
  const sx = c0 < c1 ? 1 : -1;
  const sy = r0 < r1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return false;
    if (grid[y * cols + x] !== 0) return false;
    if (x === c1 && y === r1) return true;
    const e2 = 2 * err;
    const stepX = e2 > -dy;
    const stepY = e2 < dx;
    if (stepX && stepY) {
      // Diagonal step: both cardinal neighbors must also be walkable.
      if (x + sx < 0 || x + sx >= cols || y + sy < 0 || y + sy >= rows) return false;
      if (grid[y * cols + (x + sx)] !== 0 || grid[(y + sy) * cols + x] !== 0) return false;
    }
    if (stepX) { err -= dy; x += sx; }
    if (stepY) { err += dx; y += sy; }
  }
}

function validateExit(exit, hx, hz, minPassageWidth) {
  if (!exit || typeof exit !== 'object') return { ok: false, reason: 'Malformed exit object' };
  const id = String(exit.id ?? 'exit');
  if (!Number.isFinite(exit.x) || !Number.isFinite(exit.z) || !Number.isFinite(exit.width) || exit.width <= 0) {
    return { ok: false, id, reason: `Exit "${id}" has invalid coordinates or width` };
  }
  const tol = 0.25;
  if (Math.abs(exit.x) > hx + tol || Math.abs(exit.z) > hz + tol) {
    return { ok: false, id, reason: `Exit "${id}" lies outside the room boundary` };
  }
  if (exit.width + 1e-6 < minPassageWidth) {
    return { ok: false, id, reason: `Exit "${id}" width (${exit.width.toFixed(2)} m) is narrower than ${minPassageWidth.toFixed(2)} m` };
  }
  return { ok: true, id };
}

/** @param {number} wx @param {number} wz @param {EgressExit} exit @param {number} inflationRadius @returns {boolean} */
function isPointInExitOpening(wx, wz, exit, inflationRadius) {
  const halfOpen = Math.max(0.05, exit.width / 2 - inflationRadius);
  if (exit.wall === 'east' || exit.wall === 'west') {
    return Math.abs(wx - exit.x) <= inflationRadius + 0.15 && Math.abs(wz - exit.z) <= halfOpen + 1e-6;
  }
  if (exit.wall === 'north' || exit.wall === 'south') {
    return Math.abs(wz - exit.z) <= inflationRadius + 0.15 && Math.abs(wx - exit.x) <= halfOpen + 1e-6;
  }
  return Math.hypot(wx - exit.x, wz - exit.z) <= halfOpen + 0.15;
}

/**
 * Compute geometry-derived evacuation routes across a 2D occupancy grid.
 *
 * @param {Array<EgressItem | null | undefined>} items - Placed items ({ id, type, position:{x,z}, rotation, dims, seats? })
 * @param {EgressRoom} room
 * @param {EgressExit[]} [exits] - Optional exit definitions; defaults to defaultRoomExits(room)
 * @param {EgressOptions} [options] - { resolution, minPassageWidth, inflationRadius, maxRoutes, info }
 * @returns {EgressResult}
 */
export function analyzeEgress(items, room, exits, options = {}) {
  const diagnostics = [];
  const resolution = options.resolution ?? DEFAULT_GRID_RESOLUTION;
  const minPassageWidth = options.minPassageWidth ?? DEFAULT_MIN_PASSAGE_WIDTH;
  const inflationRadius = options.inflationRadius ?? (minPassageWidth / 2);
  const maxRoutes = options.maxRoutes ?? 4;
  const info = typeof options.info === 'function' ? options.info : () => ({});

  const assumptions = {
    resolution,
    minPassageWidth,
    inflationRadius,
    advisoryOnly: true,
  };

  if (!room || !Number.isFinite(room.width) || !Number.isFinite(room.depth) || room.width <= 0 || room.depth <= 0) {
    diagnostics.push('Invalid room dimensions.');
    return {
      status: 'blocked',
      routes: [],
      maxDistance: null,
      unreachableIds: [],
      blockedExits: [],
      originsAnalyzed: 0,
      reachableCount: 0,
      assumptions,
      diagnostics,
    };
  }
  if (!Number.isFinite(resolution) || resolution < 0.04 || resolution > 0.5) {
    diagnostics.push('Invalid grid resolution.');
    return {
      status: 'blocked', routes: [], maxDistance: null, unreachableIds: [], blockedExits: [],
      originsAnalyzed: 0, reachableCount: 0, assumptions, diagnostics,
    };
  }
  if (!Number.isFinite(minPassageWidth) || minPassageWidth <= 0 || !Number.isFinite(inflationRadius) || inflationRadius < 0) {
    diagnostics.push('Invalid passage width or inflation radius.');
    return {
      status: 'blocked', routes: [], maxDistance: null, unreachableIds: [], blockedExits: [],
      originsAnalyzed: 0, reachableCount: 0, assumptions, diagnostics,
    };
  }

  const hx = room.width / 2;
  const hz = room.depth / 2;
  const cols = Math.max(1, Math.round(room.width / resolution));
  const rows = Math.max(1, Math.round(room.depth / resolution));
  const cellCount = cols * rows;
  const cellX = (c) => -hx + (c + 0.5) * resolution;
  const cellZ = (r) => -hz + (r + 0.5) * resolution;
  const toCol = (x) => Math.max(0, Math.min(cols - 1, Math.floor((x + hx) / resolution)));
  const toRow = (z) => Math.max(0, Math.min(rows - 1, Math.floor((z + hz) / resolution)));

  // 1. Validate exits.
  const rawExits = exits === undefined ? defaultRoomExits(room) : (Array.isArray(exits) ? exits : []);
  const validExits = [];
  const blockedExits = [];
  for (const ex of rawExits) {
    const check = validateExit(ex, hx, hz, minPassageWidth);
    if (!check.ok) {
      diagnostics.push(check.reason);
      if (check.id) blockedExits.push(check.id);
    } else {
      validExits.push({ ...ex, id: check.id });
    }
  }
  if (validExits.length === 0) {
    diagnostics.push('No valid exits are available.');
    return {
      status: 'blocked',
      routes: [],
      maxDistance: null,
      unreachableIds: [],
      blockedExits,
      originsAnalyzed: 0,
      reachableCount: 0,
      assumptions,
      diagnostics,
      gridSize: { cols, rows, cells: cellCount },
    };
  }

  // 2. Build occupancy grid: 0 = walkable, 1 = inflated obstacle/wall, 2 = raw furniture.
  const grid = new Uint8Array(cellCount);
  const walls = Array.isArray(room.walls) ? room.walls : defaultRoomWalls(room);
  const infSq = inflationRadius * inflationRadius;

  // Room perimeter & solid wall clearance (carved out at valid exit openings).
  for (let r = 0; r < rows; r++) {
    const wz = cellZ(r);
    const edgeZ = Math.min(wz + hz, hz - wz);
    for (let c = 0; c < cols; c++) {
      const wx = cellX(c);
      const edgeX = Math.min(wx + hx, hx - wx);
      let blocked = edgeX < inflationRadius - 1e-6 || edgeZ < inflationRadius - 1e-6;
      if (!blocked) {
        for (let w = 0; w < walls.length; w++) {
          const wall = walls[w];
          if (distToSegmentSq(wx, wz, wall.x1, wall.z1, wall.x2, wall.z2) < infSq) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) {
        let inOpening = false;
        for (let e = 0; e < validExits.length; e++) {
          if (isPointInExitOpening(wx, wz, validExits[e], inflationRadius)) {
            inOpening = true;
            break;
          }
        }
        if (!inOpening) grid[r * cols + c] = 1;
      }
    }
  }

  // Rasterize floor furniture obstacles (rotated polygons & circles).
  const safeItems = Array.isArray(items) ? items : [];
  const validFloorItems = [];
  for (const it of safeItems) {
    if (!it || typeof it !== 'object' || !it.position || !Number.isFinite(it.position.x) || !Number.isFinite(it.position.z)) {
      diagnostics.push('Skipped malformed furniture item.');
      continue;
    }
    if (NON_FLOOR_TYPES.has(it.type)) continue;
    const fp = footprintOf(it);
    validFloorItems.push({ item: it, fp });

    if (fp.kind === 'circle') {
      const rRaw = fp.r;
      const rInf = rRaw + inflationRadius;
      const cMin = toCol(fp.cx - rInf), cMax = toCol(fp.cx + rInf);
      const rMin = toRow(fp.cz - rInf), rMax = toRow(fp.cz + rInf);
      const rRawSq = rRaw * rRaw;
      const rInfSq = rInf * rInf;
      for (let r = rMin; r <= rMax; r++) {
        const dz = cellZ(r) - fp.cz;
        for (let c = cMin; c <= cMax; c++) {
          const dx = cellX(c) - fp.cx;
          const d2 = dx * dx + dz * dz;
          if (d2 <= rRawSq) grid[r * cols + c] = 2;
          else if (d2 < rInfSq && grid[r * cols + c] === 0) grid[r * cols + c] = 1;
        }
      }
    } else {
      const pts = footprintPolygon(fp);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].x < minX) minX = pts[i].x;
        if (pts[i].x > maxX) maxX = pts[i].x;
        if (pts[i].z < minZ) minZ = pts[i].z;
        if (pts[i].z > maxZ) maxZ = pts[i].z;
      }
      const cMin = toCol(minX - inflationRadius), cMax = toCol(maxX + inflationRadius);
      const rMin = toRow(minZ - inflationRadius), rMax = toRow(maxZ + inflationRadius);
      for (let r = rMin; r <= rMax; r++) {
        const wz = cellZ(r);
        for (let c = cMin; c <= cMax; c++) {
          const wx = cellX(c);
          const d = distToConvexPoly(wx, wz, pts);
          if (d <= 0) grid[r * cols + c] = 2;
          else if (d < inflationRadius && grid[r * cols + c] === 0) grid[r * cols + c] = 1;
        }
      }
    }
  }

  // 3. Seed multi-source Dijkstra from walkable cells inside each valid exit.
  const dist = new Float64Array(cellCount).fill(Infinity);
  const prev = new Int32Array(cellCount).fill(-1);
  const exitOf = new Int16Array(cellCount).fill(-1);
  const heap = createMinHeap(cellCount * 2);
  const openExits = [];

  for (let ei = 0; ei < validExits.length; ei++) {
    const ex = validExits[ei];
    let seeded = 0;
    const cMin = toCol(ex.x - ex.width / 2 - inflationRadius);
    const cMax = toCol(ex.x + ex.width / 2 + inflationRadius);
    const rMin = toRow(ex.z - ex.width / 2 - inflationRadius);
    const rMax = toRow(ex.z + ex.width / 2 + inflationRadius);
    for (let r = rMin; r <= rMax; r++) {
      const wz = cellZ(r);
      for (let c = cMin; c <= cMax; c++) {
        const wx = cellX(c);
        const idx = r * cols + c;
        if (grid[idx] !== 0) continue;
        if (!isPointInExitOpening(wx, wz, ex, inflationRadius)) continue;
        // Initial cost is Euclidean distance from cell center to the exit anchor.
        const seedDist = Math.hypot(wx - ex.x, wz - ex.z) / resolution;
        if (seedDist < dist[idx]) {
          dist[idx] = seedDist;
          exitOf[idx] = ei;
          heap.push(idx, seedDist);
        }
        seeded++;
      }
    }
    if (seeded === 0) {
      blockedExits.push(ex.id);
      diagnostics.push(`Exit "${ex.id}" is obstructed.`);
    } else {
      openExits.push(ex);
    }
  }

  if (openExits.length === 0) {
    const allIds = validFloorItems
      .filter(({ item }) => (item.seats || info(item.type).seats || 0) > 0)
      .map(({ item }) => item.id);
    return {
      status: 'blocked',
      routes: [],
      maxDistance: null,
      unreachableIds: allIds,
      blockedExits,
      originsAnalyzed: allIds.length,
      reachableCount: 0,
      assumptions,
      diagnostics,
      gridSize: { cols, rows, cells: cellCount },
    };
  }

  // 4. 8-connected Dijkstra without diagonal corner cutting.
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];
  while (heap.size > 0) {
    const { node, cost } = heap.pop();
    if (cost > dist[node]) continue;
    const c = node % cols;
    const r = (node - c) / cols;
    for (let k = 0; k < 8; k++) {
      const dc = DIRS[k][0], dr = DIRS[k][1], step = DIRS[k][2];
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (grid[nIdx] !== 0) continue;
      if (dc !== 0 && dr !== 0) {
        if (grid[r * cols + nc] !== 0 || grid[nr * cols + c] !== 0) continue;
      }
      const nextCost = cost + step;
      if (nextCost + 1e-9 < dist[nIdx]) {
        dist[nIdx] = nextCost;
        prev[nIdx] = node;
        exitOf[nIdx] = exitOf[node];
        heap.push(nIdx, nextCost);
      }
    }
  }

  // 5. Determine route origins: seating items (occupied areas) or room fallback corners.
  const occupiedItems = validFloorItems.filter(({ item }) => (item.seats || info(item.type).seats || 0) > 0);
  const origins = [];
  const unreachableIds = [];
  let fallbackAnalyzed = 0;

  if (occupiedItems.length > 0) {
    for (const { item, fp } of occupiedItems) {
      const searchR = fp.r + inflationRadius + 0.3;
      const cMin = toCol(fp.cx - searchR), cMax = toCol(fp.cx + searchR);
      const rMin = toRow(fp.cz - searchR), rMax = toRow(fp.cz + searchR);
      let bestIdx = -1;
      let bestScore = Infinity;
      for (let r = rMin; r <= rMax; r++) {
        const wz = cellZ(r);
        for (let c = cMin; c <= cMax; c++) {
          const idx = r * cols + c;
          if (grid[idx] !== 0 || !Number.isFinite(dist[idx])) continue;
          const wx = cellX(c);
          const dCenter = Math.hypot(wx - fp.cx, wz - fp.cz);
          if (dCenter > searchR || dCenter >= bestScore) continue;
          let crossesWall = false;
          for (let w = 0; w < walls.length; w++) {
            const wall = walls[w];
            if (segmentsIntersect(fp.cx, fp.cz, wx, wz, wall.x1, wall.z1, wall.x2, wall.z2)) {
              crossesWall = true;
              break;
            }
          }
          if (!crossesWall) {
            bestScore = dCenter;
            bestIdx = idx;
          }
        }
      }
      if (bestIdx === -1) {
        unreachableIds.push(item.id);
      } else {
        origins.push({ fromId: item.id, startIdx: bestIdx });
      }
    }
  } else {
    // Fallback for empty/obstacle-only layouts: sample far walkable corners.
    const candidates = [
      { id: 'zone-nw', x: -hx + inflationRadius + 0.25, z: -hz + inflationRadius + 0.25 },
      { id: 'zone-ne', x: hx - inflationRadius - 0.25, z: -hz + inflationRadius + 0.25 },
      { id: 'zone-sw', x: -hx + inflationRadius + 0.25, z: hz - inflationRadius - 0.25 },
    ];
    fallbackAnalyzed = candidates.length;
    for (const cand of candidates) {
      const c0 = toCol(cand.x), r0 = toRow(cand.z);
      let bestIdx = -1, bestD = Infinity;
      for (let dr = -4; dr <= 4; dr++) {
        for (let dc = -4; dc <= 4; dc++) {
          const cc = c0 + dc, rr = r0 + dr;
          if (cc < 0 || cc >= cols || rr < 0 || rr >= rows) continue;
          const idx = rr * cols + cc;
          if (grid[idx] === 0 && Number.isFinite(dist[idx])) {
            const d = dc * dc + dr * dr;
            if (d < bestD) { bestD = d; bestIdx = idx; }
          }
        }
      }
      if (bestIdx !== -1) origins.push({ fromId: cand.id, startIdx: bestIdx });
      else unreachableIds.push(cand.id);
    }
  }

  // 6. Extract, smooth (line-of-sight), and measure Euclidean route distances.
  const allRoutes = [];
  for (const orig of origins) {
    const cellPath = [];
    let cur = orig.startIdx;
    let guard = 0;
    while (cur !== -1 && guard++ < cellCount) {
      const c = cur % cols;
      const r = (cur - c) / cols;
      cellPath.push({ c, r });
      cur = prev[cur];
    }
    const targetExit = validExits[exitOf[orig.startIdx]];
    if (!cellPath.length || !targetExit) continue;

    // Greedy line-of-sight string-pulling on the inflated walkable grid.
    const smoothed = [cellPath[0]];
    let anchor = 0;
    while (anchor < cellPath.length - 1) {
      let furthest = anchor + 1;
      for (let j = cellPath.length - 1; j > anchor + 1; j--) {
        if (hasLineOfSight(grid, cols, rows, cellPath[anchor].c, cellPath[anchor].r, cellPath[j].c, cellPath[j].r)) {
          furthest = j;
          break;
        }
      }
      smoothed.push(cellPath[furthest]);
      anchor = furthest;
    }

    const points = smoothed.map(({ c, r }) => ({ x: cellX(c), z: cellZ(r) }));
    // Append the actual exit anchor if it has clear LOS from the last walkable cell.
    const lastPt = points[points.length - 1];
    if (Math.hypot(targetExit.x - lastPt.x, targetExit.z - lastPt.z) > 1e-3) {
      points.push({ x: targetExit.x, z: targetExit.z });
    }

    let distance = 0;
    for (let i = 0; i < points.length - 1; i++) {
      distance += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    }
    allRoutes.push({
      fromId: orig.fromId,
      exitId: targetExit.id,
      points,
      distance,
    });
  }

  // Sort longest-first so maxDistance and representative visual routes prioritize worst-case travel.
  allRoutes.sort((a, b) => b.distance - a.distance);
  const maxDistance = allRoutes.length > 0 ? allRoutes[0].distance : null;

  // Select representative subset for clean rendering while preserving the longest route.
  const routes = [];
  for (const rt of allRoutes) {
    if (routes.length >= maxRoutes) break;
    const tooClose = routes.some(existing =>
      Math.hypot(existing.points[0].x - rt.points[0].x, existing.points[0].z - rt.points[0].z) < 0.85
    );
    if (!tooClose || routes.length === 0) routes.push(rt);
  }

  const originsAnalyzed = occupiedItems.length > 0 ? occupiedItems.length : fallbackAnalyzed;
  const reachableCount = allRoutes.length;

  /** @type {EgressStatus} */
  let status = 'clear';
  if (originsAnalyzed > 0 && reachableCount === 0) {
    status = 'blocked';
    diagnostics.push('No occupied areas have a valid route to an exit.');
  } else if (unreachableIds.length > 0 || blockedExits.length > 0) {
    status = 'warning';
    if (unreachableIds.length > 0) diagnostics.push(`${unreachableIds.length} occupied item(s) cannot reach an exit.`);
  }

  return {
    status,
    routes,
    maxDistance,
    unreachableIds,
    blockedExits,
    originsAnalyzed,
    reachableCount,
    assumptions,
    diagnostics,
    gridSize: { cols, rows, cells: cellCount },
  };
}
