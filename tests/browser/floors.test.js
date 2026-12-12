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

test('floors scope visibility, selection, statistics and analysis to the active floor', async () => {
  await withPage(async ({ page, errors }) => {
    const initial = await page.evaluate(() => {
      const zk = window.__zkr;
      return {
        floorCount: zk.state.floorCount,
        activeFloor: zk.state.activeFloor,
        total: zk.state.placedItems.length,
        visible: zk.state.placedItems.filter(i => i.mesh.visible).length,
      };
    });
    assert.equal(initial.floorCount, 1, 'a fresh project starts on a single floor');
    assert.equal(initial.activeFloor, 0);
    assert.ok(initial.total > 0, 'the default template places furniture');
    assert.equal(initial.visible, initial.total, 'every item of the only floor is visible');

    const added = await page.evaluate(() => {
      const zk = window.__zkr;
      const historyBefore = zk.ws.ctx.historyState().undo;
      const created = zk.addFloor();
      return {
        created,
        floorCount: zk.state.floorCount,
        activeFloor: zk.state.activeFloor,
        historyBefore,
        historyAfter: zk.ws.ctx.historyState().undo,
        hidden: zk.state.placedItems.every(i => !i.mesh.visible),
        itemCount: document.getElementById('itemCount').textContent,
        placedCount: document.getElementById('placedCount').textContent,
        readout: document.getElementById('floorReadout').textContent,
      };
    });
    assert.equal(added.created, 1);
    assert.equal(added.floorCount, 2);
    assert.equal(added.activeFloor, 1);
    assert.equal(added.historyAfter, added.historyBefore, 'changing floor is not an undoable edit');
    assert.equal(added.hidden, true, 'ground-floor furniture is hidden while editing the upper floor');
    assert.match(added.itemCount, /^0 items?$/);
    assert.equal(added.placedCount, '0');
    assert.match(added.readout, /2\s*\/\s*2/);

    const placed = await page.evaluate(() => {
      const zk = window.__zkr;
      const item = zk.placeItemAt('chair', 0, 0);
      zk.ws.ctx.setActiveItem(item);
      return {
        id: item.id,
        floor: item.floor,
        visible: item.mesh.visible,
        activeId: zk.state.activeItem?.id ?? null,
        itemCount: document.getElementById('itemCount').textContent,
        evaluated: zk.state.analysis?.evaluated ?? null,
      };
    });
    assert.equal(placed.floor, 1, 'new furniture lands on the floor being edited');
    assert.equal(placed.visible, true);
    assert.equal(placed.activeId, placed.id);
    assert.match(placed.itemCount, /^1 item$/);
    assert.equal(placed.evaluated, 1, 'analysis only sees the active floor');

    const lower = await page.evaluate(() => {
      const zk = window.__zkr;
      const upper = zk.state.placedItems.find(i => i.floor === 1);
      const ground = zk.state.placedItems.filter(i => (i.floor || 0) === 0);
      zk.setActiveFloor(0);
      return {
        activeFloor: zk.state.activeFloor,
        selected: zk.state.activeItem,
        upperVisible: upper.mesh.visible,
        groundVisible: ground.every(i => i.mesh.visible),
        groundCount: ground.length,
        itemCount: document.getElementById('itemCount').textContent,
        readout: document.getElementById('floorReadout').textContent,
      };
    });
    assert.equal(lower.activeFloor, 0);
    assert.equal(lower.selected, null, 'a selection on the hidden floor is dropped');
    assert.equal(lower.upperVisible, false);
    assert.equal(lower.groundVisible, true);
    assert.equal(lower.groundCount, initial.total);
    assert.match(lower.itemCount, new RegExp(`^${lower.groundCount} items?$`));
    assert.match(lower.readout, /1\s*\/\s*2/);

    const upperAgain = await page.evaluate(() => {
      const zk = window.__zkr;
      zk.setActiveFloor(1);
      const upper = zk.state.placedItems.filter(i => i.floor === 1);
      const ground = zk.state.placedItems.filter(i => (i.floor || 0) === 0);
      return {
        activeFloor: zk.state.activeFloor,
        upperVisible: upper.every(i => i.mesh.visible),
        groundVisible: ground.some(i => i.mesh.visible),
      };
    });
    assert.equal(upperAgain.activeFloor, 1);
    assert.equal(upperAgain.upperVisible, true);
    assert.equal(upperAgain.groundVisible, false);
    assert.deepEqual(errors, []);
  });
});

test('floor dock controls switch floors and reflect the bounds', async () => {
  await withPage(async ({ page, errors }) => {
    const upper = await page.evaluate(() => {
      window.__zkr.addFloor();
      const read = () => ({
        floor: window.__zkr.state.activeFloor,
        readout: document.getElementById('floorReadout').textContent,
        prevDisabled: document.getElementById('floorPrevBtn').disabled,
        nextDisabled: document.getElementById('floorNextBtn').disabled,
        addDisabled: document.getElementById('floorAddBtn').disabled,
      });
      window.__floorDockRead = read;
      return read();
    });
    assert.equal(upper.floor, 1);
    assert.match(upper.readout, /2\s*\/\s*2/);
    assert.equal(upper.prevDisabled, false);
    assert.equal(upper.nextDisabled, true, 'there is no floor above the top floor');
    assert.equal(upper.addDisabled, false);

    const lower = await page.evaluate(() => {
      document.getElementById('floorPrevBtn').click();
      return window.__floorDockRead();
    });
    assert.equal(lower.floor, 0);
    assert.match(lower.readout, /1\s*\/\s*2/);
    assert.equal(lower.prevDisabled, true, 'there is no floor below the ground floor');
    assert.equal(lower.nextDisabled, false);

    const back = await page.evaluate(() => {
      document.getElementById('floorNextBtn').click();
      return window.__floorDockRead();
    });
    assert.equal(back.floor, 1);
    assert.equal(back.nextDisabled, true);
    assert.deepEqual(errors, []);
  });
});

test('floors cannot be removed while occupied and the project is capped at MAX_FLOORS', async () => {
  await withPage(async ({ page, errors }) => {
    await page.evaluate(() => window.__zkr.addFloor());

    const blocked = await page.evaluate(() => {
      const zk = window.__zkr;
      const item = zk.placeItemAt('chair', 0, 0);
      return {
        id: item.id,
        removed: zk.removeTopFloor(),
        count: zk.state.floorCount,
        activeFloor: zk.state.activeFloor,
      };
    });
    assert.equal(blocked.removed, false, 'an occupied floor must not be removed');
    assert.equal(blocked.count, 2);
    assert.equal(blocked.activeFloor, 1);

    const emptied = await page.evaluate((id) => {
      const zk = window.__zkr;
      const item = zk.state.placedItems.find(i => String(i.id) === String(id));
      zk.ws.ctx.removePlacedItem(item);
      return {
        removed: zk.removeTopFloor(),
        count: zk.state.floorCount,
        activeFloor: zk.state.activeFloor,
        readout: document.getElementById('floorReadout').textContent,
      };
    }, blocked.id);
    assert.equal(emptied.removed, true);
    assert.equal(emptied.count, 1);
    assert.equal(emptied.activeFloor, 0, 'the active floor falls back to the ground floor');
    assert.match(emptied.readout, /1\s*\/\s*1/);

    const groundGuard = await page.evaluate(() => window.__zkr.removeTopFloor());
    assert.equal(groundGuard, false, 'the last floor cannot be removed');

    const capped = await page.evaluate(() => {
      const zk = window.__zkr;
      const max = zk.ws.ctx.MAX_FLOORS;
      const results = [];
      for (let i = 0; i < 5; i++) results.push(zk.addFloor());
      return {
        max,
        results,
        floorCount: zk.state.floorCount,
        activeFloor: zk.state.activeFloor,
        addDisabled: document.getElementById('floorAddBtn').disabled,
      };
    });
    assert.equal(capped.max, 4);
    assert.equal(capped.floorCount, capped.max);
    assert.equal(capped.activeFloor, capped.max - 1);
    assert.deepEqual(capped.results.slice(0, 3), [1, 2, 3]);
    assert.equal(capped.results[capped.max - 1], null, 'adding beyond the cap is refused');
    assert.equal(capped.addDisabled, true, 'the add control reflects the cap');
    assert.deepEqual(errors, []);
  });
});

test('floor structure survives export/import and undo follows the entry floor', async () => {
  await withPage(async ({ page, errors }) => {
    await page.evaluate(() => window.__zkr.addFloor());
    const saved = await page.evaluate(() => {
      const zk = window.__zkr;
      const item = zk.placeItemAt('chair', 0.5, -0.5);
      zk.ws.ctx.setActiveItem(item);
      return { id: item.id, doc: zk.captureProjectDocument() };
    });
    assert.equal(saved.doc.version, 2, 'projects with floors use schema 2');
    assert.equal(saved.doc.project.floorCount, 2);
    const savedItem = saved.doc.items.find(i => String(i.id) === String(saved.id));
    assert.ok(savedItem, 'the upper-floor item is exported');
    assert.equal(savedItem.floor, 1);

    await page.evaluate(() => { document.getElementById('projectFileStatus').textContent = ''; });
    await page.setInputFiles('#loadProjectJsonInput', filePayload('floors.json', JSON.stringify(saved.doc, null, 2)));
    await page.waitForFunction(() => /Loaded schema/.test(document.getElementById('projectFileStatus').textContent));

    const imported = await page.evaluate((id) => {
      const zk = window.__zkr;
      const item = zk.state.placedItems.find(i => String(i.id) === String(id));
      return {
        floorCount: zk.state.floorCount,
        activeFloor: zk.state.activeFloor,
        itemFloor: item?.floor ?? null,
        itemVisible: item?.mesh.visible ?? null,
        readout: document.getElementById('floorReadout').textContent,
      };
    }, saved.id);
    assert.equal(imported.floorCount, 2);
    assert.equal(imported.activeFloor, 0, 'imports open on the ground floor');
    assert.equal(imported.itemFloor, 1);
    assert.equal(imported.itemVisible, false, 'the imported upper-floor item stays hidden on the ground floor');
    assert.match(imported.readout, /1\s*\/\s*2/);

    const shown = await page.evaluate((id) => {
      const zk = window.__zkr;
      zk.setActiveFloor(1);
      const item = zk.state.placedItems.find(i => String(i.id) === String(id));
      return { visible: item.mesh.visible, itemCount: document.getElementById('itemCount').textContent };
    }, saved.id);
    assert.equal(shown.visible, true);
    assert.match(shown.itemCount, /^1 item$/);

    const history = await page.evaluate(() => {
      const zk = window.__zkr;
      zk.setActiveFloor(0);
      const before = zk.ws.ctx.historyState();
      const item = zk.placeItemAt('chair', 2, 2);
      const afterAdd = zk.ws.ctx.historyState();
      zk.setActiveFloor(1);
      const switched = { activeFloor: zk.state.activeFloor, undo: zk.ws.ctx.historyState().undo };
      zk.ws.ctx.undo();
      const undone = {
        activeFloor: zk.state.activeFloor,
        present: zk.state.placedItems.some(i => String(i.id) === String(item.id)),
      };
      zk.ws.ctx.redo();
      const redone = zk.state.placedItems.find(i => String(i.id) === String(item.id));
      return {
        before,
        afterAdd,
        switched,
        undone,
        redone: { activeFloor: zk.state.activeFloor, present: !!redone, floor: redone?.floor ?? null },
      };
    });
    assert.equal(history.switched.undo, history.afterAdd.undo, 'switching floors does not touch undo history');
    assert.equal(history.switched.activeFloor, 1);
    assert.equal(history.undone.activeFloor, 0, 'undo jumps to the floor the edit happened on');
    assert.equal(history.undone.present, false);
    assert.equal(history.redone.activeFloor, 0);
    assert.equal(history.redone.present, true);
    assert.equal(history.redone.floor, 0);
    assert.deepEqual(errors, []);
  });
});
