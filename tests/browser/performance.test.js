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

async function withPage(fn, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript(() => {
    try { localStorage.setItem('zkr-atelier-welcome-seen-v1', '1'); } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://fonts.gstatic.com/**', route => route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }));
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  await page.waitForTimeout(250);
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

test('T1: stationary selected item skips per-frame toolbar layout reads and style writes, yet tracks orbit', async () => {
  await withPage(async ({ page, errors }) => {
    await page.evaluate(() => {
      const first = window.__zkr.state.placedItems[0];
      window.__zkr.ws.ctx.setActiveItem(first);
    });
    await page.waitForTimeout(80);

    // Spy on toolbar & dimensionLabel DOM/style mutations while stationary
    const idleCounts = await page.evaluate(() => new Promise((resolve) => {
      const tb = document.getElementById('contextToolbar');
      const dl = document.getElementById('dimensionLabel');
      let mutations = 0;
      const obs = new MutationObserver(() => { mutations++; });
      obs.observe(tb, { attributes: true, attributeFilter: ['style', 'class'] });
      if (dl) obs.observe(dl, { attributes: true, attributeFilter: ['style', 'class'], characterData: true, childList: true });

      let frames = 0;
      function step() {
        frames++;
        if (frames < 15) requestAnimationFrame(step);
        else {
          obs.disconnect();
          resolve({ mutations, left: tb.style.left, top: tb.style.top });
        }
      }
      requestAnimationFrame(step);
    }));
    assert.equal(idleCounts.mutations, 0, 'no per-frame toolbar/dimension DOM mutations when stationary');

    // Orbit camera -> toolbar position should update
    await page.mouse.move(720, 450);
    await page.mouse.down();
    await page.mouse.move(880, 410, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const afterOrbit = await page.evaluate(() => {
      const tb = document.getElementById('contextToolbar');
      return { left: tb.style.left, top: tb.style.top, visible: tb.classList.contains('visible') };
    });
    assert.equal(afterOrbit.visible, true);
    assert.notEqual(afterOrbit.left, idleCounts.left, 'toolbar tracks camera orbit');
    assert.deepEqual(errors, []);
  });
});

test('T2: day/night progression preserves timeAuto and city scale transitions', async () => {
  await withPage(async ({ page, errors }) => {
    const t0 = await page.evaluate(() => window.__zkr.state.cityTime);
    await page.waitForTimeout(220);
    const t1 = await page.evaluate(() => window.__zkr.state.cityTime);
    assert.notEqual(t1, t0, 'cityTime advances when timeAuto is true');

    // Switch to city scale and back to interior
    await page.evaluate(() => window.__zkr.ws.ctx.setCityScale('city'));
    await page.waitForTimeout(150);
    const inCity = await page.evaluate(() => window.__zkr.state.cityScale);
    assert.equal(inCity, 'city');

    await page.evaluate(() => window.__zkr.ws.ctx.setCityScale('interior'));
    await page.waitForTimeout(150);
    const backInterior = await page.evaluate(() => window.__zkr.state.cityScale);
    assert.equal(backInterior, 'interior');
    assert.deepEqual(errors, []);
  });
});

test('T3: OutlinePass is skipped when nothing is selected and enabled on selection', async () => {
  await withPage(async ({ page, errors }) => {
    const whenEmpty = await page.evaluate(() => ({
      selectedCount: window.__zkr.outlinePass.selectedObjects.length,
      outlineEnabled: window.__zkr.outlinePass.enabled,
    }));
    assert.equal(whenEmpty.selectedCount, 0);
    assert.equal(whenEmpty.outlineEnabled, false);

    await page.evaluate(() => {
      const first = window.__zkr.state.placedItems[0];
      window.__zkr.ws.ctx.setActiveItem(first);
    });
    await page.waitForTimeout(80);
    const whenSelected = await page.evaluate(() => ({
      selectedCount: window.__zkr.outlinePass.selectedObjects.length,
      outlineEnabled: window.__zkr.outlinePass.enabled,
    }));
    assert.equal(whenSelected.selectedCount, 1);
    assert.equal(whenSelected.outlineEnabled, true);

    await page.evaluate(() => window.__zkr.ws.ctx.deselectActiveItem());
    await page.waitForTimeout(80);
    const afterDeselect = await page.evaluate(() => ({
      selectedCount: window.__zkr.outlinePass.selectedObjects.length,
      outlineEnabled: window.__zkr.outlinePass.enabled,
    }));
    assert.equal(afterDeselect.selectedCount, 0);
    assert.equal(afterDeselect.outlineEnabled, false);
    assert.deepEqual(errors, []);
  });
});

test('T4: frozen-time lighting refreshes interior lamps after a city round trip', async () => {
  await withPage(async ({ page, errors }) => {
    // Freeze the day/night driver so the lighting cache key stops changing
    // every frame — this is the state where a stale key would be visible.
    await page.evaluate(() => {
      const s = window.__zkr.state;
      s.timeAuto = false;
      s.lightPreset = 'live';
    });
    await page.waitForTimeout(300);
    // In city scale the per-frame lamp variation loop owns the lamp emissives;
    // returning to interior must hand them back to the interior lighting block.
    await page.evaluate(() => window.__zkr.ws.ctx.setCityScale('city'));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__zkr.ws.ctx.setCityScale('interior'));
    await page.waitForTimeout(300);
    const res = await page.evaluate(() => {
      const s = window.__zkr.state;
      const daylight = Math.max(0.04, Math.sin(((s.cityTime - 6) / 12) * Math.PI));
      const expected = 0.22 + (1 - daylight) * 1.18;
      let lampCount = 0, mismatches = 0, maxDelta = 0;
      window.__zkr.scene.traverse(o => {
        const g = o.userData && o.userData.glowMat;
        if (!g) return;
        lampCount++;
        const d = Math.abs(g.emissiveIntensity - expected);
        if (d > maxDelta) maxDelta = d;
        if (d > 1e-6) mismatches++;
      });
      return { lampCount, mismatches, maxDelta, cityScale: s.cityScale, timeAuto: s.timeAuto };
    });
    assert.equal(res.cityScale, 'interior');
    assert.equal(res.timeAuto, false);
    assert.ok(res.lampCount > 0, 'scene exposes street lamps');
    assert.equal(res.mismatches, 0, `every lamp back at the frozen interior value (max delta ${res.maxDelta.toFixed(4)})`);
    assert.deepEqual(errors, []);
  });
});
