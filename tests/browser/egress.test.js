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

async function withApp(fn) {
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
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

test('egress overlay renders geometry-derived paths and updates on obstacle add/move/rotate/undo/reload', async () => {
  await withApp(async ({ page, errors }) => {
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItem('chair', new z.THREE.Vector3(-4, 0, 4), 0, { skipAnim: true });
    });
    const baseDist = await page.evaluate(() => window.__zkr.state.egress.maxDistance);
    assert.ok(baseDist > 8.5, `expected realistic baseline distance, got ${baseDist}`);

    // Toggle egress overlay on -> verify 3D egressGroup is mounted with route meshes.
    await page.click('#fireSafetyBtn');
    const vis1 = await page.evaluate(() => ({
      active: window.__zkr.state.fireSafety,
      children: window.__zkr.egressGroup?.children.length || 0,
      routes: window.__zkr.state.egress.routes.length,
    }));
    assert.equal(vis1.active, true);
    assert.ok(vis1.children > 0);
    assert.equal(vis1.routes, 1);

    // Add a partition blocking the straight path -> distance must increase.
    const partId = await page.evaluate(() => {
      const z = window.__zkr;
      const p = z.placeItem('partition', new z.THREE.Vector3(1.0, 0, 3.8), Math.PI / 2, { skipAnim: true });
      return p.id;
    });
    const withObstacle = await page.evaluate(() => window.__zkr.state.egress.maxDistance);
    assert.ok(withObstacle > baseDist + 0.1, `detour (${withObstacle}) should exceed baseline (${baseDist})`);

    // Move partition out of the way -> distance drops back.
    await page.evaluate((id) => {
      const z = window.__zkr;
      const p = z.state.placedItems.find(i => i.id === id);
      z.ws.ctx.setItemPositionChecked(p, 1.0, -2.0);
    }, partId);
    const afterMove = await page.evaluate(() => window.__zkr.state.egress.maxDistance);
    assert.ok(afterMove < withObstacle - 0.1, `moved obstacle (${afterMove}) should shorten route vs ${withObstacle}`);

    // Rotate partition back across aisle -> verify egress refreshes.
    await page.evaluate((id) => {
      const z = window.__zkr;
      const p = z.state.placedItems.find(i => i.id === id);
      z.ws.ctx.setItemPositionChecked(p, 1.0, 3.8);
      z.ws.ctx.setItemRotationRad(p, 0);
    }, partId);
    const afterRotate = await page.evaluate(() => window.__zkr.state.egress.maxDistance);
    assert.ok(Number.isFinite(afterRotate));

    // Undo rotation -> restores detour distance.
    await page.click('#undoBtn');
    const afterUndo = await page.evaluate(() => window.__zkr.state.egress.maxDistance);
    assert.ok(afterUndo > baseDist + 0.1);

    // Wait for localStorage save & reload -> egress analysis restores identically.
    await page.waitForTimeout(700);
    await page.reload();
    await page.waitForFunction(() => !!window.__zkr);
    const afterReload = await page.evaluate(() => window.__zkr.state.egress.maxDistance);
    assert.ok(Math.abs(afterReload - afterUndo) < 1e-6);

    // Toggle egress overlay off & on repeatedly -> no geometry leak.
    const geoBefore = await page.evaluate(() => window.__zkr.renderer.info.memory.geometries);
    for (let i = 0; i < 4; i++) {
      await page.click('#fireSafetyBtn');
      await page.click('#fireSafetyBtn');
    }
    const geoAfter = await page.evaluate(() => window.__zkr.renderer.info.memory.geometries);
    assert.equal(geoAfter, geoBefore, 'toggling egress overlay must dispose geometries cleanly');
    assert.deepEqual(errors, []);
  });
});

test('blocked exit, unreachable areas, capacity independence, and HTML/PDF report parity', async () => {
  await withApp(async ({ page, errors }) => {
    // 1. Blocked exit: place a table directly across the main east exit.
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItemAt('chair', -2, 0);
      z.placeItemAt('rect_table', 5.4, 4.0, Math.PI / 2);
    });
    const blocked = await page.evaluate(() => ({
      status: window.__zkr.state.egress.status,
      blockedExits: window.__zkr.state.egress.blockedExits,
      uiStatus: document.getElementById('egressStatus').textContent.trim(),
      uiCard: document.getElementById('complianceEgressValue').textContent.trim(),
    }));
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual(blocked.blockedExits, ['main-east']);
    assert.equal(blocked.uiStatus, 'Blocked');
    assert.equal(blocked.uiCard, 'Blocked');

    // 2. Unreachable area: open exit, enclose one chair in NW corner, keep another chair open.
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItemAt('chair', 2.0, 2.0);
      z.placeItemAt('chair', -4.8, -3.8);
      z.placeItemAt('partition', -3.5, -3.8, Math.PI / 2);
      z.placeItemAt('partition', -4.7, -2.5, 0);
    });
    const warn = await page.evaluate(() => ({
      status: window.__zkr.state.egress.status,
      unreachable: window.__zkr.state.egress.unreachableIds.length,
      uiStatus: document.getElementById('egressStatus').textContent.trim(),
    }));
    assert.equal(warn.status, 'warning');
    assert.equal(warn.unreachable, 1);
    assert.equal(warn.uiStatus, 'Warning');

    // 3. Capacity independence + HTML & PDF report parity.
    const reportCheck = await page.evaluate(async () => {
      const { buildReport, reportHtml, reportPdf } = await import('/js/report.js');
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      for (let i = 0; i < 15; i++) z.placeItemAt('sofa', -4 + (i % 4) * 2, -3 + Math.floor(i / 4) * 2);
      const r = buildReport(z.ws.ctx);
      const html = reportHtml(r);
      const pdfTexts = [];
      const fakePdf = {
        internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
        setFillColor() {}, setDrawColor() {}, setTextColor() {}, setLineWidth() {}, setLineDashPattern() {},
        setFont() {}, setFontSize() {}, rect() {}, line() {}, lines() {}, circle() {}, addPage() {}, setPage() {},
        getNumberOfPages: () => 1,
        splitTextToSize: (s) => [String(s)],
        text(s) { pdfTexts.push(Array.isArray(s) ? s.join(' ') : String(s)); },
        save() {},
      };
      reportPdf(r, function FakeJsPDF() { return fakePdf; });
      return {
        egressStatus: z.state.egress.status,
        overCap: r.status.overCap,
        uiCap: document.getElementById('complianceCapacityValue').textContent.trim(),
        uiEgress: document.getElementById('egressStatus').textContent.trim(),
        htmlHasClearAdvisory: /Fire egress \(advisory\)<\/td><td[^>]*>Clear \(advisory\)/.test(html),
        pdfHasClearAdvisory: pdfTexts.some(t => /Clear \(advisory\)/.test(t)),
        pdfHasAdvisoryNote: pdfTexts.some(t => /Not a certified fire-safety approval/i.test(t)),
      };
    });
    assert.equal(reportCheck.overCap, true);
    assert.match(reportCheck.uiCap, /over limit/i);
    assert.equal(reportCheck.egressStatus, 'clear');
    assert.equal(reportCheck.uiEgress, 'Clear (advisory)');
    assert.equal(reportCheck.htmlHasClearAdvisory, true);
    assert.equal(reportCheck.pdfHasClearAdvisory, true);
    assert.equal(reportCheck.pdfHasAdvisoryNote, true);
    assert.deepEqual(errors, []);
  });
});
