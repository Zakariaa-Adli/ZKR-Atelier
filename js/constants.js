// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// Shared presentation and costing constants.
//
// These values were duplicated in the analytics cost breakdown, the HTML/PDF
// report, the egress overlay in app.js, the measurement tool and the spatial
// overlay. Keeping one copy makes the palette and the fee-inclusive totals
// impossible to drift apart.
// @ts-check

/** @typedef {import('./context-types.js').Severity} Severity */

// Fee rates applied to a floor's furniture subtotal. They are display/summary
// heuristics for concept-stage budgeting, not accounting rules.
export const DELIVERY_RATE = 0.12;
export const CONTINGENCY_RATE = 0.08;

/** Three.js material colours (0xRRGGBB). @type {Readonly<Record<Severity, number>>} */
export const SEVERITY_COLOR = Object.freeze({
  ok: 0x4C8B5A,
  warning: 0xD6A94A,
  critical: 0xC43A3A,
  collision: 0xC43A3A,
});

/** CSS colours for the HTML report. @type {Readonly<Record<Severity, string>>} */
export const SEVERITY_HEX = Object.freeze({
  ok: '#4C8B5A',
  warning: '#D6A94A',
  critical: '#C43A3A',
  collision: '#C43A3A',
});

/** PDF fill colours. @type {Readonly<Record<Severity, [number, number, number]>>} */
export const SEVERITY_RGB = Object.freeze({
  ok: [76, 139, 90],
  warning: [214, 169, 74],
  critical: [196, 58, 58],
  collision: [196, 58, 58],
});
