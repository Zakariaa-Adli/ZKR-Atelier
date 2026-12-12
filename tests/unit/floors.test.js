// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FLOORS, activeFloorIndex, activeFloorItems, floorOf } from '../../js/floors.js';

test('floorOf reads legacy items as the single floor and keeps integers intact', () => {
  assert.equal(floorOf(null), 0);
  assert.equal(floorOf({}), 0);
  assert.equal(floorOf({ floor: 2 }), 2);
  assert.equal(floorOf({ floor: -1 }), -1, 'the helper does not clamp; validation does');
  assert.equal(floorOf({ floor: 1.5 }), 0);
  assert.equal(floorOf({ floor: '2' }), 0);
});

test('activeFloorIndex defaults to ground and only accepts integers', () => {
  assert.equal(activeFloorIndex(null), 0);
  assert.equal(activeFloorIndex({}), 0);
  assert.equal(activeFloorIndex({ activeFloor: 3 }), 3);
  assert.equal(activeFloorIndex({ activeFloor: 2.5 }), 0);
  assert.equal(activeFloorIndex({ activeFloor: '1' }), 0);
});

test('activeFloorItems scopes a project to the active floor without mutating it', () => {
  const items = [
    { id: 'a', floor: 0 },
    { id: 'b', floor: 1 },
    { id: 'legacy' },
    { id: 'c', floor: 1 },
  ];
  const state = { placedItems: items, activeFloor: 1 };
  assert.deepEqual(activeFloorItems(state).map(i => i.id), ['b', 'c']);
  assert.equal(items.length, 4, 'source array is left untouched');
  assert.deepEqual(activeFloorItems({ placedItems: items }).map(i => i.id), ['a', 'legacy']);
  assert.deepEqual(activeFloorItems({}), []);
  assert.deepEqual(activeFloorItems(null), []);
});

test('MAX_FLOORS is a small positive bound shared by validation and the UI', () => {
  assert.ok(Number.isInteger(MAX_FLOORS));
  assert.ok(MAX_FLOORS >= 2 && MAX_FLOORS <= 8);
});
