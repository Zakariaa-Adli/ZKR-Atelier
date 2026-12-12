// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// P4-3: floor helpers — the one place that defines what "the active floor"
// means. Pure module: no DOM, no Three.js, no app state imports, so project
// file validation, analytics, inspector, measure, report and app.js can all
// agree on the same rule without importing each other.
//
// Model: every placed item carries an integer `floor` (0-based). Projects
// start with one floor; `state.floorCount` is the number of floors and
// `state.activeFloor` is the index currently being edited. Legacy data that
// predates floors has neither field — both helpers below read that as
// floor 0 / one floor, so single-floor projects behave exactly as before.
// @ts-check

/** Highest number of floors a project may contain (keeps the model bounded). */
export const MAX_FLOORS = 4;

/**
 * Floor an item belongs to. Missing/non-integer `floor` means floor 0 —
 * the only floor that existed before P4-3.
 * @param {{ floor?: unknown } | null | undefined} item
 * @returns {number}
 */
export function floorOf(item) {
  return Number.isInteger(item?.floor) ? /** @type {number} */ (item.floor) : 0;
}

/**
 * Active floor index of a state-like object, clamped to a sane floor.
 * @param {{ activeFloor?: unknown } | null | undefined} state
 * @returns {number}
 */
export function activeFloorIndex(state) {
  return Number.isInteger(state?.activeFloor) ? /** @type {number} */ (state.activeFloor) : 0;
}

/**
 * The subset of `state.placedItems` that lives on the active floor.
 * Every layout/clearance/egress/capacity computation runs over this set so
 * furniture on other floors can never contaminate the current plan.
 * @param {{ placedItems?: any[], activeFloor?: unknown } | null | undefined} state
 * @returns {any[]}
 */
export function activeFloorItems(state) {
  const floor = activeFloorIndex(state);
  return (state?.placedItems || []).filter((item) => floorOf(item) === floor);
}
