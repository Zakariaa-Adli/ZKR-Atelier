import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMAT_ID, CURRENT_SCHEMA_VERSION, LIMITS, MIGRATIONS,
  createProjectDocument, serializeProjectDocument, validateProjectDocument,
  migrateProjectDocument, parseProjectFile, applyMigrationChain,
} from '../../js/project-file.js';
import { DEFAULT_BRAND_COLOR } from '../../js/brand.js';

const OPTIONS = {
  room: { width: 12, depth: 10, height: 3.4 },
  templates: { cafe: {}, bakery: {} },
  catalog: { chair: {}, rect_table: {} },
  languages: { en: {}, fr: {} },
  lightPresets: ['live', 'morning'],
};

const snapshot = (overrides = {}) => ({
  project: {
    name: 'Café Concept', template: 'cafe', brandColor: '#C85A32', language: 'en',
    room: { width: 12, depth: 10, height: 3.4 },
    settings: { fireSafety: false, cityTime: 10.5, lightPreset: 'live', timeAuto: true },
    ...(overrides.project || {}),
  },
  items: overrides.items || [
    { id: 'a1', type: 'chair', x: 1.25, z: -4.6, rotation: Math.PI / 4, dims: { w: 0.424, d: 0.424 } },
    { id: 2, type: 'rect_table', x: -2, z: 1.5, rotation: 0 },
  ],
  measurements: overrides.measurements || [{ a: { x: -1, z: 0 }, b: { x: 2, z: 3 } }],
});

const validDoc = () => createProjectDocument(snapshot());

test('canonical document has format marker, version, metadata and plain data only', () => {
  const doc = validDoc();
  assert.equal(doc.format, FORMAT_ID);
  assert.equal(doc.version, CURRENT_SCHEMA_VERSION);
  assert.equal(doc.project.name, 'Café Concept');
  assert.equal(doc.items.length, 2);
  assert.equal(doc.items[0].x, 1.25);
  assert.equal(doc.items[0].rotation, Math.PI / 4);
  assert.equal(doc.measurements.length, 1);
  const json = JSON.stringify(doc);
  assert.ok(!json.includes('THREE'));
  assert.ok(!json.includes('function'));
  assert.ok(!json.includes('mesh'));
});

test('missing brand color falls back to the shared canonical terracotta', () => {
  const doc = createProjectDocument({
    project: { name: 'Default Brand', template: 'cafe' }, items: [], measurements: [],
  });
  assert.equal(doc.project.brandColor, DEFAULT_BRAND_COLOR);
  assert.equal(doc.project.brandColor, '#B84E28');
});

test('explicit legacy and custom brand colors survive serialization unchanged', () => {
  for (const color of ['#C85A32', '#3F6B5C']) {
    const doc = createProjectDocument(snapshot({ project: { brandColor: color } }));
    assert.equal(doc.project.brandColor, color);
    const parsed = parseProjectFile(serializeProjectDocument(doc), OPTIONS);
    assert.equal(parsed.ok, true, parsed.error);
    assert.equal(parsed.doc.project.brandColor, color);
  }
});

test('serialization is deterministic and validates as current schema', () => {
  const first = serializeProjectDocument(validDoc());
  assert.equal(first, serializeProjectDocument(validDoc()));
  const result = validateProjectDocument(JSON.parse(first), OPTIONS);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.doc.version, CURRENT_SCHEMA_VERSION);
});

test('validation rejects envelope and required-field failures', () => {
  assert.match(validateProjectDocument({ ...validDoc(), format: 'other' }, OPTIONS).error, /not a ZKR/);
  const noVersion = validDoc(); delete noVersion.version;
  assert.match(validateProjectDocument(noVersion, OPTIONS).error, /schema version/);
  assert.match(validateProjectDocument({ ...validDoc(), version: CURRENT_SCHEMA_VERSION + 1 }, OPTIONS).error, /newer version/);
  assert.match(validateProjectDocument({ ...validDoc(), version: 0 }, OPTIONS).error, /Unsupported schema/);
  assert.match(validateProjectDocument({ ...validDoc(), project: undefined }, OPTIONS).error, /metadata/);
  const bad = validDoc(); delete bad.project.name;
  assert.match(validateProjectDocument(bad, OPTIONS).error, /name/);
  assert.match(validateProjectDocument({ ...validDoc(), project: { ...validDoc().project, brandColor: 'red' } }, OPTIONS).error, /colour/i);
  assert.match(validateProjectDocument({ ...validDoc(), project: { ...validDoc().project, template: 'unknown' } }, OPTIONS).error, /template/i);
  assert.match(validateProjectDocument({ ...validDoc(), project: { ...validDoc().project, room: { width: 20, depth: 10, height: 3.4 } } }, OPTIONS).error, /room dimensions/i);
});

test('validation rejects bad items, duplicate ids, invalid numbers and malformed measurements', () => {
  const withUnknown = validDoc(); withUnknown.items[0].type = 'spaceship';
  assert.match(validateProjectDocument(withUnknown, OPTIONS).error, /Unknown furniture/);
  const duplicate = validDoc(); duplicate.items[1].id = 'a1';
  assert.match(validateProjectDocument(duplicate, OPTIONS).error, /Duplicate/);
  const badX = validDoc(); badX.items[0].x = 99;
  assert.match(validateProjectDocument(badX, OPTIONS).error, /outside the room/);
  const nan = validDoc(); nan.items[0].z = Number.NaN;
  assert.match(validateProjectDocument(nan, OPTIONS).error, /position|outside/);
  const badRotation = validDoc(); badRotation.items[0].rotation = Infinity;
  assert.match(validateProjectDocument(badRotation, OPTIONS).error, /rotation/);
  const badDims = validDoc(); badDims.items[0].dims = { w: -1, d: 1 };
  assert.match(validateProjectDocument(badDims, OPTIONS).error, /dimensions/);
  const badMeasurement = validDoc(); badMeasurement.measurements = [{ a: { x: 0, z: 0 }, b: { x: 0 } }];
  assert.match(validateProjectDocument(badMeasurement, OPTIONS).error, /measurement/);
  const tooMany = validDoc(); tooMany.items = Array.from({ length: LIMITS.MAX_ITEMS + 1 }, (_, i) => ({ id: String(i), type: 'chair', x: 0, z: 0, rotation: 0 }));
  assert.match(validateProjectDocument(tooMany, OPTIONS).error, /Too many/);
});

test('validation strips unknown properties and normalizes only supported data', () => {
  const doc = validDoc();
  doc.items[0].untrusted = { script: 'alert(1)' };
  doc.project.settings.extraSetting = true;
  const result = validateProjectDocument(doc, OPTIONS);
  assert.equal(result.ok, true, result.error);
  assert.equal('untrusted' in result.doc.items[0], false);
  assert.equal('extraSetting' in result.doc.project.settings, false);
  assert.equal('untrusted' in result.doc.project, false);
});

test('parse rejects malformed JSON, oversized files and unsupported versions safely', () => {
  assert.match(parseProjectFile('{bad', OPTIONS).error, /valid JSON/);
  assert.match(parseProjectFile(serializeProjectDocument(validDoc()) + 'x'.repeat(LIMITS.MAX_FILE_BYTES), OPTIONS).error, /too large/);
  const future = validDoc(); future.version = CURRENT_SCHEMA_VERSION + 1;
  assert.match(parseProjectFile(serializeProjectDocument(future), OPTIONS).error, /newer version/);
  const missing = validDoc(); delete missing.version;
  assert.match(parseProjectFile(serializeProjectDocument(missing), OPTIONS).error, /schema version/);
});

test('current-version migration passes through; migration chain is testable and deterministic', () => {
  assert.ok(Object.isFrozen(MIGRATIONS));
  const current = migrateProjectDocument(validDoc(), OPTIONS);
  assert.equal(current.ok, true, current.error);
  assert.equal(current.doc.version, CURRENT_SCHEMA_VERSION);

  const success = applyMigrationChain({ version: 1 }, {
    1: (d) => ({ ...d, version: 2 }),
    2: (d) => ({ ...d, version: 3 }),
  }, 1, 3);
  assert.equal(success.ok, true);
  assert.equal(success.doc.version, 3);

  const thrown = applyMigrationChain({ version: 1 }, { 1: () => { throw new Error('boom'); } }, 1, 2);
  assert.match(thrown.error, /failed/);
  const badOutput = applyMigrationChain({ version: 1 }, { 1: () => ({ version: 9 }) }, 1, 2);
  assert.match(badOutput.error, /invalid document/);
  const missingMigration = applyMigrationChain({ version: 1 }, {}, 1, 2);
  assert.match(missingMigration.error, /Unsupported older schema/);
});

test('serialize → validate → reserialize round trips without drift', () => {
  const first = serializeProjectDocument(validDoc());
  const parsed = parseProjectFile(first, OPTIONS);
  assert.equal(parsed.ok, true, parsed.error);
  const second = serializeProjectDocument(parsed.doc);
  assert.equal(second, first);
  const third = serializeProjectDocument(parseProjectFile(second, OPTIONS).doc);
  assert.equal(third, second);
});
