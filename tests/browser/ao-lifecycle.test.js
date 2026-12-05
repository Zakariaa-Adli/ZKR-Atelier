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

const setQuality = async (page, tier) => {
  await page.evaluate(t => document.querySelector(`#qualityDropdownMenu button[data-quality="${t}"]`)?.click(), tier);
  await page.waitForFunction(t => window.__zkr.state.quality === t, tier);
  return page.evaluate(() => ({
    quality: window.__zkr.state.quality,
    ssao: window.__zkr.ssaoPass.enabled,
    gtao: window.__zkr.gtaoPass.enabled,
    smaa: window.__zkr.smaaPass.enabled,
    postFX: window.__zkr.state.postFX,
  }));
};

test('AO passes are tier-gated and never run simultaneously', async () => {
  await withPage(async ({ page, errors, failed }) => {
    const ultra = await setQuality(page, 'ultra');
    assert.equal(ultra.gtao, true, 'ultra should enable GTAO');
    assert.equal(ultra.ssao, false, 'SSAO must be disabled when GTAO is active');
    assert.equal(ultra.smaa, true);

    const high = await setQuality(page, 'high');
    assert.equal(high.gtao, false);
    assert.equal(high.ssao, true, 'high should keep the SSAO fallback');
    assert.equal(high.smaa, true);

    const medium = await setQuality(page, 'medium');
    assert.equal(medium.gtao, false);
    assert.equal(medium.ssao, true);
    assert.equal(medium.smaa, false);

    const low = await setQuality(page, 'low');
    assert.equal(low.gtao, false);
    assert.equal(low.ssao, false);
    assert.equal(low.smaa, false);

    await page.evaluate(() => document.getElementById('postFxToggleBtn')?.click());
    const off = await page.evaluate(() => ({
      ssao: window.__zkr.ssaoPass.enabled,
      gtao: window.__zkr.gtaoPass.enabled,
      smaa: window.__zkr.smaaPass.enabled,
    }));
    assert.deepEqual(off, { ssao: false, gtao: false, smaa: false });
    assert.deepEqual(errors, []);
    assert.deepEqual(failed.filter(url => !url.includes('fonts.google')), []);
  });
});

test('city resource counts stabilize across repeated quality and postFX cycles', async () => {
  await withPage(async ({ page, errors }) => {
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const snapshot = async () => {
      await settle();
      return page.evaluate(async () => {
        const { getCityVisualsStats } = await import('/js/city-visuals.js');
        const z = window.__zkr;
        let groups = 0, instances = 0;
        z.scene.traverse(object => {
          if (object.name === 'instancedCityGreenery') groups++;
          if (object.isInstancedMesh && object.parent?.name === 'instancedCityGreenery') instances += object.count;
        });
        return {
          geometries: z.renderer.info.memory.geometries,
          textures: z.renderer.info.memory.textures,
          city: getCityVisualsStats(),
          groups,
          instances,
        };
      });
    };

    await page.waitForFunction(() =>
      window.__zkr.state.environmentStatus === 'ready'
      && window.__zkr.state.pbrStatus === 'ready'
      && window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    await page.evaluate(() => window.__zkr.loadTemplate('restaurant'));
    // Warm up ultra once so lazy GTAO render targets are allocated in the baseline,
    // then return to high before tracking repeated quality cycles.
    await setQuality(page, 'ultra');
    await setQuality(page, 'high');
    await page.evaluate(() => {
      const z = window.__zkr;
      window.__disposedTextures = new WeakSet();
      const origDispose = z.THREE.Texture.prototype.dispose;
      z.THREE.Texture.prototype.dispose = function () {
        window.__disposedTextures.add(this);
        return origDispose.call(this);
      };
    });
    const initial = await snapshot();
    assert.equal(initial.groups, 1, 'greenery must be built once, not per scene switch');

    for (let i = 0; i < 4; i++) {
      for (const tier of ['low', 'high', 'low', 'ultra', 'low', 'high']) {
        await setQuality(page, tier);
      }
      await page.evaluate(() => document.getElementById('postFxToggleBtn')?.click());
      await page.evaluate(() => document.getElementById('postFxToggleBtn')?.click());
    }
    await setQuality(page, 'high');
    const after = await snapshot();
    const liveDisposedTex = await page.evaluate(() => {
      let count = 0;
      window.__zkr.scene.traverse(obj => {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          for (const slot of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
            if (m[slot] && window.__disposedTextures.has(m[slot])) count++;
          }
        }
      });
      return count;
    });

    assert.ok(Math.abs(after.geometries - initial.geometries) <= 24,
      `geometries grew from ${initial.geometries} to ${after.geometries}`);
    assert.ok(Math.abs(after.textures - initial.textures) <= 2,
      `textures grew from ${initial.textures} to ${after.textures}`);
    assert.equal(liveDisposedTex, 0, 'no live material may reference a disposed texture');
    assert.equal(after.city.managedResources, initial.city.managedResources);
    assert.equal(after.city.greeneryInstances, initial.city.greeneryInstances);
    assert.equal(after.groups, 1, 'quality cycles must not duplicate greenery');
    assert.equal(after.instances, initial.instances);
    assert.deepEqual(errors, []);
  });
});

test('removing PBR furniture and switching templates preserves shared PBR textures', async () => {
  await withPage(async ({ page, errors }) => {
    await page.waitForFunction(() =>
      window.__zkr.state.pbrStatus === 'ready'
      && window.__zkr.state.glbStatus === 'ready', null, { timeout: 20000 });
    const result = await page.evaluate(() => {
      const z = window.__zkr;
      let sharedWoodTex = null;
      z.scene.traverse(obj => {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!sharedWoodTex && m?.userData?.pbrKind === 'wood' && m.map) sharedWoodTex = m.map;
        }
      });
      let disposedShared = false;
      const origDispose = sharedWoodTex.dispose.bind(sharedWoodTex);
      sharedWoodTex.dispose = () => { disposedShared = true; return origDispose(); };

      const desk = z.placeItemAt('desk', 0, 0);
      z.ws.ctx.removePlacedItem(desk);
      z.loadTemplate('bakery');
      return {
        disposedShared,
        pbrStatus: z.state.pbrStatus,
        placed: z.state.placedItems.length,
      };
    });
    assert.equal(result.disposedShared, false, 'removing furniture or switching templates must not dispose shared PBR textures');
    assert.equal(result.pbrStatus, 'ready');
    assert.ok(result.placed > 0);
    assert.deepEqual(errors, []);
  });
});
