// ZKR Atelier — portable project files.
// Pure module: no DOM, no Three.js, no app state. Defines the canonical JSON
// format, validation, migration structure and deterministic serialization.
// The app layer (js/app.js) is responsible for reconstructing the scene from a
// validated document; this module never touches live objects.
// @ts-check

import { DEFAULT_BRAND_COLOR } from './brand.js';
import { MAX_FLOORS } from './floors.js';

/** @typedef {{ x: number, z: number }} Point2 */
/** @typedef {{ width: number, depth: number, height: number }} RoomDims */
/** @typedef {{ id: string, type: string, x: number, z: number, rotation: number, floor?: number, dims?: { w: number, d: number } }} ProjectItem */
/** @typedef {{ a: Point2, b: Point2, floor?: number }} Measurement */
/** @typedef {{ name: string, template: string, brandColor: string, language: string, room: RoomDims, floorCount: number, settings: { fireSafety: boolean, cityTime: number, lightPreset: string, timeAuto: boolean } }} ProjectMeta */
/** @typedef {{ format: string, version: number, project: ProjectMeta, items: ProjectItem[], measurements: Measurement[] }} ProjectDocument */
/** @typedef {{ ok: true, version: number }} EnvelopeSuccess */
/** @typedef {{ ok: false, error: string }} ValidationFailure */
/** @typedef {{ ok: true, doc: ProjectDocument }} ValidationSuccess */
/** @typedef {ValidationSuccess | ValidationFailure} ValidationResult */
/** @typedef {{ room?: RoomDims, templates?: Record<string, unknown>, catalog?: Record<string, unknown>, languages?: Record<string, unknown>, lightPresets?: string[] }} ValidationOptions */
/** @typedef {(doc: ProjectDocument) => ProjectDocument} MigrationFn */
/** @typedef {{ project?: Partial<ProjectMeta>, items?: Array<{ id: string | number, type: string, x: number, z: number, rotation: number, floor?: number, dims?: { w: number, d: number } }>, measurements?: Measurement[] }} ProjectSnapshot */

export const FORMAT_ID = 'zkr-atelier-project';
export const CURRENT_SCHEMA_VERSION = 2;

export const LIMITS = Object.freeze({
  MAX_FILE_BYTES: 2 * 1024 * 1024,
  MAX_ITEMS: 500,
  MAX_MEASUREMENTS: 100,
  MAX_NAME_LENGTH: 120,
  MAX_ID_LENGTH: 80,
  MAX_ROTATION: 10000,
});

// Version N → migration to version N+1. Schema 1 is the pre-floor format
// (flat single-room item list); schema 2 adds project.floorCount and a
// per-item/per-measurement `floor`, so every v1 document migrates to the
// implicit single floor. To add schema version N+2:
//   1. bump CURRENT_SCHEMA_VERSION;
//   2. add a pure `N + 1: (doc) => ({ ...doc, version: N + 2, ... })` entry here;
//   3. add validation for the new shape in validateProjectDocument;
//   4. add migration + round-trip unit tests.
/** @type {Record<number, MigrationFn>} */
export const MIGRATIONS = Object.freeze({
  // v1 → v2: floors. Existing files describe exactly one floor, so the
  // migration only ever writes floorCount 1 / floor 0 — a v1 file and its
  // migrated form describe the identical scene.
  1: (doc) => ({
    ...doc,
    version: 2,
    project: { ...(doc.project || {}), floorCount: 1 },
    items: Array.isArray(doc.items) ? doc.items.map((item) => ({ ...item, floor: 0 })) : doc.items,
    measurements: Array.isArray(doc.measurements) ? doc.measurements.map((m) => ({ ...m, floor: 0 })) : doc.measurements,
  }),
});

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** @param {unknown} v @returns {v is number} */
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
/** @param {string} error @returns {ValidationFailure} */
const fail = (error) => ({ ok: false, error });
/** @param {ProjectDocument} doc @returns {ValidationSuccess} */
const pass = (doc) => ({ ok: true, doc });

/** @param {unknown} value @param {number} min @param {number} max @returns {value is number} */
function within(value, min, max) { return finite(value) && value >= min && value <= max; }

// Plain snapshot of the current project. Callers pass only primitive data;
// nothing from the live scene is serialized by reference.
/**
 * @param {ProjectSnapshot} snapshot
 * @returns {ProjectDocument}
 */
export function createProjectDocument(snapshot) {
  const project = snapshot.project || {};
  const items = Array.isArray(snapshot.items) ? snapshot.items : [];
  const measurements = Array.isArray(snapshot.measurements) ? snapshot.measurements : [];
  const floorCount = Number.isInteger(project.floorCount)
    ? Math.min(MAX_FLOORS, Math.max(1, /** @type {number} */ (project.floorCount)))
    : 1;
  return {
    format: FORMAT_ID,
    version: CURRENT_SCHEMA_VERSION,
    project: {
      name: String(project.name ?? 'Untitled Project').slice(0, LIMITS.MAX_NAME_LENGTH),
      template: String(project.template ?? ''),
      brandColor: String(project.brandColor ?? DEFAULT_BRAND_COLOR),
      language: String(project.language ?? 'en'),
      room: {
        width: project.room?.width,
        depth: project.room?.depth,
        height: project.room?.height,
      },
      floorCount,
      settings: {
        fireSafety: !!project.settings?.fireSafety,
        cityTime: project.settings?.cityTime,
        lightPreset: String(project.settings?.lightPreset ?? 'live'),
        timeAuto: !!project.settings?.timeAuto,
      },
    },
    items: items.map(it => ({
      id: String(it.id),
      type: String(it.type),
      x: it.x,
      z: it.z,
      rotation: it.rotation,
      // Missing/non-integer floor means the implicit single floor (0), which
      // is what every pre-floor snapshot and legacy session contains.
      floor: Number.isInteger(it.floor) ? Math.min(floorCount - 1, Math.max(0, /** @type {number} */ (it.floor))) : 0,
      // Informational only: reconstruction always uses the catalog's fixed
      // footprint, so an imported file cannot inject arbitrary geometry.
      dims: it.dims ? { w: it.dims.w, d: it.dims.d } : undefined,
    })),
    measurements: measurements.map(m => ({
      a: { x: m?.a?.x, z: m?.a?.z },
      b: { x: m?.b?.x, z: m?.b?.z },
      floor: Number.isInteger(m?.floor) ? Math.min(floorCount - 1, Math.max(0, /** @type {number} */ (m.floor))) : 0,
    })),
  };
}

/**
 * @param {ProjectDocument} doc
 * @returns {string}
 */
export function serializeProjectDocument(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

/**
 * @param {unknown} input
 * @returns {EnvelopeSuccess | ValidationFailure}
 */
function checkEnvelope(input) {
  if (!isObject(input)) return fail('Project file must contain a JSON object.');
  if (input.format !== FORMAT_ID) return fail('This is not a ZKR Atelier project file.');
  if (!Number.isInteger(input.version)) return fail('Project file is missing a valid schema version.');
  if (/** @type {number} */ (input.version) > CURRENT_SCHEMA_VERSION) {
    return fail(`This project was created by a newer version (schema ${input.version}); this app supports schema ${CURRENT_SCHEMA_VERSION}.`);
  }
  if (/** @type {number} */ (input.version) < 1) return fail(`Unsupported schema version ${input.version}.`);
  return { ok: true, version: /** @type {number} */ (input.version) };
}

// Validates and normalizes a CURRENT-version document. Unknown properties are
// dropped rather than trusted; the returned object is safe to re-serialize.
/**
 * @param {Record<string, unknown>} input
 * @param {ValidationOptions} [options]
 * @returns {ValidationResult}
 */
export function validateProjectDocument(input, options = {}) {
  const envelope = checkEnvelope(input);
  if (!envelope.ok) return /** @type {ValidationFailure} */ (envelope);
  if (envelope.version !== CURRENT_SCHEMA_VERSION) {
    return fail(`Expected schema ${CURRENT_SCHEMA_VERSION}, got ${envelope.version}.`);
  }
  const room = options.room || { width: 12, depth: 10, height: 3.4 };
  const templates = options.templates || {};
  const catalog = options.catalog || {};
  const languages = options.languages || { en: true };
  const lightPresets = options.lightPresets || ['live'];
  const p = input.project;
  if (!isObject(p)) return fail('Project metadata is missing.');
  if (typeof p.name !== 'string' || p.name.length > LIMITS.MAX_NAME_LENGTH) return fail('Project name is missing or too long.');
  if (typeof p.template !== 'string' || !Object.prototype.hasOwnProperty.call(templates, p.template)) return fail('Unknown scenario template.');
  if (typeof p.brandColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(p.brandColor)) return fail('Brand colour must be a #RRGGBB value.');
  if (typeof p.language !== 'string' || !Object.prototype.hasOwnProperty.call(languages, p.language)) return fail('Unsupported language.');
  if (!isObject(p.room) || !finite(p.room.width) || !finite(p.room.depth) || !finite(p.room.height)
    || Math.abs(p.room.width - room.width) > 1e-6
    || Math.abs(p.room.depth - room.depth) > 1e-6
    || Math.abs(p.room.height - room.height) > 1e-6) {
    return fail('Unsupported room dimensions.');
  }
  if (!Number.isInteger(p.floorCount)
    || /** @type {number} */ (p.floorCount) < 1
    || /** @type {number} */ (p.floorCount) > MAX_FLOORS) {
    return fail(`Project floor count must be between 1 and ${MAX_FLOORS}.`);
  }
  const floorCount = /** @type {number} */ (p.floorCount);
  const s = p.settings;
  if (!isObject(s) || typeof s.fireSafety !== 'boolean') return fail('Project settings are missing or invalid.');
  if (!within(s.cityTime, 0, 24)) return fail('Time of day must be between 0 and 24.');
  if (typeof s.lightPreset !== 'string' || !lightPresets.includes(s.lightPreset)) return fail('Unsupported lighting preset.');
  if (typeof s.timeAuto !== 'boolean') return fail('Time-auto setting must be true or false.');

  if (!Array.isArray(input.items)) return fail('Furniture list is missing.');
  if (input.items.length > LIMITS.MAX_ITEMS) return fail(`Too many furniture items (limit ${LIMITS.MAX_ITEMS}).`);
  const seen = new Set();
  const items = [];
  for (const raw of input.items) {
    if (!isObject(raw)) return fail('Each furniture record must be an object.');
    if (!Object.prototype.hasOwnProperty.call(catalog, raw.type)) return fail(`Unknown furniture type: ${String(raw.type)}.`);
    const id = raw.id;
    if ((typeof id !== 'string' && typeof id !== 'number') || String(id).length > LIMITS.MAX_ID_LENGTH) return fail('Invalid furniture id.');
    if (seen.has(String(id))) return fail(`Duplicate furniture id: ${String(id)}.`);
    seen.add(String(id));
    if (!within(raw.x, -room.width / 2, room.width / 2) || !within(raw.z, -room.depth / 2, room.depth / 2)) {
      return fail('Furniture position is outside the room.');
    }
    if (!finite(raw.rotation) || Math.abs(raw.rotation) > LIMITS.MAX_ROTATION) return fail('Invalid furniture rotation.');
    // `floor` is optional (every pre-floor file omits it → floor 0); when
    // present it must name a floor this document actually declares.
    const floor = raw.floor === undefined ? 0 : /** @type {number} */ (raw.floor);
    if (!Number.isInteger(floor) || floor < 0 || floor >= floorCount) return fail('Furniture item is on an unknown floor.');
    const dims = raw.dims === undefined ? undefined : {
      w: within(/** @type {{ w: number, d: number }} */ (raw.dims)?.w, 0, room.width * 2) ? /** @type {{ w: number, d: number }} */ (raw.dims).w : null,
      d: within(/** @type {{ w: number, d: number }} */ (raw.dims)?.d, 0, room.depth * 2) ? /** @type {{ w: number, d: number }} */ (raw.dims).d : null,
    };
    if (dims && (dims.w === null || dims.d === null)) return fail('Invalid furniture dimensions.');
    items.push({
      id: String(id), type: String(raw.type), x: raw.x, z: raw.z, rotation: raw.rotation, floor,
      ...(dims ? { dims } : {}),
    });
  }

  if (input.measurements !== undefined && !Array.isArray(input.measurements)) return fail('Measurements must be an array.');
  const rawMeasurements = /** @type {unknown[]} */ (input.measurements || []);
  if (rawMeasurements.length > LIMITS.MAX_MEASUREMENTS) return fail(`Too many measurements (limit ${LIMITS.MAX_MEASUREMENTS}).`);
  const measurements = rawMeasurements.map(m => {
    const floor = m && isObject(m) && m.floor !== undefined ? /** @type {number} */ (m.floor) : 0;
    if (!isObject(m) || !isObject(m.a) || !isObject(m.b)
      || !within(m.a.x, -room.width / 2, room.width / 2) || !within(m.a.z, -room.depth / 2, room.depth / 2)
      || !within(m.b.x, -room.width / 2, room.width / 2) || !within(m.b.z, -room.depth / 2, room.depth / 2)
      || !Number.isInteger(floor) || floor < 0 || floor >= floorCount) {
      return null;
    }
    return {
      a: { x: /** @type {number} */ (m.a.x), z: /** @type {number} */ (m.a.z) },
      b: { x: /** @type {number} */ (m.b.x), z: /** @type {number} */ (m.b.z) },
      floor: /** @type {number} */ (floor),
    };
  });
  if (measurements.includes(null)) return fail('Invalid measurement point.');

  return pass({
    format: FORMAT_ID,
    version: CURRENT_SCHEMA_VERSION,
    project: {
      name: p.name, template: p.template, brandColor: p.brandColor, language: p.language,
      room: { width: p.room.width, depth: p.room.depth, height: p.room.height },
      floorCount,
      settings: {
        fireSafety: s.fireSafety, cityTime: s.cityTime,
        lightPreset: s.lightPreset, timeAuto: s.timeAuto,
      },
    },
    items,
    measurements,
  });
}

// Deterministic migration chain, exported separately so failure handling can
// be unit-tested without inventing historical production formats.
/**
 * @param {ProjectDocument} doc
 * @param {Record<number, MigrationFn>} [migrations]
 * @param {number} [fromVersion]
 * @param {number} [toVersion]
 * @returns {ValidationResult}
 */
export function applyMigrationChain(doc, migrations = MIGRATIONS, fromVersion = doc?.version, toVersion = CURRENT_SCHEMA_VERSION) {
  let current = doc;
  for (let version = fromVersion; version < toVersion; version += 1) {
    const migrate = migrations[version];
    if (typeof migrate !== 'function') return fail(`Unsupported older schema version ${version}.`);
    let next;
    try { next = migrate(current); }
    catch (e) { return fail(`Migration from schema ${version} failed.`); }
    if (!isObject(next) || next.version !== version + 1) return fail(`Migration from schema ${version} produced an invalid document.`);
    current = next;
  }
  return { ok: true, doc: current };
}

// Applies deterministic migrations in sequence, then validates the result.
// `migrations` is injectable for tests; production uses the frozen MIGRATIONS.
/**
 * @param {unknown} input
 * @param {ValidationOptions} [options]
 * @param {Record<number, MigrationFn>} [migrations]
 * @returns {ValidationResult}
 */
export function migrateProjectDocument(input, options = {}, migrations = MIGRATIONS) {
  const envelope = checkEnvelope(input);
  if (!envelope.ok) return /** @type {ValidationFailure} */ (envelope);
  const chained = applyMigrationChain(/** @type {ProjectDocument} */ (input), migrations, envelope.version, CURRENT_SCHEMA_VERSION);
  if (!chained.ok) return chained;
  return validateProjectDocument(chained.doc, options);
}

/**
 * @param {unknown} text
 * @param {ValidationOptions} [options]
 * @returns {ValidationResult}
 */
export function parseProjectFile(text, options = {}) {
  if (typeof text !== 'string') return fail('Project file could not be read.');
  if (text.length > LIMITS.MAX_FILE_BYTES) return fail(`Project file is too large (limit ${LIMITS.MAX_FILE_BYTES} bytes).`);
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (e) { return fail('Project file is not valid JSON.'); }
  return migrateProjectDocument(parsed, options);
}
