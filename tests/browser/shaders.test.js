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
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

const twoFrames = (page) => page.evaluate(() => new Promise(resolve => {
  requestAnimationFrame(() => requestAnimationFrame(resolve));
}));

test('sky dome is a linked custom ShaderMaterial on the WebGL path', async () => {
  await withPage(async ({ page, errors }) => {
    await twoFrames(page);
    const shader = await page.evaluate(() => {
      const zk = window.__zkr;
      let dome = null;
      zk.scene.traverse(object => {
        if (!dome && object.material?.type === 'ShaderMaterial' && object.geometry?.type === 'SphereGeometry') dome = object;
      });
      if (!dome) return { found: false };
      const material = dome.material;
      const properties = zk.renderer.properties.get(material);
      const program = properties?.currentProgram?.program || null;
      const gl = zk.renderer.getContext();
      return {
        found: true,
        hasVertex: material.vertexShader.includes('gl_Position'),
        hasFragment: material.fragmentShader.includes('gl_FragColor'),
        uniforms: Object.keys(material.uniforms).sort(),
        programs: zk.renderer.info.programs.length,
        linked: program ? gl.getProgramParameter(program, gl.LINK_STATUS) : null,
        compileLog: program ? gl.getProgramInfoLog(program) : '',
      };
    });
    assert.equal(shader.found, true, 'the atmospheric sky dome uses a custom ShaderMaterial');
    assert.equal(shader.hasVertex, true);
    assert.equal(shader.hasFragment, true);
    assert.deepEqual(shader.uniforms, ['bottomColor', 'exponent', 'offset', 'topColor']);
    assert.ok(shader.programs > 0, 'the renderer compiled at least one program');
    assert.equal(shader.linked, true, `sky shader failed to link: ${shader.compileLog}`);
    assert.deepEqual(errors, []);
  });
});

test('lighting presets drive the sky shader uniforms without breaking the scene', async () => {
  await withPage(async ({ page, errors }) => {
    const read = () => page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const zk = window.__zkr;
        let dome = null;
        zk.scene.traverse(object => {
          if (!dome && object.material?.type === 'ShaderMaterial' && object.geometry?.type === 'SphereGeometry') dome = object;
        });
        resolve({
          top: dome.material.uniforms.topColor.value.getHexString(),
          bottom: dome.material.uniforms.bottomColor.value.getHexString(),
          preset: zk.state.lightPreset,
          timeAuto: zk.state.timeAuto,
        });
      }));
    }));

    const before = await read();
    await page.evaluate(() => document.querySelector('.light-preset-btn[data-preset="night"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.lightPreset === 'night' && window.__zkr.state.timeAuto === false);
    const night = await read();
    assert.notDeepEqual([night.top, night.bottom], [before.top, before.bottom], 'night must change the sky uniforms');
    assert.equal(night.top, '1a1b1d');
    assert.equal(night.bottom, '3a3c40');

    await page.evaluate(() => document.querySelector('.light-preset-btn[data-preset="overcast"]')?.click());
    await page.waitForFunction(() => window.__zkr.state.lightPreset === 'overcast');
    const overcast = await read();
    assert.equal(overcast.top, '9aa3ac');
    assert.equal(overcast.bottom, 'c7cbce');

    // The scene keeps rendering and remains interactive after both changes.
    const alive = await page.evaluate(() => {
      const zk = window.__zkr;
      const before = zk.state.placedItems.length;
      zk.placeItemAt('chair', 0, 0);
      return { placed: zk.state.placedItems.length - before, renderer: !!zk.renderer.getContext() };
    });
    assert.equal(alive.placed, 1);
    assert.equal(alive.renderer, true);
    assert.deepEqual(errors, []);
  });
});
