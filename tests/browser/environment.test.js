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

async function withEnv(fn, { blockHdri = false, gateHdri = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let requested, gateOpen, finished;
  const hdriRequested = new Promise(resolve => { requested = resolve; });
  const hdriGate = new Promise(resolve => { gateOpen = resolve; });
  const hdriFinished = new Promise(resolve => { finished = resolve; });
  if (gateHdri) {
    await context.route('**/studio_small_08_1k.hdr', async (route) => {
      requested();
      await hdriGate;
      if (gateHdri === 'abort') await route.abort();
      else await route.continue();
      finished();
    });
  } else if (blockHdri) await context.route('**/studio_small_08_1k.hdr', route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  try {
    await fn({
      page, errors,
      hdriRequested,
      releaseHdri: () => gateOpen(),
      hdriFinished,
    });
  } finally {
    await context.close();
  }
}

test('HDRI environment loads without changing the visible background and initializes once', async () => {
  await withEnv(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(async () => {
      const { initEnvironment } = await import('/js/environment.js');
      const z = window.__zkr;
      const first = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      const second = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      return {
        sameInstance: first === second,
        hasEnvironment: !!z.scene.environment,
        hasBackground: !!z.scene.background,
        status: z.state.environmentStatus,
        exposure: z.renderer.toneMappingExposure,
        texture: !!first.texture,
      };
    });
    assert.equal(result.sameInstance, true);
    assert.equal(result.hasEnvironment, true);
    assert.equal(result.hasBackground, false);
    assert.equal(result.status, 'ready');
    assert.equal(result.texture, true);
    assert.ok(result.exposure > 0.9 && result.exposure < 1.05);
    assert.deepEqual(errors, []);
  });
});

test('low quality disables environment lighting and higher quality restores it', async () => {
  await withEnv(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'ready', null, { timeout: 20000 });
    const before = await page.evaluate(() => window.__zkr.renderer.toneMappingExposure);
    await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="low"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'disabled-low');
    const low = await page.evaluate(() => ({ env: !!window.__zkr.scene.environment, exposure: window.__zkr.renderer.toneMappingExposure }));
    assert.equal(low.env, false);
    assert.equal(low.exposure, 1.05);
    await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="high"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'ready');
    const high = await page.evaluate(() => ({ env: !!window.__zkr.scene.environment, exposure: window.__zkr.renderer.toneMappingExposure }));
    assert.equal(high.env, true);
    assert.equal(high.exposure, before);
    assert.deepEqual(errors, []);
  });
});

test('blocked HDRI falls back to original lighting and the app stays usable', async () => {
  await withEnv(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'fallback', null, { timeout: 20000 });
    const state = await page.evaluate(() => {
      const z = window.__zkr;
      const result = { env: !!z.scene.environment, exposure: z.renderer.toneMappingExposure, status: z.state.environmentStatus };
      const before = z.state.placedItems.length;
      z.placeItemAt('chair', 0, 0);
      result.placed = z.state.placedItems.length - before;
      return result;
    });
    assert.equal(state.env, false);
    assert.equal(state.status, 'fallback');
    assert.equal(state.exposure, 1.05);
    assert.equal(state.placed, 1);
    assert.deepEqual(errors, []);
  }, { blockHdri: true });
});

test('disposing the environment restores exposure and releases the texture', async () => {
  await withEnv(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(async () => {
      const { initEnvironment } = await import('/js/environment.js');
      const z = window.__zkr;
      const api = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      api.dispose();
      return {
        env: !!z.scene.environment,
        texture: api.texture,
        status: api.status,
        exposure: z.renderer.toneMappingExposure,
      };
    });
    assert.equal(result.env, false);
    assert.equal(result.texture, null);
    assert.equal(result.status, 'disposed');
    assert.equal(result.exposure, 1.05);
    assert.deepEqual(errors, []);
  });
});

test('disposal during a pending HDRI request keeps the disposed status after a late failure', async () => {
  await withEnv(async ({ page, errors, hdriRequested, releaseHdri, hdriFinished }) => {
    await hdriRequested; // request is now in flight, held by the route gate
    const disposed = await page.evaluate(async () => {
      const { initEnvironment } = await import('/js/environment.js');
      const z = window.__zkr;
      const api = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      api.dispose();
      return { status: api.status, env: !!z.scene.environment, exposure: z.renderer.toneMappingExposure };
    });
    assert.equal(disposed.status, 'disposed');
    assert.equal(disposed.env, false);
    assert.equal(disposed.exposure, 1.05);
    releaseHdri(); // fail the request only after disposal
    await hdriFinished;
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0))); // flush error callback
    const afterLateError = await page.evaluate(() => ({
      status: window.__zkr.state.environmentStatus,
      env: !!window.__zkr.scene.environment,
      exposure: window.__zkr.renderer.toneMappingExposure,
    }));
    assert.equal(afterLateError.status, 'disposed');
    assert.equal(afterLateError.env, false);
    assert.equal(afterLateError.exposure, 1.05);
    assert.deepEqual(errors, []);
  }, { gateHdri: 'abort' });
});

test('repeated disposal is safe and idempotent', async () => {
  await withEnv(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(async () => {
      const { initEnvironment } = await import('/js/environment.js');
      const z = window.__zkr;
      const api = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      api.dispose();
      api.dispose();
      return {
        status: api.status,
        texture: api.texture,
        env: !!z.scene.environment,
        exposure: z.renderer.toneMappingExposure,
      };
    });
    assert.equal(result.status, 'disposed');
    assert.equal(result.texture, null);
    assert.equal(result.env, false);
    assert.equal(result.exposure, 1.05);
    assert.deepEqual(errors, []);
  });
});

test('environment can be reinitialized after disposal', async () => {
  await withEnv(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'ready', null, { timeout: 20000 });
    const initial = await page.evaluate(async () => {
      const { initEnvironment } = await import('/js/environment.js');
      const z = window.__zkr;
      const first = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      first.dispose();
      const second = initEnvironment({ THREE: z.THREE, scene: z.scene, renderer: z.renderer });
      window.__reinitApi = second;
      return { differentInstance: first !== second, status: second.status };
    });
    assert.equal(initial.differentInstance, true);
    assert.equal(initial.status, 'loading');
    await page.waitForFunction(() => window.__reinitApi?.status === 'ready', null, { timeout: 20000 });
    const restored = await page.evaluate(() => {
      const z = window.__zkr;
      const api = window.__reinitApi;
      return { status: api.status, texture: !!api.texture, env: !!z.scene.environment };
    });
    assert.equal(restored.status, 'ready');
    assert.equal(restored.texture, true);
    assert.equal(restored.env, true);
    assert.deepEqual(errors, []);
  });
});

test('PMREM generation failure restores exposure and original material intensities', async () => {
  await withEnv(async ({ page, errors, hdriRequested, releaseHdri, hdriFinished }) => {
    await hdriRequested; // HDRI bytes are held before PMREM generation
    const original = await page.evaluate(() => {
      const z = window.__zkr;
      const values = [];
      z.scene.traverse(object => {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => { if (material && 'envMapIntensity' in material) values.push(material.envMapIntensity); });
      });
      window.__origEnvIntensity = values[0];
      return { count: values.length, baseline: values[0] };
    });
    assert.ok(original.count > 0);
    await page.evaluate(() => {
      const z = window.__zkr;
      z.THREE.PMREMGenerator.prototype.fromEquirectangular = function () { throw new Error('forced PMREM failure'); };
    });
    releaseHdri(); // let the HDRI load so the forced PMREM failure fires
    await hdriFinished;
    await page.waitForFunction(() => window.__zkr.state.environmentStatus === 'fallback', null, { timeout: 20000 });
    const after = await page.evaluate(() => {
      const z = window.__zkr;
      const values = [];
      z.scene.traverse(object => {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => { if (material && 'envMapIntensity' in material) values.push(material.envMapIntensity); });
      });
      return { exposure: z.renderer.toneMappingExposure, env: !!z.scene.environment, restored: values.every(v => v === window.__origEnvIntensity) };
    });
    assert.equal(after.exposure, 1.05);
    assert.equal(after.env, false);
    assert.equal(after.restored, true);
    assert.deepEqual(errors, []);
  }, { gateHdri: 'continue' });
});
