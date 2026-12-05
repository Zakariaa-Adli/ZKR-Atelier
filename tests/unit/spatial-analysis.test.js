import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLayout, boundaryGaps, classifyClearance, footprintOf, footprintExtents, snapToGrid, snapPlacement, GRID_SPACING, WALL_SNAP_THRESHOLD } from '../../js/spatial-analysis.js';

const ROOM = { width: 12, depth: 10 };
const item = (id, w, d, x = 0, z = 0, rotation = 0) => ({
  id, type: 'rect_table', position: { x, z }, rotation,
  dims: { w, d, cx: 0, cz: 0 }, footprintRadius: Math.max(w, d) / 2,
});

test('a single narrow wall gap is reported once with its severity', () => {
  // Half-width 5.775 m at x=0.3 → west gap 6 - 5.475 = 0.525 m;
  // the east side is past the wall and is treated as against-wall.
  const result = analyzeLayout([item('wide', 11.55, 1, 0.3, 0)], ROOM);
  assert.equal(result.walls.length, 1);
  assert.equal(result.walls[0].wall, 'west');
  assert.ok(Math.abs(result.walls[0].clearance - 0.525) < 1e-6);
  assert.equal(result.walls[0].severity, classifyClearance(0.525));
  assert.equal(result.counts[result.walls[0].severity], 1);
});

test('west and east slivers are both reported for one wide item', () => {
  const result = analyzeLayout([item('wide', 11.4, 1)], ROOM);
  const walls = result.walls.map(w => w.wall).sort();
  assert.deepEqual(walls, ['east', 'west']);
  assert.ok(result.walls.every(w => Math.abs(w.clearance - 0.3) < 1e-6));
  assert.equal(result.counts.critical, 2);
  assert.deepEqual(result.perItem.get('wide').wallIssues.map(w => w.wall).sort(), ['east', 'west']);
});

test('north and south slivers are both reported for one deep item', () => {
  const result = analyzeLayout([item('deep', 1, 9.4)], ROOM);
  const walls = result.walls.map(w => w.wall).sort();
  assert.deepEqual(walls, ['north', 'south']);
  assert.ok(result.walls.every(w => Math.abs(w.clearance - 0.3) < 1e-6));
});

test('a small centred item produces no wall issues and no duplicate records', () => {
  const result = analyzeLayout([item('small', 1, 1), item('small2', 1, 1, 2, 2)], ROOM);
  assert.equal(result.walls.length, 0);
  const keys = result.walls.map(w => `${w.id}:${w.wall}`);
  assert.equal(new Set(keys).size, keys.length);
});

test('rotated rectangular footprint is used for boundary gaps', () => {
  const rotated = item('rot', 3, 1, 0, 0, Math.PI / 2);
  const gaps = boundaryGaps(footprintOf(rotated), ROOM);
  const byWall = Object.fromEntries(gaps.map(g => [g.wall, g.gap]));
  // After a 90° rotation the 3 m side lies along Z, the 1 m side along X.
  assert.ok(Math.abs(byWall.west - 5.5) < 1e-6);
  assert.ok(Math.abs(byWall.east - 5.5) < 1e-6);
  assert.ok(Math.abs(byWall.north - 3.5) < 1e-6);
  assert.ok(Math.abs(byWall.south - 3.5) < 1e-6);
});

test('severity counts equal the sum of pair and wall records', () => {
  const result = analyzeLayout([item('wide', 11.4, 1), item('deep', 1, 9.4)], ROOM);
  const records = [...result.pairs, ...result.walls];
  for (const severity of ['collision', 'critical', 'warning']) {
    assert.equal(result.counts[severity], records.filter(r => r.severity === severity).length);
  }
});

test('grid snapping uses 0.25 m from the room centre and is idempotent', () => {
  assert.equal(GRID_SPACING, 0.25);
  assert.equal(WALL_SNAP_THRESHOLD, 0.5);
  assert.equal(snapToGrid(1), 1);
  assert.equal(snapToGrid(1.13), 1.25);
  assert.equal(snapToGrid(-1.13), -1.25);
  assert.equal(snapToGrid(-0.13), -0.25);
  assert.equal(snapToGrid(0.125), 0.25);
  assert.equal(snapToGrid(0.2499999), 0.25);
  assert.equal(snapToGrid(0.2500001), 0.25);
  const first = snapToGrid(3.37);
  assert.equal(snapToGrid(first), first, 'repeated snapping must not drift');
  assert.equal(snapToGrid(2.1, 0.25, 0.1), 2.1, 'custom origin is respected');
});

const place = (overrides) => snapPlacement({
  x: 0, z: 0, type: 'rect_table', dims: { w: 1, d: 0.8, cx: 0, cz: 0 }, rotation: 0, room: ROOM, ...overrides,
});

test('wall snapping aligns each room wall using real footprint extents', () => {
  assert.deepEqual(
    { x: place({ x: 1.13, z: -4.9 }).x, z: place({ x: 1.13, z: -4.9 }).z, wall: place({ x: 1.13, z: -4.9 }).wall },
    { x: 1.25, z: -4.6, wall: 'north' },
  );
  const south = place({ x: 1.13, z: 4.9 });
  assert.equal(south.z, 4.6);
  assert.equal(south.wall, 'south');
  const west = place({ x: -5.9, z: 2.13 });
  assert.equal(west.x, -5.5);
  assert.equal(west.z, 2.25);
  assert.equal(west.wall, 'west');
  const east = place({ x: 5.9, z: 2.13 });
  assert.equal(east.x, 5.5);
  assert.equal(east.wall, 'east');
});

test('wall snapping respects the threshold and resolves corners deterministically', () => {
  const far = place({ x: 0, z: -4 });
  assert.equal(far.kind, 'grid');
  assert.equal(far.z, -4);
  const nearThreshold = place({ x: 0, z: -4.55 }); // grid -4.5, distance 0.1 from -4.6
  assert.equal(nearThreshold.kind, 'wall');
  const corner = place({ dims: { w: 1, d: 1, cx: 0, cz: 0 }, x: -5.5, z: -4.5 }); // exactly tied west/north
  assert.equal(corner.wall, 'north', 'fixed wall order breaks ties deterministically');
  assert.equal(corner.x, -5.5);
  assert.equal(corner.z, -4.5);
});

test('rotated footprints and over-wide items are handled without magic offsets', () => {
  const rotatedDims = { w: 2, d: 0.5, cx: 0, cz: 0 };
  const extents = footprintExtents({ type: 'rect_table', dims: rotatedDims, rotation: Math.PI / 2 });
  assert.ok(Math.abs(extents.minZ + 1) < 1e-9);
  assert.ok(Math.abs(extents.maxZ - 1) < 1e-9);
  const rotated = place({ dims: rotatedDims, rotation: Math.PI / 2, x: 1.13, z: -4.2 });
  assert.equal(rotated.wall, 'north');
  assert.ok(Math.abs(rotated.z - (-ROOM.depth / 2 - extents.minZ)) < 1e-9);

  const tooWide = place({ dims: { w: 20, d: 1, cx: 0, cz: 0 }, x: 0, z: 0 });
  assert.equal(tooWide.kind, 'grid', 'an item too wide for a wall must not be forced into one');
});

test('snapping can be disabled per axis without changing the raw point', () => {
  const free = place({ x: 1.13, z: -4.9, grid: false, walls: false });
  assert.equal(free.x, 1.13);
  assert.equal(free.z, -4.9);
  assert.equal(free.kind, null);
  const gridOnly = place({ x: 1.13, z: -4.9, walls: false });
  assert.equal(gridOnly.x, 1.25);
  assert.equal(gridOnly.z, -5);
});
