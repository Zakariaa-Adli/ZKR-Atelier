import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DELIVERY_RATE, CONTINGENCY_RATE, SEVERITY_COLOR, SEVERITY_HEX, SEVERITY_RGB } from '../../js/constants.js';

const SEVERITIES = ['ok', 'warning', 'critical', 'collision'];

test('cost rates keep the documented concept-stage values', () => {
  assert.equal(DELIVERY_RATE, 0.12);
  assert.equal(CONTINGENCY_RATE, 0.08);
});

test('severity palettes cover every severity and stay frozen', () => {
  for (const palette of [SEVERITY_COLOR, SEVERITY_HEX, SEVERITY_RGB]) {
    assert.deepEqual(Object.keys(palette).sort(), [...SEVERITIES].sort());
    assert.ok(Object.isFrozen(palette));
  }
});

test('numeric, hex and RGB severity colours describe the same colour', () => {
  for (const severity of SEVERITIES) {
    const hex = SEVERITY_HEX[severity];
    assert.match(hex, /^#[0-9A-F]{6}$/);
    assert.equal(SEVERITY_COLOR[severity], Number.parseInt(hex.slice(1), 16));
    assert.deepEqual(SEVERITY_RGB[severity], [
      Number.parseInt(hex.slice(1, 3), 16),
      Number.parseInt(hex.slice(3, 5), 16),
      Number.parseInt(hex.slice(5, 7), 16),
    ]);
  }
});
