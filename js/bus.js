// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// Minimal event bus so the new workspace modules (inspector, overlay, modes,
// command palette, cost delta, report) can react to what app.js does without
// app.js importing any of them. app.js emits; modules subscribe.
// @ts-check
//
// Events:
//   'baseline'    — reset the cost baseline (no payload)
//   'layout'      — placed items / analysis / egress changed (after updateStats)
//   'selection'   — the selected placed item changed (payload: { item|null })
//   'itemchange'  — the selected item moved/rotated (payload: { item })
//   'scale'       — interior/city/district/street view changed (payload: { scale })
//   'mode'        — working mode changed (payload: { mode, previous })
//   'measure'     — measurements list/tool state changed (payload: {})
//   'issue'       — spatial issue selection changed (payload: { key })
//   'issue-focus' — focus an existing issue record (payload: { rec })
//   'overlay'     — compliance overlay toggled (payload: { on })

/** @typedef {{ id: string | number, type: string, name?: string, seats?: number, price?: number, position?: { x: number, z: number }, rotation?: number }} BusItem */
/** @typedef {{ aId?: string | number, bId?: string | number, id?: string | number, wall?: string, clearance?: number, severity?: string }} IssueRecord */
/** @typedef {{
 *   baseline: undefined,
 *   layout: { analysis?: unknown, total?: number, seats?: number, egress?: unknown, source?: string },
 *   selection: { item: BusItem | null },
 *   itemchange: { item: BusItem },
 *   scale: { scale: string },
 *   mode: { mode: string, previous: string },
 *   measure: Record<string, never>,
 *   issue: { key: string | null },
 *   'issue-focus': { rec: IssueRecord },
 *   overlay: { on: boolean }
 * }} BusEventMap */
/** @typedef {keyof BusEventMap} EventName */

/** @type {Map<EventName, Set<(detail: unknown) => void>>} */
const listeners = new Map();
export const bus = {
  /**
   * @template {EventName} K
   * @param {K} name
   * @param {(detail: BusEventMap[K]) => void} fn
   * @returns {() => void}
   */
  on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(/** @type {(detail: unknown) => void} */ (fn));
    return () => listeners.get(name)?.delete(/** @type {(detail: unknown) => void} */ (fn));
  },
  /**
   * @template {EventName} K
   * @param {K} name
   * @param {BusEventMap[K]} [detail]
   * @returns {void}
   */
  emit(name, detail) {
    listeners.get(name)?.forEach(fn => {
      try { fn(/** @type {unknown} */ (detail)); } catch (e) { console.error(`ZKR bus handler for "${name}" failed`, e); }
    });
  },
};
