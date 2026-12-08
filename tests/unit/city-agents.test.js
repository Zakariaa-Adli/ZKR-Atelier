import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUTES, AGENT_COUNTS, HERO_ATELIER, HERO_CANOPY, NEIGHBORHOOD_BLOCK, CENTRAL_PARK,
  ATELIER_PARCEL, ATELIER_WALK, ATELIER_BUILDING, VEHICLE_DIMS,
  CITY_ROADS, PRIMARY_ARTERIAL_ROADS, ATELIER_BYPASS_ROADS, ATELIER_JUNCTIONS,
  routePointAt, pointInParcel, pointInHeroAtelier, segmentIntersectsBox, routeIntersectsParcel,
  routeIntersectsAtelierWithFootprint, roadsIntersectProtectedZone, vehicleRouteOnRoads,
  segmentFootprintExtents, initialPhase, agentSpeed, agentSpeedAt, MOTION_AMPLITUDE,
} from '../../js/city-agents.js';

test('routes are derived from real city geometry and never touch the Atelier parcel', () => {
  assert.equal(ROUTES.length, 9);
  assert.equal(ROUTES.filter(r => r.kind === 'vehicle').length, 6);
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
  assert.equal(pointInHeroAtelier(0, 0), true);
  assert.equal(pointInHeroAtelier(HERO_CANOPY.x, HERO_CANOPY.z), true);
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
  assert.equal(vehicles.length, 6);
  for (const r of vehicles) {
    assert.equal(routeIntersectsAtelierWithFootprint(r, 0.5), false,
      `${r.id} with a 2.6x1.1 vehicle footprint must clear both Ateliers by 0.5 m`);
  }
  const bypass = vehicles.find(r => r.id === 'canal-quarter-bypass');
  assert.ok(bypass, 'a vehicle route must serve the redesigned bypass');
  for (const r of vehicles) assert.equal(vehicleRouteOnRoads(r), true, `${r.id} must stay on rendered roads`);
  assert.equal(roadsIntersectProtectedZone(), false, 'no rendered road may cross either Atelier, canopy, or central park');
  assert.equal(PRIMARY_ARTERIAL_ROADS.length, 4, 'central arterials must be split into 4 spurs');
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
  const boxes = [HERO_ATELIER, HERO_CANOPY, CENTRAL_PARK, ATELIER_BUILDING, ATELIER_PARCEL, ATELIER_WALK];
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

test('arterial spurs clear neighborhood, houses, and park; pedestrian paths stay off roads; old crossing geometry fails', () => {
  const edgeDist = (a, b) => {
    const dx = Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2);
    const dz = Math.max(0, Math.abs(a.z - b.z) - (a.depth + b.depth) / 2);
    return Math.hypot(dx, dz);
  };
  for (const road of PRIMARY_ARTERIAL_ROADS) {
    assert.ok(edgeDist(road, HERO_ATELIER) >= 16, `${road.id} must stay well clear of Hero Atelier`);
    assert.ok(edgeDist(road, NEIGHBORHOOD_BLOCK) >= 2, `${road.id} must clear 46x38 neighborhood block`);
    assert.ok(edgeDist(road, CENTRAL_PARK) >= 1, `${road.id} must clear central park`);
  }

  // Swept corner envelope (half-diagonal ~1.412 m) must clear Hero Atelier + canopy + neighboring buildings.
  const sweptRadius = Math.hypot(VEHICLE_DIMS.width / 2, VEHICLE_DIMS.length / 2);
  const protectedBuildings = [
    HERO_ATELIER, HERO_CANOPY, CENTRAL_PARK,
    { x: -14.5, z: -9, width: 5.4, depth: 5.0 },
    { x: -14.5, z: -2.5, width: 4.8, depth: 4.6 },
    { x: -14.5, z: 3.5, width: 5.2, depth: 3.6 },
    { x: -19.5, z: -5.5, width: 6.0, depth: 6.4 },
    { x: -19.8, z: 2.5, width: 4.4, depth: 4.0 },
    { x: -2, z: -15.5, width: 5.0, depth: 4.6 },
    { x: 5, z: -15.5, width: 4.4, depth: 4.0 },
  ];
  for (const r of ROUTES.filter(x => x.kind === 'vehicle')) {
    for (const s of r.segs) {
      for (const b of protectedBuildings) {
        assert.equal(
          segmentIntersectsBox(s.ax, s.az, s.ax + s.dx, s.az + s.dz, b, sweptRadius + 0.5),
          false,
          `${r.id} swept turning envelope must clear ${JSON.stringify(b)}`
        );
      }
    }
  }

  // Pedestrian routes must never cross any vehicle road surface.
  for (const r of ROUTES.filter(x => x.kind === 'pedestrian')) {
    for (const s of r.segs) {
      for (const road of CITY_ROADS) {
        assert.equal(
          segmentIntersectsBox(s.ax, s.az, s.ax + s.dx, s.az + s.dz, road, 0),
          false,
          `pedestrian ${r.id} must not cross road ${road.id}`
        );
      }
    }
  }

  // Non-vacuous check: prove old (0, 0) crossing roads and routes fail these guards.
  const oldCrossingRoads = [
    { id: 'primary-vertical', x: 0, z: 0, width: 14, depth: 148 },
    { id: 'primary-horizontal', x: 0, z: 0, width: 148, depth: 14 },
  ];
  assert.equal(roadsIntersectProtectedZone(oldCrossingRoads, 0.5), true, 'old crossing roads must fail guard');
  const oldVerticalRoute = {
    segs: [{ ax: -2.4, az: -60, dx: 0, dz: 120 }],
  };
  assert.equal(routeIntersectsAtelierWithFootprint(oldVerticalRoute, 0.5), true, 'old vertical route must fail guard');
});

test('bypass road network is connected via junctions and vehicle routes stay continuous and on-road', () => {
  // Verify all 5 bypass roads + 4 junction pads form one connected road component.
  const bypassNetwork = [...ATELIER_BYPASS_ROADS, ...ATELIER_JUNCTIONS];
  const touches = (a, b) =>
    Math.abs(a.x - b.x) <= (a.width + b.width) / 2 + 1e-9
    && Math.abs(a.z - b.z) <= (a.depth + b.depth) / 2 + 1e-9;
  const visited = new Set([bypassNetwork[0].id]);
  const queue = [bypassNetwork[0]];
  while (queue.length) {
    const cur = queue.shift();
    for (const nxt of bypassNetwork) {
      if (!visited.has(nxt.id) && touches(cur, nxt)) {
        visited.add(nxt.id);
        queue.push(nxt);
      }
    }
  }
  assert.equal(visited.size, bypassNetwork.length, 'all bypass segments and junction pads must form one connected component');

  // Verify every vehicle route is closed (final-to-first segment) and stays on rendered roads across 200 samples.
  const out = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const r of ROUTES.filter(x => x.kind === 'vehicle')) {
    assert.ok(r.segs.length >= 4, `${r.id} must be a closed loop`);
    const last = r.segs[r.segs.length - 1];
    assert.ok(Math.abs((last.ax + last.dx) - r.points[0][0]) < 1e-9);
    assert.ok(Math.abs((last.az + last.dz) - r.points[0][1]) < 1e-9);
    assert.ok(r.segs.every(s => s.length >= 0.5), `${r.id} must not have zero/micro-jump segments`);

    for (let i = 0; i < 200; i++) {
      routePointAt(r, i / 200, out);
      const onRoad = CITY_ROADS.some(road =>
        Math.abs(out.x - road.x) <= road.width / 2
        && Math.abs(out.z - road.z) <= road.depth / 2
      );
      assert.equal(onRoad, true, `${r.id} sample ${i} must stay on a rendered road`);
    }
  }

  // Negative control: a route jumping across the (0, 0) gap between primary-north and primary-south must fail.
  const disconnectedJump = {
    segs: [{ ax: -2.4, az: -23, dx: 0, dz: 56 }],
  };
  assert.equal(vehicleRouteOnRoads(disconnectedJump), false, 'disconnected jump across (0, 0) must fail on-road check');
});
