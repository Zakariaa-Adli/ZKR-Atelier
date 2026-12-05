// ZKR Atelier — portable project files.
// Pure module: no DOM, no Three.js, no app state. Defines the canonical JSON
// format, validation, migration structure and deterministic serialization.
// The app layer (js/app.js) is responsible for reconstructing the scene from a
// validated document; this module never touches live objects.

export const FORMAT_ID = 'zkr-atelier-project';
export const CURRENT_SCHEMA_VERSION = 1;

export const LIMITS = Object.freeze({
  MAX_FILE_BYTES: 2 * 1024 * 1024,
  MAX_ITEMS: 500,
  MAX_MEASUREMENTS: 100,
  MAX_NAME_LENGTH: 120,
  MAX_ID_LENGTH: 80,
  MAX_ROTATION: 10000,
});

// Version N → migration to version N+1. There are no historical exported
// formats yet, so the map is intentionally empty. To add schema version N+1:
//   1. bump CURRENT_SCHEMA_VERSION;
//   2. add a pure `N: (doc) => ({ ...doc, version: N + 1, ... })` entry here;
//   3. add validation for the new shape in validateProjectDocument;
//   4. add migration + round-trip unit tests.
export const MIGRATIONS = Object.freeze({});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const fail = (error) => ({ ok: false, error });
const pass = (doc) => ({ ok: true, doc });

function within(value, min, max) { return finite(value) && value >= min && value <= max; }

// Plain snapshot of the current project. Callers pass only primitive data;
// nothing from the live scene is serialized by reference.
export function createProjectDocument(snapshot) {
  const project = snapshot.project || {};
  const items = Array.isArray(snapshot.items) ? snapshot.items : [];
  const measurements = Array.isArray(snapshot.measurements) ? snapshot.measurements : [];
  return {
    format: FORMAT_ID,
    version: CURRENT_SCHEMA_VERSION,
    project: {
      name: String(project.name ?? 'Untitled Project').slice(0, LIMITS.MAX_NAME_LENGTH),
      template: String(project.template ?? ''),
      brandColor: String(project.brandColor ?? '#C85A32'),
      language: String(project.language ?? 'en'),
      room: {
        width: project.room?.width,
        depth: project.room?.depth,
        height: project.room?.height,
      },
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
      // Informational only: reconstruction always uses the catalog's fixed
      // footprint, so an imported file cannot inject arbitrary geometry.
      dims: it.dims ? { w: it.dims.w, d: it.dims.d } : undefined,
    })),
    measurements: measurements.map(m => ({
      a: { x: m?.a?.x, z: m?.a?.z },
      b: { x: m?.b?.x, z: m?.b?.z },
    })),
  };
}

export function serializeProjectDocument(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function checkEnvelope(input) {
  if (!isObject(input)) return fail('Project file must contain a JSON object.');
  if (input.format !== FORMAT_ID) return fail('This is not a ZKR Atelier project file.');
  if (!Number.isInteger(input.version)) return fail('Project file is missing a valid schema version.');
  if (input.version > CURRENT_SCHEMA_VERSION) {
    return fail(`This project was created by a newer version (schema ${input.version}); this app supports schema ${CURRENT_SCHEMA_VERSION}.`);
  }
  if (input.version < 1) return fail(`Unsupported schema version ${input.version}.`);
  return { ok: true, version: input.version };
}

// Validates and normalizes a CURRENT-version document. Unknown properties are
// dropped rather than trusted; the returned object is safe to re-serialize.
export function validateProjectDocument(input, options = {}) {
  const envelope = checkEnvelope(input);
  if (!envelope.ok) return envelope;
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
    const dims = raw.dims === undefined ? undefined : {
      w: within(raw.dims?.w, 0, room.width * 2) ? raw.dims.w : null,
      d: within(raw.dims?.d, 0, room.depth * 2) ? raw.dims.d : null,
    };
    if (dims && (dims.w === null || dims.d === null)) return fail('Invalid furniture dimensions.');
    items.push({
      id: String(id), type: String(raw.type), x: raw.x, z: raw.z, rotation: raw.rotation,
      ...(dims ? { dims } : {}),
    });
  }

  if (input.measurements !== undefined && !Array.isArray(input.measurements)) return fail('Measurements must be an array.');
  const rawMeasurements = input.measurements || [];
  if (rawMeasurements.length > LIMITS.MAX_MEASUREMENTS) return fail(`Too many measurements (limit ${LIMITS.MAX_MEASUREMENTS}).`);
  const measurements = rawMeasurements.map(m => {
    if (!isObject(m) || !isObject(m.a) || !isObject(m.b)
      || !within(m.a.x, -room.width / 2, room.width / 2) || !within(m.a.z, -room.depth / 2, room.depth / 2)
      || !within(m.b.x, -room.width / 2, room.width / 2) || !within(m.b.z, -room.depth / 2, room.depth / 2)) {
      return null;
    }
    return { a: { x: m.a.x, z: m.a.z }, b: { x: m.b.x, z: m.b.z } };
  });
  if (measurements.includes(null)) return fail('Invalid measurement point.');

  return pass({
    format: FORMAT_ID,
    version: CURRENT_SCHEMA_VERSION,
    project: {
      name: p.name, template: p.template, brandColor: p.brandColor, language: p.language,
      room: { width: p.room.width, depth: p.room.depth, height: p.room.height },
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
export function migrateProjectDocument(input, options = {}, migrations = MIGRATIONS) {
  const envelope = checkEnvelope(input);
  if (!envelope.ok) return envelope;
  const chained = applyMigrationChain(input, migrations, envelope.version, CURRENT_SCHEMA_VERSION);
  if (!chained.ok) return chained;
  return validateProjectDocument(chained.doc, options);
}

export function parseProjectFile(text, options = {}) {
  if (typeof text !== 'string') return fail('Project file could not be read.');
  if (text.length > LIMITS.MAX_FILE_BYTES) return fail(`Project file is too large (limit ${LIMITS.MAX_FILE_BYTES} bytes).`);
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (e) { return fail('Project file is not valid JSON.'); }
  return migrateProjectDocument(parsed, options);
}
