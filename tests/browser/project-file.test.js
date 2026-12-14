import fs from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer } from './helpers/server.js';

const CHROME = process.env.CHROME_PATH
  || ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
let server, browser;

before(async () => {
  server = await startServer();
  browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function withPage(fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await context.addInitScript(() => {
    try { localStorage.setItem('zkr-atelier-welcome-seen-v1', '1'); } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('dialog', dialog => dialog.accept());
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

const filePayload = (name, text) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

test('Save JSON exports a versioned project document via the existing modal', async () => {
  await withPage(async ({ page, errors }) => {
    // Use DOM clicks rather than Playwright actionability here: CI runners can
    // be heavily loaded, and these buttons are simple synchronous handlers.
    await page.evaluate(() => document.getElementById('exportBtn').click());
    await page.waitForFunction(() => document.getElementById('exportModal').classList.contains('open'));
    const downloadPromise = page.waitForEvent('download');
    await page.evaluate(() => document.getElementById('saveProjectJson').click());
    const download = await downloadPromise;
    const text = fs.readFileSync(await download.path(), 'utf8');
    const doc = JSON.parse(text);
    assert.match(download.suggestedFilename(), /^zkr-.*\.json$/);
    assert.equal(doc.format, 'zkr-atelier-project');
    assert.equal(doc.version, 2);
    assert.ok(doc.project.name.length > 0);
    assert.equal(doc.project.floorCount, 1);
    assert.equal(doc.project.room.width, 12);
    assert.equal(doc.project.room.depth, 10);
    assert.ok(doc.items.length > 0);
    assert.ok(doc.items.every(i => typeof i.id === 'string' && Number.isFinite(i.x) && Number.isFinite(i.z) && Number.isFinite(i.rotation)));
    assert.ok(doc.items.every(i => i.floor === 0), 'a single-floor project exports every item on floor 0');
    assert.ok(Array.isArray(doc.measurements));
    assert.match(await page.textContent('#projectFileStatus'), /Saved schema 2 project/);
    assert.deepEqual(errors, []);
  });
});

test('valid import replaces the project atomically and remains editable and snapping-aware', async () => {
  await withPage(async ({ page, errors }) => {
    const original = await page.evaluate(() => window.__zkr.captureProjectDocument());
    const imported = await page.evaluate(() => {
      const zk = window.__zkr;
      const doc = zk.captureProjectDocument();
      doc.project.name = 'Imported Concept';
      doc.items = [
        { id: 'import-chair', type: 'chair', x: 1.25, z: -4.6, rotation: Math.PI / 2 },
        { id: 'import-table', type: 'rect_table', x: -2, z: 1.5, rotation: 0 },
      ];
      doc.measurements = [];
      return doc;
    });
    await page.setInputFiles('#loadProjectJsonInput', filePayload('project.json', JSON.stringify(imported, null, 2)));
    await page.waitForFunction(() => /Loaded schema/.test(document.getElementById('projectFileStatus').textContent));

    const state = await page.evaluate(() => {
      const zk = window.__zkr;
      const ids = zk.state.placedItems.map(i => i.id);
      return {
        count: ids.length,
        ids,
        positions: zk.state.placedItems.map(i => ({ x: i.position.x, z: i.position.z, rotation: i.rotation })),
        name: document.getElementById('projectName').textContent.trim(),
        active: zk.state.activeItem,
        ghostSpot: zk.ghostSpot,
        undo: zk.ws.ctx.historyState().undo,
        snapEnabled: zk.snapEnabled,
      };
    });
    assert.equal(state.count, 2);
    assert.deepEqual(state.ids, ['import-chair', 'import-table']);
    assert.deepEqual(state.positions, imported.items.map(i => ({ x: i.x, z: i.z, rotation: i.rotation })));
    assert.equal(state.name, 'Imported Concept');
    assert.equal(state.active, null);
    assert.equal(state.ghostSpot, null);
    assert.equal(state.undo, 0);
    assert.equal(state.snapEnabled, true);

    const edited = await page.evaluate(() => {
      const zk = window.__zkr;
      const item = zk.state.placedItems[0];
      const rotated = zk.ws.ctx.setItemRotationRad(item, 0);
      const moved = zk.ws.ctx.setItemPositionChecked(item, 2.13, 2.37);
      return { rotated: rotated.ok, moved: moved.ok, x: item.position.x, z: item.position.z };
    });
    assert.equal(edited.rotated, true);
    assert.equal(edited.moved, true);
    assert.equal(edited.x, 2.25, 'snapping still applies after import');
    assert.equal(edited.z, 2.25);

    const after = await page.evaluate(() => JSON.stringify(window.__zkr.captureProjectDocument()));
    const roundTrip = await page.evaluate(async (text) => {
      const { parseProjectFile } = await import('/js/project-file.js');
      return parseProjectFile(text, window.__zkr.projectSchemaOptions());
    }, after);
    assert.equal(roundTrip.ok, true, roundTrip.error);
    assert.notEqual(after, JSON.stringify(original), 'the imported project must differ from the original');
    assert.deepEqual(errors, []);
  });
});

test('invalid, malformed, and future-version files are rejected without changing the project', async () => {
  await withPage(async ({ page, errors }) => {
    const before = await page.evaluate(() => JSON.stringify(window.__zkr.captureProjectDocument()));
    const cases = [
      ['broken.json', '{not json'],
      ['wrong-format.json', JSON.stringify({ ...JSON.parse(before), format: 'something-else' })],
      ['future.json', JSON.stringify({ ...JSON.parse(before), version: 999 })],
      ['unknown-type.json', JSON.stringify({ ...JSON.parse(before), items: [{ id: 'x', type: 'spaceship', x: 0, z: 0, rotation: 0 }] })],
      ['duplicate.json', JSON.stringify({ ...JSON.parse(before), items: [
        { id: 'dup', type: 'chair', x: 0, z: 0, rotation: 0 },
        { id: 'dup', type: 'chair', x: 1, z: 1, rotation: 0 },
      ] })],
      ['bad-number.json', JSON.stringify({ ...JSON.parse(before), items: [{ id: 'bad', type: 'chair', x: 'oops', z: 0, rotation: 0 }] })],
    ];
    for (const [name, text] of cases) {
      await page.evaluate(() => { document.getElementById('projectFileStatus').textContent = ''; });
      await page.setInputFiles('#loadProjectJsonInput', filePayload(name, text));
      await page.waitForFunction(() => /Import failed/.test(document.getElementById('projectFileStatus').textContent));
      const current = await page.evaluate(() => JSON.stringify(window.__zkr.captureProjectDocument()));
      assert.equal(current, before, `${name} must not change the project`);
    }
    const count = await page.evaluate(() => window.__zkr.state.placedItems.length);
    assert.ok(count > 0);
    assert.deepEqual(errors, []);
  });
});

test('unknown furniture types containing markup stay inert in the notification log', async () => {
  await withPage(async ({ page, errors }) => {
    const before = await page.evaluate(() => JSON.stringify(window.__zkr.captureProjectDocument()));
    const doc = await page.evaluate(() => window.__zkr.captureProjectDocument());
    const payload = '"><img src=x onerror="window.__xss_notif=1">';
    doc.items = [{ id: 'malicious-type', type: payload, x: 0, z: 0, rotation: 0 }];
    doc.measurements = [];
    await page.evaluate(() => { document.getElementById('projectFileStatus').textContent = ''; });
    await page.setInputFiles('#loadProjectJsonInput', filePayload('xss-type.json', JSON.stringify(doc)));
    await page.waitForFunction(() => /Import failed/.test(document.getElementById('projectFileStatus').textContent));

    const result = await page.evaluate(() => ({
      executed: window.__xss_notif,
      injected: !!document.querySelector('#notifList img'),
      notifications: [...document.querySelectorAll('#notifList .notif-item-text')].map(el => el.textContent),
      status: document.getElementById('projectFileStatus').textContent,
      project: JSON.stringify(window.__zkr.captureProjectDocument()),
    }));
    assert.equal(result.executed, undefined, 'payload must not execute');
    assert.equal(result.injected, false, 'no injected markup may become DOM');
    assert.ok(result.notifications.some(text => text.includes(payload)), 'payload is shown as literal text');
    assert.match(result.status, /Import failed: Unknown furniture type/);
    assert.equal(result.project, before, 'a rejected import must not change the project');
    assert.deepEqual(errors, []);
  });
});

test('repeated save → load → save cycles do not duplicate items or drift', async () => {
  await withPage(async ({ page, errors }) => {
    const initial = await page.evaluate(() => JSON.stringify(window.__zkr.captureProjectDocument()));
    for (let i = 0; i < 3; i++) {
      const current = await page.evaluate(() => window.__zkr.captureProjectDocument());
      await page.evaluate(() => { document.getElementById('projectFileStatus').textContent = ''; });
      await page.setInputFiles('#loadProjectJsonInput', filePayload('cycle.json', JSON.stringify(current, null, 2)));
      await page.waitForFunction(() => /Loaded schema/.test(document.getElementById('projectFileStatus').textContent));
      const after = await page.evaluate(() => JSON.stringify(window.__zkr.captureProjectDocument()));
      assert.equal(after, initial, 'round trip must be byte-stable');
    }
    assert.deepEqual(errors, []);
  });
});
