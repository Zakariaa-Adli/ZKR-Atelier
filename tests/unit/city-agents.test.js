import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUTES, AGENT_COUNTS, ATELIER_PARCEL, ATELIER_WALK, ATELIER_BUILDING, VEHICLE_DIMS,
  CITY_ROADS, ATELIER_BYPASS_ROADS, ATELIER_JUNCTIONS,
  routePointAt, pointInParcel, segmentIntersectsBox, routeIntersectsParcel,
  routeIntersectsAtelierWithFootprint, roadsIntersectProtectedZone, vehicleRouteOnRoads,
  segmentFootprintExtents, initialPhase, agentSpeed, agentSpeedAt, MOTION_AMPLITUDE,
} from '../../js/city-agents.js';

test('routes are derived from real city geometry and never touch the Atelier parcel', () => {
  assert.equal(ROUTES.length, 7);
  assert.equal(ROUTES.filter(r => r.kind === 'vehicle').length, 4);
  assert.equal(ROUTES.filter(r => r.kind === 'pedestrian').length, 3);
  for (const r of ROUTES) {
    assert.ok(r.length > 0, `${r.id} has a length`);
    assert.equal(routeIntersectsParcel(r, 0.5), false, `${r.id} must avoid the parcel + walk with margin`);
  }
  // The parcel constants are the actual addAtelierParcel layout.
  assert.equal(ATELIER_PARCEL.x, -21.5);
  assert.equal(ATELIER_PARCEL.z, 35.2);
  assert.equal(ATELIER_WALK.z, 39.6);
  assert.equal(pointInParcel(ATELIER_PARCEL.x, ATELIER_PARCEL.z), true);
  assert.equal(pointInParcel(0, 0), false);
});

test('routePointAt is deterministic, closed and allocates no new data', () => {
  const out = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const r of ROUTES) {
    routePointAt(r, 0.25, out);
    const first = { ...out };
    routePointAt(r, 0.25, out);
    assert.deepEqual({ ...out }, first, 'same phase gives the same point');
    routePointAt(r, 1.25, out);
    assert.ok(Math.abs(out.x - first.x) < 1e-6 && Math.abs(out.z - first.z) < 1e-6, 'phase wraps continuously');
    assert.ok(Math.abs(Math.hypot(out.dx, out.dz) - 1) < 1e-6, 'direction is normalized');
    for (let p = 0; p < 1; p += 0.02) {
      routePointAt(r, p, out);
      assert.equal(pointInParcel(out.x, out.z, 0.5), false);
    }
  }
});

test('quality tiers scale agent counts and low disables both kinds', () => {
  assert.deepEqual(AGENT_COUNTS.low, { vehicles: 0, pedestrians: 0 });
  assert.ok(AGENT_COUNTS.medium.vehicles > 0 && AGENT_COUNTS.medium.pedestrians > 0);
  assert.ok(AGENT_COUNTS.high.vehicles > AGENT_COUNTS.medium.vehicles);
  assert.ok(AGENT_COUNTS.ultra.vehicles > AGENT_COUNTS.high.vehicles);
  assert.ok(AGENT_COUNTS.ultra.pedestrians > AGENT_COUNTS.high.pedestrians);
});

test('agent phases and speeds are deterministic and bounded', () => {
  const phases = Array.from({ length: 12 }, (_, i) => initialPhase(i, 12));
  assert.deepEqual(phases, Array.from({ length: 12 }, (_, i) => initialPhase(i, 12)));
  assert.ok(phases.every(p => p >= 0 && p < 1));
  assert.equal(new Set(phases).size, phases.length, 'phases must be distinct');
  const speeds = Array.from({ length: 12 }, (_, i) => agentSpeed(i, 'vehicle'));
  assert.ok(speeds.every(s => s > 0 && s < 0.05));
  assert.ok(agentSpeed(0, 'pedestrian') < agentSpeed(0, 'vehicle'));
});

test('subtle speed modulation is deterministic, bounded and never negative', () => {
  const base = agentSpeed(3, 'vehicle');
  const a = agentSpeedAt(base, 0.37, 12.5, 'vehicle');
  assert.equal(a, agentSpeedAt(base, 0.37, 12.5, 'vehicle'));
  assert.ok(a > base * (1 - MOTION_AMPLITUDE.vehicle) - 1e-9);
  assert.ok(a < base * (1 + MOTION_AMPLITUDE.vehicle) + 1e-9);
  const slow = agentSpeedAt(0.006, 0.2, 9, 'pedestrian');
  assert.ok(slow > 0);
  for (const bad of [Number.NaN, Infinity, undefined]) {
    assert.ok(Object.is(agentSpeedAt(bad, 0.2, 1), bad));
  }
  assert.equal(agentSpeedAt(base, Number.NaN, 1), base);
  assert.equal(agentSpeedAt(base, 0.2, Infinity), base);
});

test('segment/parcel intersection is exact for crossings, corners and boundaries', () => {
  const box = ATELIER_PARCEL; // x [-26.3,-16.7], z [31.3,39.1]
  assert.equal(segmentIntersectsBox(-30, 35, -18, 35, box), true, 'direct crossing');
  assert.equal(segmentIntersectsBox(-30, 31.3, -18, 31.3, box), true, 'exact boundary contact');
  assert.equal(segmentIntersectsBox(-30, 31.29, -18, 31.29, box), false, 'just outside boundary');
  assert.equal(segmentIntersectsBox(-30, 31.29, -18, 31.29, box, 0.02), true, 'margin violation');
  assert.equal(segmentIntersectsBox(-17.1, 39.0, -17.5, 39.3, box), true, 'short corner chord sampling would miss');
  assert.equal(segmentIntersectsBox(-25.9, 31.2, -25.7, 31.4, box), true, 'near-corner approach');
  assert.equal(segmentIntersectsBox(-30, 42, -18, 42, box), false, 'parallel outside');
  assert.equal(segmentIntersectsBox(-21.5, 35.2, -21.5, 35.2, box), true, 'zero-length inside');
  assert.equal(segmentIntersectsBox(-40, 50, -40, 50, box), false, 'zero-length outside');
  const fake = { segs: [{ ax: -17.1, az: 39.0, dx: -0.4, dz: 0.3 }] };
  assert.equal(routeIntersectsParcel(fake, 0), true, 'route helper must use the exact test');
});

test('routePointAt wraps negative/large phases and rejects invalid input', () => {
  const r = ROUTES[0], out = { x: 0, z: 0, dx: 0, dz: 0 };
  routePointAt(r, 0.37, out);
  const expected = { ...out };
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  routePointAt(r, -0.63, out);
  assert.ok(close(out.x, expected.x) && close(out.z, expected.z) && close(out.dx, expected.dx) && close(out.dz, expected.dz), 'phase -0.63 equals 0.37');
  routePointAt(r, 2.37, out);
  assert.ok(close(out.x, expected.x) && close(out.z, expected.z), 'large phase wraps');
  for (const bad of [Number.NaN, Infinity, -Infinity]) {
    routePointAt(r, bad, out);
    assert.ok(Number.isFinite(out.x) && Number.isFinite(out.z) && Number.isFinite(out.dx) && Number.isFinite(out.dz));
  }
});

test('pedestrian routes follow actual park paths and the west sidewalk', () => {
  const byId = Object.fromEntries(ROUTES.map(r => [r.id, r]));
  const horizontal = byId['park-path-horizontal'];
  assert.equal(horizontal.points.length, 2);
  assert.ok(horizontal.points.every(([x, z]) => z === 24 && x >= -7.9 && x <= -0.1));
  const vertical = byId['park-path-vertical'];
  assert.ok(vertical.points.every(([x, z]) => x === -4 && z >= 19.32 && z <= 28.68));
  const sidewalk = byId['neighbourhood-sidewalk'];
  assert.ok(sidewalk.points.every(([x, z]) => x === 7.4 && Math.abs(z) <= 19));
});

test('vehicle routes avoid the rendered Atelier building, parcel and walk with footprint + margin', () => {
  const vehicles = ROUTES.filter(r => r.kind === 'vehicle');
  assert.equal(vehicles.length, 4);
  for (const r of vehicles) {
    assert.equal(routeIntersectsAtelierWithFootprint(r, 0.5), false,
      `${r.id} with a 2.6x1.1 vehicle footprint must clear the Atelier by 0.5 m`);
  }
  const bypass = vehicles.find(r => r.id === 'canal-quarter-bypass');
  assert.ok(bypass, 'a vehicle route must serve the redesigned bypass');
  for (const r of vehicles) assert.equal(vehicleRouteOnRoads(r), true, `${r.id} must stay on rendered roads`);
  assert.equal(roadsIntersectProtectedZone(), false, 'no rendered road may cross the Atelier building or parcel');
  assert.equal(ATELIER_BYPASS_ROADS.length, 5);
  assert.equal(ATELIER_JUNCTIONS.length, 4, 'all four bypass corners must have a widened road junction');
  assert.ok(ATELIER_WALK.z >= 39 && ATELIER_WALK.z <= 41, 'walk must connect north-facing entrance to bypass');

  const horizontal = segmentFootprintExtents(1, 0);
  assert.ok(Math.abs(horizontal.halfX - VEHICLE_DIMS.length / 2) < 1e-9);
  assert.ok(Math.abs(horizontal.halfZ - VEHICLE_DIMS.width / 2) < 1e-9);
  const vertical = segmentFootprintExtents(0, 1);
  assert.ok(Math.abs(vertical.halfX - VEHICLE_DIMS.width / 2) < 1e-9);
  assert.ok(Math.abs(vertical.halfZ - VEHICLE_DIMS.length / 2) < 1e-9);
});

test('interpolated vehicle positions keep their footprint clear of the Atelier', () => {
  const out = { x: 0, z: 0, dx: 0, dz: 0 };
  const boxes = [ATELIER_BUILDING, ATELIER_PARCEL, ATELIER_WALK];
  for (const r of ROUTES.filter(x => x.kind === 'vehicle')) {
    for (let p = 0; p < 1; p += 0.01) {
      routePointAt(r, p, out);
      const e = segmentFootprintExtents(out.dx, out.dz);
      for (const box of boxes) {
        const expanded = {
          x: box.x, z: box.z,
          width: box.width + 2 * (e.halfX + 0.5),
          depth: box.depth + 2 * (e.halfZ + 0.5),
        };
        const inside = Math.abs(out.x - expanded.x) <= expanded.width / 2
          && Math.abs(out.z - expanded.z) <= expanded.depth / 2;
        assert.equal(inside, false, `${r.id} at phase ${p.toFixed(2)} must not overlap ${JSON.stringify(box)}`);
      }
    }
  }
});
