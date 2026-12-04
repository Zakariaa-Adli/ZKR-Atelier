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

async function withPbr(fn, { blockWood = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (blockWood) await context.route('**/oak_veneer_01_diff_1k.jpg', route => route.abort());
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

const readScene = () => page => page.evaluate(() => {
  const z = window.__zkr;
  let floor = null, wood = null, seams = null;
  z.scene.traverse((object) => {
    if (object.userData?.floorSeams) seams = object.visible;
    if (object.userData?.isFloor) floor = object.material;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!wood && material?.userData?.pbrKind === 'wood') wood = material;
    }
  });
  return {
    status: z.state.pbrStatus,
    floor: floor && { map: !!floor.map, normal: !!floor.normalMap, rough: !!floor.roughnessMap, ao: !!floor.aoMap, color: floor.color.getHexString() },
    wood: wood && { map: !!wood.map, normal: !!wood.normalMap, rough: !!wood.roughnessMap, ao: !!wood.aoMap },
    seams,
    textures: z.renderer.info.memory.textures,
  };
});

test('PBR maps load and are applied to stone floor and warm wood', async () => {
  await withPbr(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.pbrStatus === 'ready', null, { timeout: 20000 });
    const result = await readScene()(page);
    assert.equal(result.status, 'ready');
    assert.ok(result.floor.map && result.floor.normal && result.floor.rough && result.floor.ao);
    assert.ok(result.wood.map && result.wood.normal && result.wood.rough && result.wood.ao);
    assert.equal(result.seams, false);
    assert.ok(result.textures >= 33);
    assert.deepEqual(errors, []);
  });
});

test('low quality detaches maps and higher quality restores them', async () => {
  await withPbr(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.pbrStatus === 'ready', null, { timeout: 20000 });
    const ready = await readScene()(page);
    await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="low"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.pbrStatus === 'disabled-low');
    const low = await readScene()(page);
    assert.equal(low.floor.map, false);
    assert.equal(low.wood.map, false);
    assert.equal(low.seams, true);
    assert.notEqual(low.floor.color, ready.floor.color);
    await page.evaluate(() => document.querySelector('#qualityDropdownMenu button[data-quality="high"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.pbrStatus === 'ready', null, { timeout: 20000 });
    const high = await readScene()(page);
    assert.equal(high.floor.map, true);
    assert.equal(high.wood.map, true);
    assert.equal(high.seams, false);
    assert.deepEqual(errors, []);
  });
});

test('failed texture load falls back to flat materials without errors', async () => {
  await withPbr(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.pbrStatus === 'fallback', null, { timeout: 20000 });
    const result = await readScene()(page);
    assert.equal(result.status, 'fallback');
    assert.equal(result.floor.map, false);
    assert.equal(result.wood.map, false);
    assert.equal(result.seams, true);
    assert.deepEqual(errors, []);
  }, { blockWood: true });
});

test('disposing PBR resources detaches maps and restores the floor tint', async () => {
  await withPbr(async ({ page, errors }) => {
    await page.waitForFunction(() => window.__zkr.state.pbrStatus === 'ready', null, { timeout: 20000 });
    const before = await readScene()(page);
    const result = await page.evaluate(async () => {
      const { initPbrMaterials } = await import('/js/pbr.js');
      const z = window.__zkr;
      const api = initPbrMaterials({ THREE: z.THREE, scene: z.scene });
      api.dispose();
      return { status: api.status };
    });
    const after = await readScene()(page);
    assert.equal(result.status, 'disposed');
    assert.equal(after.floor.map, false);
    assert.equal(after.wood.map, false);
    assert.equal(after.seams, true);
    assert.notEqual(after.floor.color, before.floor.color);
    assert.deepEqual(errors, []);
  });
});
