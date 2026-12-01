import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLayout, boundaryGaps, classifyClearance, footprintOf } from '../../js/spatial-analysis.js';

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
