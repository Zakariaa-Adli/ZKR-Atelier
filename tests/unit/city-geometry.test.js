import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inBox, segmentIntersectsBox, boxesOverlap,
  footprintExtents, segmentIntersectsFootprintBox, routePointAt,
} from '../../js/city-geometry.js';

const box = Object.freeze({ x: 0, z: 0, width: 10, depth: 6 });
const dims = Object.freeze({ width: 1.1, length: 2.6 });

test('inBox is inclusive on every edge and expands by margin', () => {
  assert.equal(inBox(0, 0, box), true);
  assert.equal(inBox(5, 3, box), true, 'exact max edges are inside');
  assert.equal(inBox(-5, -3, box), true, 'exact min edges are inside');
  assert.equal(inBox(5.001, 0, box), false);
  assert.equal(inBox(0, 3.001, box), false);
  assert.equal(inBox(5.2, 0, box, 0.25), true);
  assert.equal(inBox(0, -3.2, box, 0.25), true);
  assert.equal(inBox(0, -3.3, box, 0.25), false);
});

test('segmentIntersectsBox is exact for crossings, contact, corners and degenerate segments', () => {
  assert.equal(segmentIntersectsBox(-8, 0, 8, 0, box), true);
  assert.equal(segmentIntersectsBox(-8, 3, 8, 3, box), true, 'exact top boundary contact');
  assert.equal(segmentIntersectsBox(-8, 3.00001, 8, 3.00001, box), false, 'just outside');
  assert.equal(segmentIntersectsBox(-8, 3.2, 8, 3.2, box, 0.25), true, 'margin violation');
  assert.equal(segmentIntersectsBox(4.9, 2.9, 5.1, 3.1, box), true, 'short corner chord');
  assert.equal(segmentIntersectsBox(-8, 8, 8, 8, box), false, 'parallel outside');
  assert.equal(segmentIntersectsBox(0, 0, 0, 0, box), true, 'zero-length inside');
  assert.equal(segmentIntersectsBox(20, 20, 20, 20, box), false, 'zero-length outside');
  assert.equal(segmentIntersectsBox(4, 0, 5, 0, box), true, 'endpoint touching boundary');
  assert.equal(segmentIntersectsBox(5.001, 0, 6, 0, box), false, 'segment entirely outside');
});

test('boxesOverlap uses inclusive AABB contact with margin', () => {
  const other = { x: 8, z: 0, width: 6, depth: 6 };
  assert.equal(boxesOverlap(box, other), true, 'touching at x=5');
  assert.equal(boxesOverlap(box, { ...other, x: 8.1 }), false);
  assert.equal(boxesOverlap(box, { ...other, x: 8.1 }, 0.2), true);
  assert.equal(boxesOverlap(box, { x: 0, z: 7, width: 2, depth: 2 }), false);
});

test('footprintExtents derives axis extents from direction and explicit dimensions', () => {
  const horizontal = footprintExtents(1, 0, dims);
  assert.ok(Math.abs(horizontal.halfX - dims.length / 2) < 1e-12);
  assert.ok(Math.abs(horizontal.halfZ - dims.width / 2) < 1e-12);
  const vertical = footprintExtents(0, 1, dims);
  assert.ok(Math.abs(vertical.halfX - dims.width / 2) < 1e-12);
  assert.ok(Math.abs(vertical.halfZ - dims.length / 2) < 1e-12);
  const diagonal = footprintExtents(1, 1, dims);
  const expected = (dims.length + dims.width) / (2 * Math.SQRT2);
  assert.ok(Math.abs(diagonal.halfX - expected) < 1e-12);
  assert.ok(Math.abs(diagonal.halfZ - expected) < 1e-12);
  const degenerate = footprintExtents(0, 0, dims);
  assert.ok(Number.isFinite(degenerate.halfX) && Number.isFinite(degenerate.halfZ));
  assert.deepEqual(footprintExtents(1, 0, { width: 2, length: 4 }).halfX, 2);
});

test('segmentIntersectsFootprintBox expands the box using vehicle extents and margin', () => {
  assert.equal(segmentIntersectsFootprintBox(-8, 3.5, 8, 3.5, box, 0, dims), true, 'car footprint reaches the box edge');
  assert.equal(segmentIntersectsFootprintBox(-8, 3.7, 8, 3.7, box, 0, dims), false, 'just clear of footprint');
  assert.equal(segmentIntersectsFootprintBox(-8, 3.7, 8, 3.7, box, 0.4, dims), true, 'margin closes the gap');
  assert.equal(segmentIntersectsFootprintBox(-8, 0, 8, 0, box, 0, { width: 2, length: 2 }), true);
});

const makeRoute = () => {
  const points = [[0, 0], [4, 0], [4, 3], [0, 3]];
  const segs = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    const dx = q[0] - p[0], dz = q[1] - p[1];
    const length = Math.hypot(dx, dz);
    return { ax: p[0], az: p[1], dx, dz, length, inv: 1 / length, start: i * length };
  });
  segs[1].start = 4; segs[2].start = 7; segs[3].start = 10;
  return { segs, length: 14 };
};

test('routePointAt is deterministic, wraps phases, handles invalid input and writes to out', () => {
  const r = makeRoute();
  const out = { x: 0, z: 0, dx: 0, dz: 0 };
  assert.equal(routePointAt(r, 0.25, out), out, 'must reuse the provided output object');
  const first = { ...out };
  routePointAt(r, 0.25, out);
  assert.deepEqual({ ...out }, first);
  routePointAt(r, 1.25, out);
  assert.ok(Math.abs(out.x - first.x) < 1e-12 && Math.abs(out.z - first.z) < 1e-12);
  routePointAt(r, -0.75, out);
  assert.deepEqual({ ...out }, first, 'negative phase wraps to the same point');
  for (const bad of [Number.NaN, Infinity, -Infinity]) {
    routePointAt(r, bad, out);
    assert.ok(Number.isFinite(out.x) && Number.isFinite(out.z));
    assert.ok(Math.abs(Math.hypot(out.dx, out.dz) - 1) < 1e-12, 'direction stays normalized');
  }
  const zero = { segs: [{ ax: 2, az: 3, dx: 0, dz: 0, length: 0, inv: 0, start: 0 }], length: 0 };
  routePointAt(zero, 0.5, out);
  assert.deepEqual({ ...out }, { x: 2, z: 3, dx: 0, dz: 0 });
});
