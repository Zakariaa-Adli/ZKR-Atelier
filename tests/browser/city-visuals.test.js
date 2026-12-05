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

async function withCity(fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('https://fonts.googleapis.com/**', route => route.abort());
  await context.route('https://fonts.gstatic.com/**', route => route.abort());
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('requestfailed', request => failed.push(request.url()));
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  try {
    await fn({ page, errors, failed });
  } finally {
    await context.close();
  }
}

test('city builds instanced greenery and varied facade materials', async () => {
  await withCity(async ({ page, errors }) => {
    const result = await page.evaluate(() => {
      const z = window.__zkr;
      let meshes = 0, instances = 0;
      z.scene.traverse(object => {
        if (object.isInstancedMesh && object.parent?.name === 'instancedCityGreenery') {
          meshes++;
          instances += object.count;
        }
      });
      return { stats: z.cityVisuals, meshes, instances };
    });
    assert.ok(result.stats.greeneryInstances > 0, 'greenery should be instanced');
    assert.ok(result.meshes >= 3, 'trunk and canopy clusters should be batched');
    assert.equal(result.instances, result.stats.greeneryInstances * 4);
    assert.ok(result.stats.facadeMaterials > 1, 'facades should use varied cached materials');
    assert.deepEqual(errors, []);
  });
});

test('SMAA is gated by quality tier and postFX stays stable', async () => {
  await withCity(async ({ page, errors, failed }) => {
    const setQuality = async (tier) => {
      await page.evaluate(t => document.querySelector(`#qualityDropdownMenu button[data-quality="${t}"]`)?.click(), tier);
      await page.waitForFunction(t => window.__zkr.state.quality === t, tier);
      return page.evaluate(() => window.__zkr.smaaPass.enabled);
    };
    const high = await setQuality('high');
    assert.equal(high, true);
    const low = await setQuality('low');
    assert.equal(low, false);
    const restored = await setQuality('high');
    assert.equal(restored, true);
    assert.deepEqual(errors, []);
    assert.deepEqual(failed.filter(url => !url.includes('fonts.google')), []);
  });
});

test('city visual resources dispose idempotently and detach scene greenery', async () => {
  await withCity(async ({ page, errors }) => {
    const result = await page.evaluate(async () => {
      const { disposeCityVisuals, getCityVisualsStats } = await import('/js/city-visuals.js');
      const z = window.__zkr;
      const before = getCityVisualsStats();
      const attachedBefore = !!z.scene.getObjectByName('instancedCityGreenery');
      disposeCityVisuals();
      disposeCityVisuals();
      const attachedAfter = !!z.scene.getObjectByName('instancedCityGreenery');
      return { before, after: getCityVisualsStats(), attachedBefore, attachedAfter };
    });
    assert.equal(result.attachedBefore, true);
    assert.equal(result.attachedAfter, false, 'disposal must detach greenery from scene before releasing resources');
    assert.ok(result.before.managedResources > 0);
    assert.equal(result.after.managedResources, 0);
    assert.equal(result.after.facadeMaterials, 0);
    assert.equal(result.after.greeneryInstances, 0);
    assert.deepEqual(errors, []);
  });
});

test('rebuilding greenery replaces prior group without duplicating objects or disposing shared facade materials', async () => {
  await withCity(async ({ page, errors }) => {
    const result = await page.evaluate(async () => {
      const { buildInstancedGreenery, getCityVisualsStats } = await import('/js/city-visuals.js');
      const z = window.__zkr;
      const before = getCityVisualsStats();
      const parent = z.scene.getObjectByName('instancedCityGreenery')?.parent;
      const next = buildInstancedGreenery({ THREE: z.THREE, specs: [{ x: 0, z: 0, scale: 1 }, { x: 2, z: 2, scale: 1 }] });
      parent.add(next);
      const after = getCityVisualsStats();
      let greeneryGroups = 0;
      z.scene.traverse(obj => { if (obj.name === 'instancedCityGreenery') greeneryGroups++; });
      return { before, after, greeneryGroups, pbrStatus: z.state.pbrStatus };
    });
    assert.equal(result.greeneryGroups, 1, 'replacing greenery must not leave duplicate groups in scene');
    assert.equal(result.after.greeneryInstances, 2);
    assert.equal(result.after.facadeMaterials, result.before.facadeMaterials, 'facade materials must remain cached');
    assert.equal(result.after.managedResources, result.before.managedResources, 'greenery replacement must not leak resources');
    assert.notEqual(result.pbrStatus, 'disposed');
    assert.deepEqual(errors, []);
  });
});
