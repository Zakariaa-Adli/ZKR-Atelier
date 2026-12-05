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
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    try { localStorage.setItem('zkr-atelier-welcome-seen-v1', '1'); } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  // Top-down view makes world-to-screen projection deterministic.
  await page.evaluate(() => window.__zkr.ws.ctx.transitionToView('top'));
  await page.waitForFunction(() => window.__zkr.state.view === 'top');
  await page.waitForTimeout(1250);
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

async function screenPoint(page, x, z) {
  return page.evaluate(({ x, z }) => {
    const zk = window.__zkr;
    const p = new zk.THREE.Vector3(x, 0, z).project(zk.camera);
    const r = zk.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
  }, { x, z });
}

const clearRoom = (page) => page.evaluate(() => document.getElementById('clearBtn').click());

test('pointer placement snaps to the 0.25 m grid and nearest wall; preview matches final', async () => {
  await withPage(async ({ page, errors }) => {
    await clearRoom(page);
    await page.evaluate(() => window.__zkr.selectItem('chair'));
    const target = await screenPoint(page, 1.13, -4.9);
    await page.mouse.move(target.x, target.y);
    const preview = await page.evaluate(() => ({
      spot: { ...window.__zkr.ghostSpot },
      invalid: window.__zkr.ghostInvalid,
    }));
    assert.equal(preview.invalid, false);
    assert.equal(preview.spot.x, 1.25, 'x should snap to the nearest 0.25 m grid line');
    assert.ok(preview.spot.z > -5 && preview.spot.z < -4, 'z should align to the north wall');

    await page.mouse.click(target.x, target.y);
    const placed = await page.evaluate(() => {
      const items = window.__zkr.state.placedItems;
      return { count: items.length, pos: { ...items[items.length - 1].position } };
    });
    assert.equal(placed.count, 1);
    assert.ok(Math.abs(placed.pos.x - preview.spot.x) < 1e-6, 'final x must equal preview x');
    assert.ok(Math.abs(placed.pos.z - preview.spot.z) < 1e-6, 'final z must equal preview z');
    assert.deepEqual(errors, []);
  });
});

test('snapping can be disabled and the toggle is exposed to the command palette', async () => {
  await withPage(async ({ page, errors }) => {
    await clearRoom(page);
    const available = await page.evaluate(() => {
      const zk = window.__zkr;
      zk.__actions = zk.ws.ctx.__actions; // set by initWorkspace in debug mode
      return {
        enabledBefore: zk.snapEnabled,
        command: zk.ws.ctx.__palette?.commands().some(c => /snapping/i.test(c.title)),
      };
    });
    assert.equal(available.enabledBefore, true, 'snapping should be on by default');
    assert.equal(available.command, true);

    await page.evaluate(() => window.__zkr.toggleSnap(false));
    await page.evaluate(() => window.__zkr.selectItem('chair'));
    const target = await screenPoint(page, 1.13, -3.73);
    await page.mouse.move(target.x, target.y);
    const preview = await page.evaluate(() => ({ ...window.__zkr.ghostSpot }));
    assert.ok(Math.abs(preview.x - 1.13) < 0.01, 'free placement must keep the raw x');
    assert.ok(Math.abs(preview.z + 3.73) < 0.01, 'free placement must keep the raw z');
    await page.mouse.click(target.x, target.y);
    const placed = await page.evaluate(() => ({ ...window.__zkr.state.placedItems.at(-1).position }));
    assert.ok(Math.abs(placed.x - preview.x) < 1e-6);
    assert.ok(Math.abs(placed.z - preview.z) < 1e-6);
    await page.evaluate(() => window.__zkr.toggleSnap(true));
    assert.deepEqual(errors, []);
  });
});

test('numeric edits and rotated items re-run wall snapping through validation', async () => {
  await withPage(async ({ page, errors }) => {
    await clearRoom(page);
    const result = await page.evaluate(() => {
      const zk = window.__zkr;
      const item = zk.placeItem('chair', new zk.THREE.Vector3(0, 0, 0), 0, { skipAnim: true });
      const moved = zk.ws.ctx.setItemPositionChecked(item, 2.13, 4.9);
      const south = { ...item.position };
      const rotated = zk.ws.ctx.setItemRotationRad(item, Math.PI / 2);
      const movedRotated = zk.ws.ctx.setItemPositionChecked(item, -5.9, 2.13);
      const west = { ...item.position };
      const expectedSouth = zk.resolvePlacement(2.13, 4.9, item.footprintRadius, { ...item, rotation: 0 });
      const expectedWest = zk.resolvePlacement(-5.9, 2.13, item.footprintRadius, item);
      return { moved: moved.ok, rotated: rotated.ok, movedRotated: movedRotated.ok, south, west, expectedSouth, expectedWest };
    });
    assert.equal(result.moved, true);
    assert.equal(result.rotated, true);
    assert.equal(result.movedRotated, true);
    assert.ok(Math.abs(result.south.x - result.expectedSouth.x) < 1e-6);
    assert.ok(Math.abs(result.south.z - result.expectedSouth.z) < 1e-6);
    assert.ok(Math.abs(result.west.x - result.expectedWest.x) < 1e-6);
    assert.ok(Math.abs(result.west.z - result.expectedWest.z) < 1e-6);
    assert.deepEqual(errors, []);
  });
});

test('dragging an existing item uses the same snapping rules', async () => {
  await withPage(async ({ page, errors }) => {
    await clearRoom(page);
    const itemId = await page.evaluate(() => {
      const zk = window.__zkr;
      const item = zk.placeItem('chair', new zk.THREE.Vector3(0, 0, 0), 0, { skipAnim: true });
      zk.ws.ctx.setActiveItem(item);
      zk.ws.ctx.armMoveSelected();
      return item.id;
    });
    const from = await screenPoint(page, 0, 0);
    const to = await screenPoint(page, 2.13, -4.9);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
    const result = await page.evaluate((id) => {
      const zk = window.__zkr;
      const item = zk.state.placedItems.find(i => i.id === id);
      return { pos: { ...item.position }, expected: zk.resolvePlacement(2.13, -4.9, item.footprintRadius, item) };
    }, itemId);
    // Pixel-space projection quantises the raw drag point slightly, so assert
    // the invariant (x on the 0.25 m grid) rather than the exact requested raw x.
    assert.ok(Math.abs(result.pos.x / 0.25 - Math.round(result.pos.x / 0.25)) < 1e-6,
      `drag x must land on the 0.25 m grid: ${JSON.stringify(result)}`);
    assert.ok(Math.abs(result.pos.z - result.expected.z) < 1e-6, `drag z must be snapped to the wall: ${JSON.stringify(result)}`);
    assert.deepEqual(errors, []);
  });
});

test('an invalid snapped preview cannot be committed and does not duplicate furniture', async () => {
  await withPage(async ({ page, errors }) => {
    await clearRoom(page);
    await page.evaluate(() => {
      const zk = window.__zkr;
      zk.placeItem('chair', new zk.THREE.Vector3(1.13, 0, -4.9), 0, { skipAnim: true });
      zk.selectItem('chair');
    });
    const target = await screenPoint(page, 1.13, -4.9);
    await page.mouse.move(target.x, target.y);
    const previewState = await page.evaluate(() => ({
      invalid: window.__zkr.ghostInvalid,
      spot: { ...window.__zkr.ghostSpot },
      items: window.__zkr.state.placedItems.map(i => ({ ...i.position })),
    }));
    assert.equal(previewState.invalid, true, `overlapping snapped preview must be invalid: ${JSON.stringify(previewState)}`);
    const before = await page.evaluate(() => window.__zkr.state.placedItems.length);
    await page.mouse.click(target.x, target.y);
    const after = await page.evaluate(() => window.__zkr.state.placedItems.length);
    assert.equal(after, before, 'invalid placement must not be committed');
    assert.deepEqual(errors, []);
  });
});
