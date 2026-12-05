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

async function withGlb(fn, { blockChair = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let chairRequests = 0;
  if (blockChair) await context.route('**/chair.glb', route => route.abort());
  context.on('request', request => { if (request.url().includes('chair.glb')) chairRequests++; });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  try {
    await fn({ page, errors, chairRequests: () => chairRequests });
  } finally {
    await context.close();
  }
}

test('GLB models load, replace visuals and keep fixed catalog footprints', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(() => {
      const z = window.__zkr;
      let chairs = 0, glbMeshes = 0, fixed = 0;
      z.scene.traverse(object => {
        if (object.userData?.glbType === 'chair') chairs++;
        if (object.userData?.sharedGlb) glbMeshes++;
        if (object.userData?.fixedDims) fixed++;
      });
      return { status: z.state.glbStatus, chairs, glbMeshes, fixed };
    });
    assert.equal(result.status, 'ready');
    assert.ok(result.chairs > 0);
    assert.ok(result.glbMeshes > 0);
    assert.ok(result.fixed > 0);
    assert.deepEqual(errors, []);
  });
});

test('blocked GLB falls back to procedural furniture without breaking the app', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'fallback', null, { timeout: 20000 });
    const result = await page.evaluate(() => {
      const z = window.__zkr;
      let chairs = 0, procedural = 0;
      z.scene.traverse(object => {
        if (object.userData?.glbType === 'chair') {
          chairs++;
          if (!object.children.some(child => child.userData?.sharedGlb)) procedural++;
        }
      });
      const before = z.state.placedItems.length;
      z.placeItemAt('chair', 0, 0);
      return { status: z.state.glbStatus, chairs, procedural, added: z.state.placedItems.length - before };
    });
    assert.equal(result.status, 'fallback');
    assert.ok(result.chairs > 0);
    assert.equal(result.procedural, result.chairs);
    assert.equal(result.added, 1);
    assert.deepEqual(errors, []);
  }, { blockChair: true });
});

test('model caching reuses one loaded template and one network request', async ({ }) => {
  await withGlb(async ({ page, errors, chairRequests }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const same = await page.evaluate(async () => {
      const { initGlbModels } = await import('/js/glb.js');
      const z = window.__zkr;
      const api = initGlbModels({ THREE: z.THREE, scene: z.scene });
      const first = await api.load('chair');
      const second = await api.load('chair');
      window.__glbFirst = first;
      return first === second;
    });
    assert.equal(same, true);
    assert.equal(chairRequests(), 1);
    assert.deepEqual(errors, []);
  });
});

test('GLB scale, origin and footprint stay consistent with the catalog entry', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(() => {
      const z = window.__zkr;
      let chair = null;
      z.scene.traverse(object => { if (!chair && object.userData?.glbType === 'chair') chair = object; });
      const dims = chair.userData.fixedDims;
      const visual = chair.children.find(child => child.userData?.sharedGlb) || chair.children[0];
      const box = new z.THREE.Box3().setFromObject(visual);
      const size = box.getSize(new z.THREE.Vector3());
      return { dims, width: size.x, depth: size.z, bottom: box.min.y };
    });
    assert.ok(Math.abs(result.width - result.dims.w) < 0.02);
    assert.ok(Math.abs(result.depth - result.dims.d) < 0.02);
    assert.ok(Math.abs(result.bottom) < 0.02);
    assert.deepEqual(errors, []);
  });
});

test('GLB visual width, depth and height match fixed catalog dimensions', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(async () => {
      const z = window.__zkr;
      const { initGlbModels } = await import('/js/glb.js');
      await initGlbModels({ THREE: z.THREE }).load('rect_table');
      const table = z.placeItemAt('rect_table', 2, 2);
      const measure = (group) => {
        const visual = group.children.find(child => child.userData?.sharedGlb) || group.children[0];
        const box = new z.THREE.Box3().setFromObject(visual);
        const size = box.getSize(new z.THREE.Vector3());
        return { dims: group.userData.fixedDims, w: size.x, d: size.z, h: size.y, bottom: box.min.y };
      };
      let chair = null;
      z.scene.traverse(object => { if (!chair && object.userData?.glbType === 'chair') chair = object; });
      return { chair: measure(chair), table: measure(table.mesh) };
    });
    for (const key of ['chair', 'table']) {
      const r = result[key];
      assert.ok(Math.abs(r.w - r.dims.w) < 0.02, `${key} width`);
      assert.ok(Math.abs(r.d - r.dims.d) < 0.02, `${key} depth`);
      assert.ok(Math.abs(r.h - r.dims.h) < 0.02, `${key} height`);
      assert.ok(Math.abs(r.bottom) < 0.02, `${key} floor alignment`);
    }
    assert.deepEqual(errors, []);
  });
});

test('placement, rotation, duplication, deletion and undo/redo work with GLB furniture', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(() => {
      const z = window.__zkr;
      z.state.placedItems.forEach(i => z.scene.remove(i.mesh));
      z.state.placedItems.length = 0;
      const ctx = z.ws.ctx;
      const a = z.placeItemAt('chair', 0, 0);
      ctx.setActiveItem(a);
      const r0 = a.rotation;
      ctx.rotateSelected(Math.PI / 4);
      const r1 = a.rotation;
      ctx.undo(); const afterUndo = a.rotation;
      ctx.redo(); const afterRedo = a.rotation;
      ctx.setActiveItem(a);
      const dup = ctx.duplicateActiveItem();
      const afterDup = z.state.placedItems.length;
      ctx.removePlacedItem(dup);
      const afterDelete = z.state.placedItems.length;
      ctx.undo(); const afterUndoDelete = z.state.placedItems.length;
      ctx.redo(); const afterRedoDelete = z.state.placedItems.length;
      return { r0, r1, afterUndo, afterRedo, afterDup, afterDelete, afterUndoDelete, afterRedoDelete, count: z.state.placedItems.length };
    });
    assert.ok(result.r1 > result.r0);
    assert.equal(result.afterUndo, result.r0);
    assert.equal(result.afterRedo, result.r1);
    assert.equal(result.afterDup, 2);
    assert.equal(result.afterDelete, 1);
    assert.equal(result.afterUndoDelete, 2);
    assert.equal(result.afterRedoDelete, 1);
    assert.deepEqual(errors, []);
  });
});

test('low quality reverts to procedural furniture and high quality restores GLB', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="low"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'disabled-low');
    const low = await page.evaluate(() => {
      const z = window.__zkr;
      let shared = 0; z.scene.traverse(o => { if (o.userData?.sharedGlb) shared++; });
      return { shared, status: z.state.glbStatus };
    });
    assert.equal(low.shared, 0);
    await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="high"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const high = await page.evaluate(() => {
      const z = window.__zkr;
      let shared = 0; z.scene.traverse(o => { if (o.userData?.sharedGlb) shared++; });
      return { shared, status: z.state.glbStatus };
    });
    assert.ok(high.shared > 0);
    assert.deepEqual(errors, []);
  });
});

test('disposal and repeated scene changes remain safe', async () => {
  await withGlb(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(async () => {
      const { initGlbModels } = await import('/js/glb.js');
      const z = window.__zkr;
      const api = initGlbModels({ THREE: z.THREE, scene: z.scene });
      api.dispose();
      api.dispose();
      const before = z.state.placedItems.length;
      z.placeItemAt('chair', 1, 1);
      z.placeItemAt('rect_table', 3, 0);
      const after = z.state.placedItems.length;
      z.state.placedItems.slice().forEach(i => z.ws.ctx.removePlacedItem(i));
      return { status: api.status, added: after - before, remaining: z.state.placedItems.length };
    });
    assert.equal(result.status, 'disposed');
    assert.equal(result.added, 2);
    assert.equal(result.remaining, 0);
    assert.deepEqual(errors, []);
  });
});

test('repeated quality switches do not accumulate geometry and keep cached GLB restoration', async () => {
  await withGlb(async ({ page, errors }) => {
    const glbRequestCount = () => page.evaluate(() =>
      performance.getEntriesByType('resource').filter(entry => entry.name.includes('.glb')).length);
    const settle = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const setHigh = async () => {
      await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="high"]')?.click());
      await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready' && window.__zkr.state.quality === 'high');
    };
    const setLow = async () => {
      await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="low"]')?.click());
      await page.waitForFunction(() => window.__zkr.state.glbStatus === 'disabled-low' && window.__zkr.state.quality === 'low');
    };
    const snapshot = () => page.evaluate(() => {
      const z = window.__zkr;
      const hasGlb = (group) => { let found = false; group.traverse(o => { if (o.userData?.sharedGlb) found = true; }); return found; };
      let chairs = 0, glbChairs = 0, tables = 0, glbTables = 0, shared = 0;
      z.scene.traverse(o => {
        if (o.userData?.sharedGlb) shared++;
        if (o.userData?.glbType === 'chair') { chairs++; if (hasGlb(o)) glbChairs++; }
        if (o.userData?.glbType === 'rect_table') { tables++; if (hasGlb(o)) glbTables++; }
      });
      return { geometries: z.renderer.info.memory.geometries, status: z.state.glbStatus, chairs, glbChairs, tables, glbTables, shared };
    });
    const liveDisposedCount = () => page.evaluate(() => {
      const z = window.__zkr;
      let count = 0;
      z.scene.traverse(o => { if (o.geometry && window.__disposedGeometries.has(o.geometry)) count++; });
      return count;
    });

    await page.waitForFunction(() => window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    await page.evaluate(() => window.__zkr.loadTemplate('restaurant'));
    await page.waitForTimeout(500);
    await setHigh();
    await settle();

    // Record geometry disposals during the switch cycles without changing app code.
    await page.evaluate(() => {
      const z = window.__zkr;
      window.__disposedGeometries = new WeakSet();
      const original = z.THREE.BufferGeometry.prototype.dispose;
      z.THREE.BufferGeometry.prototype.dispose = function () {
        window.__disposedGeometries.add(this);
        return original.call(this);
      };
    });

    const requestsBefore = await glbRequestCount();
    const initial = await snapshot();

    for (let cycle = 0; cycle < 5; cycle++) {
      await setLow();
      const low = await snapshot();
      assert.ok(low.chairs > 0 && low.tables > 0, 'procedural furniture should remain in the scene');
      assert.equal(low.shared, 0, 'low quality must not reference GLB meshes');
      assert.equal(low.glbChairs, 0, 'low quality chairs must be procedural');
      assert.equal(low.glbTables, 0, 'low quality tables must be procedural');
      await setHigh();
      const high = await snapshot();
      assert.equal(high.glbChairs, high.chairs, 'high quality must restore GLB chairs');
      assert.equal(high.glbTables, high.tables, 'high quality must restore GLB tables');
      assert.ok(high.shared > 0, 'high quality must reference GLB meshes');
    }

    await setHigh(); // guard against adaptive downgrade during the last sample
    await settle();
    const after = await snapshot();
    assert.ok(Math.abs(after.geometries - initial.geometries) <= 24,
      `geometry count grew from ${initial.geometries} to ${after.geometries} across five cycles`);
    assert.equal(await glbRequestCount(), requestsBefore, 'cached restoration must not request GLB files again');
    assert.equal(await liveDisposedCount(), 0, 'no live object may reference a disposed geometry');

    // Removal, undo and redo must stay safe for shared GLB resources.
    const beforeRemoval = (await snapshot()).geometries;
    await page.evaluate(() => window.__zkr.ws.ctx.removePlacedItem(window.__zkr.state.placedItems[0]));
    await settle();
    const afterRemove = (await snapshot()).geometries;
    await page.evaluate(() => window.__zkr.ws.ctx.undo());
    await settle();
    const afterUndo = (await snapshot()).geometries;
    await page.evaluate(() => window.__zkr.ws.ctx.redo());
    await settle();
    const afterRedo = (await snapshot()).geometries;
    assert.ok(afterRemove <= beforeRemoval, 'removing furniture must not increase geometry count');
    assert.ok(afterRedo <= afterUndo + 24, 'redo must not leak geometry');
    assert.equal(await liveDisposedCount(), 0, 'no live object may reference a disposed geometry after editing');
    assert.deepEqual(errors, []);
  });
});
