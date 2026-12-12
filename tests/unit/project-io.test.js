import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectIO } from '../../js/project-io.js';
import { LIMITS, serializeProjectDocument, parseProjectFile } from '../../js/project-file.js';

function makeIO(overrides = {}) {
  const state = {
    template: 'cafe', brandColor: '#C85A32', lang: 'en', fireSafety: false,
    timeAuto: true, cityTime: 14.25, lightPreset: 'live',
    placedItems: [
      { id: 'a1', type: 'chair', position: { x: 1.25, z: -4.6 }, rotation: Math.PI / 4 },
      { id: 'a2', type: 'rect_table', position: { x: -2, z: 1.5 }, rotation: 0 },
    ],
    pendingMeasurements: [],
  };
  const status = { textContent: '' };
  const input = { value: 'stale', clicks: 0, click() { this.clicks++; } };
  const toasts = [], warns = [], applied = [], downloads = [], confirms = [], reads = [];
  let confirmResult = true;
  const io = createProjectIO({
    getState: () => state,
    getProjectName: () => 'Café Concept',
    getRoom: () => ({ width: 12, depth: 10, height: 3.4 }),
    getTemplates: () => ({ cafe: {}, bakery: {} }),
    getCatalog: () => ({ chair: {}, rect_table: {} }),
    getLanguages: () => ({ en: {}, fr: {} }),
    getLightPresets: () => ['live', 'morning'],
    getMeasurements: () => state.pendingMeasurements,
    getStatusElement: () => status,
    getFileInput: () => input,
    showToast: (message, icon) => toasts.push({ message, icon }),
    confirmReplace: (message) => { confirms.push(message); return confirmResult; },
    applyDocument: (doc) => { applied.push(doc); },
    downloadText: (name, text, type) => { downloads.push({ name, text, type }); },
    warn: (...args) => warns.push(args),
    ...overrides,
  });
  return {
    io, state, status, input, toasts, warns, applied, downloads, confirms, reads,
    setConfirm: (v) => { confirmResult = v; },
  };
}

const file = (text, { size, fail, reads } = {}) => ({
  size: size ?? Buffer.byteLength(text),
  text: async () => { reads?.push(text); if (fail) throw new Error('read failed'); return text; },
});

test('capture produces a serializable schema-v2 document with exact positions, rotations and floors', () => {
  const h = makeIO();
  const doc = h.io.captureProjectDocument();
  assert.equal(doc.format, 'zkr-atelier-project');
  assert.equal(doc.version, 2);
  assert.equal(doc.project.name, 'Café Concept');
  assert.equal(doc.project.template, 'cafe');
  assert.equal(doc.project.brandColor, '#C85A32', 'capture must use the live state brand color');
  assert.equal(doc.project.settings.cityTime, 10.5, 'live time must serialize as canonical 10.5');
  assert.equal(doc.project.floorCount, 1, 'a project without floors captures as a single floor');
  const placements = (items) => items.map(({ id, type, x, z, rotation }) => ({ id, type, x, z, rotation }));
  assert.deepEqual(placements(doc.items), [
    { id: 'a1', type: 'chair', x: 1.25, z: -4.6, rotation: Math.PI / 4 },
    { id: 'a2', type: 'rect_table', x: -2, z: 1.5, rotation: 0 },
  ]);
  assert.deepEqual(doc.items.map(i => i.floor), [0, 0], 'legacy items capture onto the single implicit floor');
  const text = serializeProjectDocument(doc);
  assert.equal(serializeProjectDocument(h.io.captureProjectDocument()), text);
  const parsed = parseProjectFile(text, h.io.projectSchemaOptions());
  assert.equal(parsed.ok, true, parsed.error);
  assert.deepEqual(placements(parsed.doc.items), placements(doc.items));
  assert.deepEqual(parsed.doc.items.map(i => i.floor), [0, 0], 'floors survive a serialize → parse round trip');
  assert.equal(parsed.doc.project.floorCount, 1);
  assert.deepEqual(h.io.projectSchemaOptions().room, { width: 12, depth: 10, height: 3.4 });
});

test('saveProjectFile downloads deterministic JSON and reports status', () => {
  const h = makeIO();
  assert.equal(h.io.saveProjectFile(), true);
  assert.equal(h.downloads.length, 1);
  assert.match(h.downloads[0].name, /^zkr-.+\.json$/);
  assert.equal(h.downloads[0].type, 'application/json;charset=utf-8');
  assert.equal(JSON.parse(h.downloads[0].text).version, 2);
  assert.match(h.status.textContent, /Saved schema 2 project \(2 items\)/);
  assert.ok(h.toasts.some(t => /Project saved as JSON file/.test(t.message)));
});

test('valid import applies exact furniture positions and rotations, then clears the file input', async () => {
  const h = makeIO();
  const doc = h.io.captureProjectDocument();
  doc.project.name = 'Imported Concept';
  doc.project.brandColor = '#C85A32';
  doc.items = [
    { id: 'import-chair', type: 'chair', x: -5.9, z: 4.9, rotation: Math.PI / 2, floor: 0 },
    { id: 'import-table', type: 'rect_table', x: 1.25, z: -4.6, rotation: 0, floor: 0 },
  ];
  const ok = await h.io.importProjectDocumentFile(file(serializeProjectDocument(doc)));
  assert.equal(ok, true);
  assert.equal(h.applied.length, 1);
  assert.deepEqual(h.applied[0].items, doc.items, 'imported coordinates/rotations must be passed through unchanged');
  assert.equal(h.applied[0].project.name, 'Imported Concept');
  assert.equal(h.applied[0].project.brandColor, '#C85A32', 'import must not rewrite a stored brand color');
  assert.equal(h.input.value, '');
  assert.match(h.status.textContent, /Loaded schema 2 project \(2 items\)/);
  assert.equal(h.confirms.length, 1);
});

test('invalid JSON and invalid schema never apply or confirm and never mutate state', async () => {
  const h = makeIO();
  const before = JSON.stringify(h.state);
  assert.equal(await h.io.importProjectDocumentFile(file('{not json')), false);
  assert.equal(h.applied.length, 0);
  assert.equal(h.confirms.length, 0);
  assert.match(h.status.textContent, /Import failed: Project file is not valid JSON/);
  assert.equal(JSON.stringify(h.state), before);

  const doc = h.io.captureProjectDocument();
  doc.items[0].type = 'spaceship';
  assert.equal(await h.io.importProjectDocumentFile(file(serializeProjectDocument(doc))), false);
  assert.equal(h.applied.length, 0);
  assert.equal(h.confirms.length, 0);
  assert.match(h.status.textContent, /Unknown furniture/);
  assert.equal(JSON.stringify(h.state), before);
});

test('unsupported older and newer schema versions are rejected', async () => {
  const h = makeIO();
  const doc = h.io.captureProjectDocument();
  const newer = { ...doc, version: 999 };
  assert.equal(await h.io.importProjectDocumentFile(file(JSON.stringify(newer))), false);
  assert.match(h.status.textContent, /newer version/);
  const older = { ...doc, version: 0 };
  assert.equal(await h.io.importProjectDocumentFile(file(JSON.stringify(older))), false);
  assert.match(h.status.textContent, /Unsupported schema version 0/);
  assert.equal(h.applied.length, 0);
});

test('file-read failure and oversized file are reported without applying', async () => {
  const h = makeIO();
  assert.equal(await h.io.importProjectDocumentFile(file('{}', { fail: true })), false);
  assert.match(h.status.textContent, /file could not be read/);
  assert.equal(h.applied.length, 0);

  const reads = [];
  assert.equal(await h.io.importProjectDocumentFile(file('{}', { size: LIMITS.MAX_FILE_BYTES + 1, reads })), false);
  assert.match(h.status.textContent, /file is too large/);
  assert.equal(reads.length, 0, 'oversized files must be rejected before reading');
});

test('a cancelled confirmation does not replace the current project', async () => {
  const h = makeIO();
  h.setConfirm(false);
  assert.equal(await h.io.importProjectDocumentFile(file(serializeProjectDocument(h.io.captureProjectDocument()))), false);
  assert.equal(h.applied.length, 0);
  assert.equal(h.status.textContent, 'Import cancelled.');
});

test('reconstruction failure rolls back with the previously captured document', async () => {
  const calls = [];
  const h = makeIO({
    applyDocument: (doc) => {
      calls.push(doc);
      if (calls.length === 1) throw new Error('reconstruction failed');
    },
  });
  const previous = h.io.captureProjectDocument();
  const next = h.io.captureProjectDocument();
  next.project.name = 'Replacement';
  assert.equal(await h.io.importProjectDocumentFile(file(serializeProjectDocument(next))), false);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], previous, 'rollback must restore the exact previous document');
  assert.match(h.status.textContent, /previous project restored/);
});

test('requestProjectFile clicks the injected input once; concurrent imports are ignored', async () => {
  const h = makeIO();
  h.io.requestProjectFile();
  assert.equal(h.input.clicks, 1);

  let release;
  const slow = { size: 10, text: () => new Promise(resolve => { release = resolve; }) };
  const doc = h.io.captureProjectDocument();
  const first = h.io.importProjectDocumentFile(slow);
  assert.equal(await h.io.importProjectDocumentFile(file(serializeProjectDocument(doc))), false, 'second import must be ignored while one is in progress');
  release(serializeProjectDocument(doc));
  assert.equal(await first, true);
  assert.equal(h.applied.length, 1);
  assert.equal(h.input.value, '');
});
