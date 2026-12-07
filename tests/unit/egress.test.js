import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeEgress, defaultRoomExits } from '../../js/egress.js';

const ROOM = { width: 12, depth: 10 };
const EXITS = defaultRoomExits(ROOM);

const seat = (id, x, z, rotation = 0, w = 0.45, d = 0.45) => ({
  id, type: 'chair', seats: 1, position: { x, z }, rotation, dims: { w, d, cx: 0, cz: 0 },
});
const table = (id, x, z, rotation = 0, w = 1.6, d = 0.85) => ({
  id, type: 'rect_table', seats: 0, position: { x, z }, rotation, dims: { w, d, cx: 0, cz: 0 },
});
const round = (id, x, z, r = 0.55) => ({
  id, type: 'round_table', seats: 0, position: { x, z }, rotation: 0, dims: { w: r * 2, d: r * 2, cx: 0, cz: 0 },
});
const part = (id, x, z, rotation = 0, w = 2.0, d = 0.2) => ({
  id, type: 'partition', seats: 0, position: { x, z }, rotation, dims: { w, d, cx: 0, cz: 0 },
});

function polylineLength(pts) {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  }
  return len;
}

test('empty room with one valid exit produces clear measured routes', () => {
  const res = analyzeEgress([], ROOM, EXITS);
  assert.equal(res.status, 'clear');
  assert.ok(res.routes.length >= 1);
  assert.equal(res.unreachableIds.length, 0);
  assert.equal(res.blockedExits.length, 0);
  assert.ok(res.maxDistance > 8 && res.maxDistance < 16, `expected realistic NW-to-east distance, got ${res.maxDistance}`);
  for (const rt of res.routes) {
    assert.ok(Math.abs(rt.distance - polylineLength(rt.points)) < 1e-6);
  }
});

test('empty room with multiple exits routes to the closest exit', () => {
  const twoExits = [
    { id: 'east', wall: 'east', x: 6, z: 4, width: 1.2 },
    { id: 'south-west', wall: 'south', x: -4.5, z: 5, width: 1.2 },
  ];
  const res = analyzeEgress([seat('s1', -4.5, 3.5)], ROOM, twoExits);
  assert.equal(res.status, 'clear');
  assert.equal(res.routes[0].exitId, 'south-west');
  assert.ok(res.routes[0].distance < 3.0);
});

test('single furniture obstacle forces detour longer than straight line', () => {
  const items = [
    seat('s1', -4.0, 4.0),
    part('wall1', 1.0, 3.8, Math.PI / 2, 3.2, 0.2),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'clear');
  const straight = Math.hypot(6.0 - (-4.0), 4.0 - 4.0);
  assert.ok(res.routes[0].distance > straight + 0.3, `detour (${res.routes[0].distance}) must exceed straight line (${straight})`);
});

test('multiple obstacles select the shortest open corridor', () => {
  const items = [
    seat('s1', -3.0, 0.0),
    table('t1', 0.5, 1.5, Math.PI / 2, 2.4, 0.9),
    table('t2', 0.5, -1.8, Math.PI / 2, 2.4, 0.9),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'clear');
  assert.equal(res.routes.length, 1);
  assert.ok(res.routes[0].distance > 8.5);
});

test('rotated rectangular furniture is respected in obstacle inflation', () => {
  const items = [
    seat('s1', -2.0, 2.0),
    part('p1', 1.5, 2.5, Math.PI / 4, 2.8, 0.25),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'clear');
  // Verify no smoothed segment endpoint sits inside the rotated obstacle's inflated zone.
  for (const pt of res.routes[0].points.slice(0, -1)) {
    const dx = pt.x - 1.5, dz = pt.z - 2.5;
    const lx = dx * Math.cos(-Math.PI / 4) + dz * Math.sin(-Math.PI / 4);
    const lz = -dx * Math.sin(-Math.PI / 4) + dz * Math.cos(-Math.PI / 4);
    const insideInflated = Math.abs(lx) < 1.4 + 0.40 && Math.abs(lz) < 0.125 + 0.40;
    assert.equal(insideInflated, false, `route point (${pt.x}, ${pt.z}) crossed rotated inflated obstacle`);
  }
});

test('circular footprints are treated as obstacles while non-floor types are ignored', () => {
  const items = [
    seat('s1', -3.0, 4.0),
    round('r1', 1.0, 4.0, 0.8),
    { id: 'rug1', type: 'rug', seats: 0, position: { x: 3.0, z: 4.0 }, rotation: 0, dims: { w: 3, d: 3, cx: 0, cz: 0 } },
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'clear');
  assert.ok(res.routes[0].distance > 9.0);
});

test('overlapping obstacles do not corrupt the occupancy grid', () => {
  const items = [
    seat('s1', -3.5, 0),
    table('t1', 0, 0, 0, 2.0, 1.0),
    table('t2', 0.4, 0.2, 0.3, 2.0, 1.0),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'clear');
  assert.equal(res.unreachableIds.length, 0);
});

test('narrow passage below configured clearance blocks route while wider passage allows it', () => {
  // Gap between north wall (z=-5) and partition top, and between partition bottom and south wall (z=5):
  // Place two partitions leaving a 0.70 m gap at z=0 (below 0.90 m minPassageWidth).
  const narrowItems = [
    seat('s1', -3.0, 0.0),
    part('pTop', 0.0, -2.5, Math.PI / 2, 4.3, 0.2),   // z from -4.65 to -0.35
    part('pBot', 0.0, 2.5, Math.PI / 2, 4.3, 0.2),    // z from +0.35 to +4.65 -> 0.70 m gap
  ];
  const narrowRes = analyzeEgress(narrowItems, ROOM, EXITS);
  assert.equal(narrowRes.status, 'blocked');
  assert.deepEqual(narrowRes.unreachableIds, ['s1']);

  // Widen gap to 1.20 m (> 0.90 m) -> route succeeds.
  const wideItems = [
    seat('s1', -3.0, 0.0),
    part('pTop', 0.0, -2.75, Math.PI / 2, 4.3, 0.2),  // z ends at -0.60
    part('pBot', 0.0, 2.75, Math.PI / 2, 4.3, 0.2),   // z starts at +0.60 -> 1.20 m gap
  ];
  const wideRes = analyzeEgress(wideItems, ROOM, EXITS);
  assert.equal(wideRes.status, 'clear');
  assert.equal(wideRes.unreachableIds.length, 0);
});

test('blocked exit is detected and reported as blocked', () => {
  const items = [
    seat('s1', -2.0, 0.0),
    table('blocker', 5.4, 4.0, Math.PI / 2, 1.8, 0.8),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'blocked');
  assert.deepEqual(res.blockedExits, ['main-east']);
  assert.equal(res.routes.length, 0);
});

test('multiple exits where one is blocked yields warning and routes to open exit', () => {
  const twoExits = [
    { id: 'main-east', wall: 'east', x: 6, z: 4, width: 1.2 },
    { id: 'north-east', wall: 'east', x: 6, z: -1, width: 1.2 },
  ];
  const items = [
    seat('s1', -2.0, 2.0),
    table('blocker', 5.4, 4.0, Math.PI / 2, 1.8, 0.8),
  ];
  const res = analyzeEgress(items, ROOM, twoExits);
  assert.equal(res.status, 'warning');
  assert.deepEqual(res.blockedExits, ['main-east']);
  assert.equal(res.routes[0].exitId, 'north-east');
});

test('unreachable occupied area is flagged with warning when other areas are reachable', () => {
  // Enclose seat s2 in a box in the NW corner while s1 is in the open room.
  const items = [
    seat('s1', 2.0, 2.0),
    seat('s2', -4.8, -3.8),
    part('pE', -3.5, -3.8, Math.PI / 2, 2.6, 0.2),
    part('pS', -4.7, -2.5, 0, 2.6, 0.2),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'warning');
  assert.deepEqual(res.unreachableIds, ['s2']);
  assert.equal(res.reachableCount, 1);
});

test('invalid or missing exits and invalid room/furniture geometry fail safely', () => {
  const noExits = analyzeEgress([], ROOM, []);
  assert.equal(noExits.status, 'blocked');
  assert.ok(noExits.diagnostics.length > 0);

  const narrowExit = analyzeEgress([], ROOM, [{ id: 'tiny', wall: 'east', x: 6, z: 4, width: 0.5 }]);
  assert.equal(narrowExit.status, 'blocked');
  assert.deepEqual(narrowExit.blockedExits, ['tiny']);

  const badRoom = analyzeEgress([], { width: -5, depth: NaN }, EXITS);
  assert.equal(badRoom.status, 'blocked');
  assert.ok(badRoom.diagnostics.length > 0);

  const badItems = analyzeEgress([null, { id: 'bad', type: 'chair', position: { x: NaN, z: 0 } }, seat('ok', 0, 0)], ROOM, EXITS);
  assert.equal(badItems.status, 'clear');
  assert.ok(badItems.diagnostics.some(d => /malformed/i.test(d)));
});

test('room resizing adapts grid and measured distances', () => {
  const smallRoom = { width: 6, depth: 6 };
  const largeRoom = { width: 16, depth: 12 };
  const rSmall = analyzeEgress([seat('s1', -2, -2)], smallRoom);
  const rLarge = analyzeEgress([seat('s1', -7, -5)], largeRoom);
  assert.equal(rSmall.status, 'clear');
  assert.equal(rLarge.status, 'clear');
  assert.ok(rLarge.maxDistance > rSmall.maxDistance + 5);
  assert.equal(rSmall.gridSize.cells, 3600);
  assert.equal(rLarge.gridSize.cells, 19200);
});

test('deterministic output and input immutability', () => {
  const items = [seat('s1', -3, -2), table('t1', 0, 0, 0.5)];
  const snapshot = JSON.stringify(items);
  const a = analyzeEgress(items, ROOM, EXITS);
  const b = analyzeEgress(items, ROOM, EXITS);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(items), snapshot);
});

test('diagonal corner-cutting prevention and smoothing safety', () => {
  // Two obstacles touching diagonally at (0, 0) — a path must not squeeze between their corner.
  const items = [
    seat('s1', -2.0, 0.0),
    table('t1', 0.0, 2.4, Math.PI / 2, 4.8, 1.0),  // z from 0.0 to 4.8
    table('t2', 0.0, -2.4, Math.PI / 2, 4.8, 1.0), // z from -4.8 to 0.0
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'blocked');
  assert.deepEqual(res.unreachableIds, ['s1']);
});

test('obstacle-only room with all fallback corners cut off reports blocked (never clear)', () => {
  const items = [
    part('sealNorth', 0.0, 2.0, 0, 12.0, 0.3),
    part('sealSouthWest', 0.0, 3.5, Math.PI / 2, 3.5, 0.3),
  ];
  const res = analyzeEgress(items, ROOM, EXITS);
  assert.equal(res.status, 'blocked');
  assert.equal(res.reachableCount, 0);
  assert.equal(res.unreachableIds.length, 3);
});

test('occupied item behind a solid interior wall cannot jump across the wall to an exit', () => {
  const roomWithWall = {
    width: 12,
    depth: 10,
    walls: [
      { id: 'n', x1: -6, z1: -5, x2: 6, z2: -5 },
      { id: 'w', x1: -6, z1: -5, x2: -6, z2: 5 },
      { id: 'div', x1: -2, z1: -5, x2: -2, z2: 5 },
    ],
  };
  const res = analyzeEgress([seat('trapped', -2.6, 0)], roomWithWall, EXITS);
  assert.equal(res.status, 'blocked');
  assert.deepEqual(res.unreachableIds, ['trapped']);
});
