import fs from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer } from './helpers/server.js';

function resolveChromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  const found = candidates.find(p => fs.existsSync(p));
  if (!found) throw new Error('No Chrome/Chromium found. Set CHROME_PATH to a Chrome executable.');
  return found;
}
const CHROME = resolveChromePath();
const STORAGE_KEY = 'zkr-atelier-session-v1';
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

async function withApp(fn, { initScript, path = '/app.html?debug', firstRun = false, viewport, reducedMotion } = {}) {
  const context = await browser.newContext(viewport || reducedMotion
    ? { ...(viewport ? { viewport } : {}), ...(reducedMotion ? { reducedMotion } : {}) }
    : {});
  // Existing tests exercise the established workspace, not onboarding. Mark
  // welcome as seen by default so the first-run dialog does not intercept them;
  // onboarding tests opt in with firstRun: true.
  if (!firstRun) {
    await context.addInitScript(() => {
      try { localStorage.setItem('zkr-atelier-welcome-seen-v1', '1'); } catch (e) {}
    });
  }
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto(`${server.url}${path}`);
  if (path.includes('app.html')) await page.waitForFunction(() => !!window.__zkr);
  else await page.waitForFunction(() => !!document.querySelector('canvas'));
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

test('smoke: workspace loads, renders a canvas and supports place/undo', async () => {
  await withApp(async ({ page, errors }) => {
    const initial = await page.evaluate(() => ({
      title: document.title,
      hasCanvas: !!document.querySelector('#canvasContainer canvas'),
      count: window.__zkr.state.placedItems.length,
    }));
    assert.match(initial.title, /ZKR Atelier/);
    assert.equal(initial.hasCanvas, true);
    assert.ok(initial.count > 0);

    const interaction = await page.evaluate(() => {
      const z = window.__zkr;
      const before = z.state.placedItems.length;
      z.placeItemAt('chair', 0, 0);
      const added = z.state.placedItems.length;
      document.getElementById('undoBtn').click();
      return { before, added, undone: z.state.placedItems.length };
    });
    assert.equal(interaction.added, interaction.before + 1);
    assert.equal(interaction.undone, interaction.before);
    assert.deepEqual(errors, []);
  });
});

test('fresh project uses the canonical terracotta across state, CSS and controls', async () => {
  await withApp(async ({ page, errors }) => {
    const initial = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const swatch = document.querySelector('.swatch.active');
      return {
        state: window.__zkr.state.brandColor,
        accent: root.getPropertyValue('--accent').trim(),
        rgb: root.getPropertyValue('--accent-rgb').trim(),
        input: document.getElementById('brandColor').value,
        hex: document.getElementById('brandHex').textContent,
        swatch: swatch?.dataset.color,
        pressed: swatch?.getAttribute('aria-pressed'),
      };
    });
    assert.equal(initial.state, '#B84E28');
    assert.equal(initial.accent, '#B84E28');
    assert.equal(initial.rgb, '184, 78, 40');
    assert.equal(initial.input, '#b84e28');
    assert.equal(initial.hex, '#B84E28');
    assert.equal(initial.swatch, '#B84E28');
    assert.equal(initial.pressed, 'true');

    const tagged = await page.evaluate(() => {
      const colors = [];
      window.__zkr.scene.traverse(c => {
        if ((c.isMesh || c.isLine) && c.userData.brand && c.material?.color) {
          colors.push('#' + c.material.color.getHexString().toUpperCase());
        }
      });
      return colors;
    });
    assert.ok(tagged.length > 0, 'branded scene surfaces must be tagged');
    assert.ok(tagged.every(c => c === '#B84E28'), 'all branded scene surfaces must use the canonical default');
    assert.deepEqual(errors, []);
  });
});

test('restored legacy and custom brand colors stay authoritative and synchronized', async () => {
  await withApp(async ({ page, errors }) => {
    const read = () => page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const swatch = document.querySelector('.swatch.active');
      return {
        state: window.__zkr.state.brandColor,
        accent: root.getPropertyValue('--accent').trim(),
        hex: document.getElementById('brandHex').textContent,
        input: document.getElementById('brandColor').value,
        swatch: swatch?.dataset.color,
        pressed: swatch?.getAttribute('aria-pressed'),
        activeSwatches: document.querySelectorAll('.swatch.active').length,
      };
    });
    for (const color of ['#C85A32', '#3F6B5C']) {
      await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify({
        projectName: 'Brand Restore', template: 'cafe', brandColor: value, lang: 'en', items: [], measurements: [],
      })), [STORAGE_KEY, color]);
      await page.reload();
      await page.waitForFunction(() => !!window.__zkr);
      const got = await read();
      assert.equal(got.state.toUpperCase(), color);
      assert.equal(got.accent.toUpperCase(), color);
      assert.equal(got.hex, color);
      assert.equal(got.input.toLowerCase(), color.toLowerCase());
      if (color === '#C85A32') {
        // The legacy value no longer matches any preset swatch; no swatch may
        // claim to be active while the restored color is authoritative.
        assert.equal(got.activeSwatches, 0);
      } else {
        assert.equal(got.swatch?.toUpperCase(), color);
        assert.equal(got.pressed, 'true');
        assert.equal(got.activeSwatches, 1);
      }
    }
    assert.deepEqual(errors, []);
  });
});

test('color input and swatch changes synchronize CSS, label, swatches and branded materials', async () => {
  await withApp(async ({ page, errors }) => {
    const afterInput = await page.evaluate(() => {
      const z = window.__zkr;
      const input = document.getElementById('brandColor');
      input.value = '#123456';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const tagged = [];
      z.scene.traverse(c => {
        if ((c.isMesh || c.isLine) && c.userData.brand && c.material?.color) {
          tagged.push('#' + c.material.color.getHexString().toUpperCase());
        }
      });
      return {
        state: z.state.brandColor,
        accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
        label: document.getElementById('brandHex').textContent,
        activeSwatches: document.querySelectorAll('.swatch.active').length,
        tagged,
      };
    });
    assert.equal(afterInput.state, '#123456');
    assert.equal(afterInput.accent, '#123456');
    assert.equal(afterInput.label, '#123456');
    assert.equal(afterInput.activeSwatches, 0);
    assert.ok(afterInput.tagged.length > 0, 'branded scene surfaces must be tagged');
    assert.ok(afterInput.tagged.every(c => c === '#123456'), 'all branded scene surfaces must follow the active color');

    const afterSwatch = await page.evaluate(() => {
      document.querySelector('.swatch[data-color="#3F6B5C"]').click();
      const active = document.querySelector('.swatch.active');
      return {
        state: window.__zkr.state.brandColor,
        accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
        swatch: active?.dataset.color,
        pressed: active?.getAttribute('aria-pressed'),
      };
    });
    assert.equal(afterSwatch.state, '#3F6B5C');
    assert.equal(afterSwatch.accent, '#3F6B5C');
    assert.equal(afterSwatch.swatch, '#3F6B5C');
    assert.equal(afterSwatch.pressed, 'true');
    assert.deepEqual(errors, []);
  });
});

test('plain entrance doors keep their dark finish through boot and brand changes', async () => {
  await withApp(async ({ page, errors }) => {
    const readDoors = () => page.evaluate(() => {
      const doors = [];
      window.__zkr.scene.traverse(c => {
        const p = c.geometry?.parameters;
        if (c.isMesh && p && p.width === 0.75 && p.height === 1.5 && p.depth === 0.06) {
          doors.push({
            color: '#' + c.material.color.getHexString().toUpperCase(),
            tagged: !!c.userData.brand,
          });
        }
      });
      return doors;
    });

    const atBoot = await readDoors();
    assert.ok(atBoot.length > 0, 'procedural house doors must exist in the city scene');
    assert.ok(atBoot.every(d => !d.tagged), 'plain doors must not be tagged as brand surfaces');
    const plainColor = atBoot[0].color;
    assert.ok(atBoot.every(d => d.color === plainColor), 'all plain doors must share the muted timber finish');
    assert.notEqual(plainColor, '#B84E28', 'plain doors must not boot in the brand color');
    const rgb = plainColor.slice(1).match(/../g).map(h => parseInt(h, 16));
    assert.ok(rgb[0] > rgb[1] && rgb[1] > rgb[2] && rgb[0] < 128,
      `plain doors must keep a dark timber tone, got ${plainColor}`);

    const afterChange = await page.evaluate(() => {
      const input = document.getElementById('brandColor');
      input.value = '#123456';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const doors = [];
      window.__zkr.scene.traverse(c => {
        const p = c.geometry?.parameters;
        if (c.isMesh && p && p.width === 0.75 && p.height === 1.5 && p.depth === 0.06) {
          doors.push('#' + c.material.color.getHexString().toUpperCase());
        }
      });
      const tagged = [];
      window.__zkr.scene.traverse(c => {
        if ((c.isMesh || c.isLine) && c.userData.brand && c.material?.color) {
          tagged.push('#' + c.material.color.getHexString().toUpperCase());
        }
      });
      return { doors, tagged };
    });
    assert.ok(afterChange.doors.every(c => c === plainColor), 'brand changes must not recolor plain doors');
    assert.ok(afterChange.tagged.length > 0, 'genuinely branded surfaces must remain tagged');
    assert.ok(afterChange.tagged.every(c => c === '#123456'), 'genuinely branded surfaces must follow the selected brand color');
    assert.deepEqual(errors, []);
  });
});

test('egress paths keep semantic warning/blocked colors across brand changes', async () => {
  await withApp(async ({ page, errors }) => {
    const readEgress = () => page.evaluate(() => {
      const pathColors = new Set();
      const overlayColors = new Set();
      window.__zkr.egressGroup?.traverse(c => {
        if (c.isMesh && c.material?.color) {
          const hex = '#' + c.material.color.getHexString().toUpperCase();
          overlayColors.add(hex);
          if (c.userData.egressPath) pathColors.add(hex);
        }
      });
      return {
        status: window.__zkr.state.egress?.status,
        routes: window.__zkr.state.egress?.routes?.length ?? 0,
        pathColors: [...pathColors],
        overlayColors: [...overlayColors].sort(),
      };
    });
    const setBrand = (color) => page.evaluate((value) => {
      const input = document.getElementById('brandColor');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, color);

    // Blocked: east exit obstructed. A fully blocked plan has no route
    // geometry, so only the semantic exit markers exist and must not adopt
    // the brand color.
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItemAt('chair', -2, 0);
      z.placeItemAt('rect_table', 5.4, 4.0, Math.PI / 2);
    });
    await page.click('#fireSafetyBtn');
    const blocked = await readEgress();
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.routes, 0, 'a blocked plan exposes no route geometry');
    assert.deepEqual(blocked.pathColors, [], 'no egress path meshes exist to be recolored');
    await setBrand('#123456');
    const blockedAfter = await readEgress();
    assert.deepEqual(blockedAfter.overlayColors, blocked.overlayColors, 'blocked overlay markers must keep their semantic colors');
    assert.ok(!blockedAfter.overlayColors.includes('#123456'), 'blocked overlay must not adopt the brand color');

    // Warning: an unreachable item still has an open route; paths stay amber.
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItemAt('chair', 2.0, 2.0);
      z.placeItemAt('chair', -4.8, -3.8);
      z.placeItemAt('partition', -3.5, -3.8, Math.PI / 2);
      z.placeItemAt('partition', -4.7, -2.5, 0);
    });
    const warning = await readEgress();
    assert.equal(warning.status, 'warning');
    assert.ok(warning.routes > 0, 'a warning plan keeps route geometry');
    assert.deepEqual(warning.pathColors, ['#D6A94A']);
    await setBrand('#3F6B5C');
    assert.deepEqual((await readEgress()).pathColors, ['#D6A94A'], 'warning paths must ignore brand changes');

    // Clear: the route is a genuine brand surface and follows the brand color.
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItemAt('chair', 0, 0);
    });
    const clear = await readEgress();
    assert.equal(clear.status, 'clear');
    assert.deepEqual(clear.pathColors, ['#3F6B5C']);
    await setBrand('#B84E28');
    assert.deepEqual((await readEgress()).pathColors, ['#B84E28'], 'clear routes must follow the brand color');
    assert.deepEqual(errors, []);
  });
});

test('room area stays consistent across templates and reports', async () => {
  await withApp(async ({ page, errors }) => {
    const result = await page.evaluate(async () => {
      const z = window.__zkr;
      const { buildReport } = await import('/js/report.js');
      const out = {};
      for (const name of ['cafe', 'bakery', 'restaurant']) {
        z.loadTemplate(name);
        out[name] = {
          area: z.state.roomArea,
          expected: z.ROOM_W * z.ROOM_D,
          hud: document.getElementById('areaStat').textContent.trim(),
          scenarioFt2: z.TEMPLATES[name].area,
          reportRoom: buildReport(z.ws.ctx).room,
        };
      }
      return out;
    });
    for (const name of ['cafe', 'bakery', 'restaurant']) {
      const r = result[name];
      assert.equal(r.area, 120);
      assert.equal(r.expected, 120);
      assert.ok(r.hud.startsWith('120 m²'));
      assert.equal(r.reportRoom.width, 12);
      assert.equal(r.reportRoom.depth, 10);
      assert.equal(r.reportRoom.area, 120);
      assert.equal(r.reportRoom.areaFt2, r.scenarioFt2);
    }
    assert.deepEqual(errors, []);
  });
});

test('rotation validation, undo/redo and rejection paths', async () => {
  await withApp(async ({ page, errors }) => {
    const r = await page.evaluate(() => {
      const z = window.__zkr;
      const hist = () => z.ws.ctx.historyState().undo;
      z.loadTemplate('cafe');
      z.state.placedItems.slice().forEach(i => z.ws.ctx.removePlacedItem(i));
      const item = z.placeItemAt('counter', 0, 0);
      z.ws.ctx.setActiveItem(item);
      const start = { rotation: item.rotation, undo: hist(), dims: item.dims };
      document.getElementById('rotateRight').click();
      const open = { rotation: item.rotation, undo: hist() };
      document.getElementById('undoBtn').click();
      const undone = { rotation: item.rotation, undo: hist() };
      document.getElementById('redoBtn').click();
      const redone = { rotation: item.rotation, undo: hist() };
      item.position.x = -5.8; item.position.z = 0; item.mesh.position.set(-5.8, 0, 0);
      const beforeWall = { rotation: item.rotation, x: item.position.x, undo: hist() };
      document.getElementById('rotateRight').click();
      const nearWall = { rotation: item.rotation, x: item.position.x, undo: hist(), toast: document.getElementById('toastMsg').textContent };
      item.position.x = 0; item.position.z = 0; item.mesh.position.set(0, 0, 0);
      z.placeItemAt('counter', 0.2, 0);
      z.ws.ctx.setActiveItem(item);
      const beforeObject = { rotation: item.rotation, undo: hist() };
      document.getElementById('rotateRight').click();
      const nearObject = { rotation: item.rotation, undo: hist(), toast: document.getElementById('toastMsg').textContent };
      const bad = z.ws.ctx.setItemRotationRad(item, NaN);
      const inf = z.ws.ctx.setItemRotationRad(item, Infinity);
      return { start, open, undone, redone, beforeWall, nearWall, beforeObject, nearObject, bad, inf, afterBad: { rotation: item.rotation, undo: hist() } };
    });
    assert.equal(r.start.rotation, 0);
    assert.ok(r.open.rotation > 0);
    assert.equal(r.open.undo, r.start.undo + 1);
    assert.equal(r.undone.rotation, r.start.rotation);
    assert.equal(r.redone.rotation, r.open.rotation);
    assert.equal(r.nearWall.rotation, r.beforeWall.rotation);
    assert.equal(r.nearWall.x, r.beforeWall.x);
    assert.equal(r.nearWall.undo, r.beforeWall.undo);
    assert.match(r.nearWall.toast, /Cannot rotate/);
    assert.equal(r.nearObject.rotation, r.beforeObject.rotation);
    assert.equal(r.nearObject.undo, r.beforeObject.undo);
    assert.match(r.nearObject.toast, /Cannot rotate/);
    assert.equal(r.bad.ok, false);
    assert.equal(r.inf.ok, false);
    assert.equal(r.afterBad.rotation, r.redone.rotation);
    assert.equal(r.afterBad.undo, r.beforeObject.undo);
    assert.deepEqual(errors, []);
  });
});

test('stored project validation preserves valid data and rejects malformed data', async () => {
  await withApp(async ({ page, errors }) => {
    const valid = {
      projectName: 'Valid Saved Project', template: 'bakery', brandColor: '#3F6B5C', lang: 'en',
      items: [
        { id: 'a', type: 'round_table', x: 1.5, z: -2, rotation: 0.5 },
        { id: 'b', type: 'oval_table', x: '2.25', z: '1.75', rotation: '0.25' },
      ], measurements: [],
    };
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [STORAGE_KEY, valid]);
    await page.reload();
    await page.waitForFunction(() => !!window.__zkr);
    const restored = await page.evaluate(() => ({
      count: window.__zkr.state.placedItems.length,
      template: window.__zkr.state.template,
      name: document.getElementById('projectName').textContent.trim(),
      brand: window.__zkr.state.brandColor,
      second: window.__zkr.state.placedItems[1] && { x: window.__zkr.state.placedItems[1].position.x, rotation: window.__zkr.state.placedItems[1].rotation },
    }));
    assert.equal(restored.count, 2);
    assert.equal(restored.template, 'bakery');
    assert.equal(restored.name, 'Valid Saved Project');
    assert.equal(restored.brand, '#3F6B5C');
    assert.deepEqual(restored.second, { x: 2.25, rotation: 0.25 });

    const mixed = {
      projectName: { bad: true }, template: 'cafe', brandColor: 'red', lang: 'xx',
      items: [
        { id: 1, type: 'round_table', x: 'NaN', z: 0, rotation: 0 },
        { id: 2, type: 'round_table', x: null, z: 0, rotation: 0 },
        { id: 3, type: 'unknown', x: 0, z: 0, rotation: 0 },
        { id: 4, type: 'round_table', x: 99, z: 0, rotation: 0 },
        { id: 5, type: 'oval_table', x: 1, z: 1, rotation: 0 },
        { id: 6, type: 'rect_table', x: 0, z: 0, rotation: 'bad' },
      ], measurements: [1, null],
    };
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [STORAGE_KEY, mixed]);
    await page.reload();
    await page.waitForFunction(() => !!window.__zkr);
    const afterMixed = await page.evaluate(() => ({
      count: window.__zkr.state.placedItems.length,
      brand: window.__zkr.state.brandColor,
      lang: window.__zkr.state.lang,
      name: document.getElementById('projectName').textContent.trim(),
    }));
    assert.equal(afterMixed.count, 1);
    assert.equal(afterMixed.brand, '#B84E28');
    assert.equal(afterMixed.lang, 'en');
    assert.equal(afterMixed.name, 'Cafe Concept');

    const overlong = { projectName: 'X'.repeat(200), template: 'cafe', items: [] };
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [STORAGE_KEY, overlong]);
    await page.reload();
    await page.waitForFunction(() => !!window.__zkr);
    const nameLength = await page.evaluate(() => document.getElementById('projectName').textContent.trim().length);
    assert.equal(nameLength, 120);
    assert.deepEqual(errors, []);
  });
});

test('export animation has one owner and stops on modal close', async () => {
  const initScript = () => {
    window.__exp = { active: new Set(), cancels: 0 };
    const raf = window.requestAnimationFrame.bind(window);
    const caf = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      const isExport = cb.toString().includes('drawExportSheet');
      let id;
      const wrapped = (t) => { if (isExport) window.__exp.active.delete(id); cb(t); };
      id = raf(wrapped);
      if (isExport) window.__exp.active.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => { window.__exp.cancels++; window.__exp.active.delete(id); return caf(id); };
  };
  await withApp(async ({ page, errors }) => {
    const start = await page.evaluate(() => window.__exp.active.size);
    assert.equal(start, 0);
    for (let i = 0; i < 3; i++) {
      await page.click('#exportBtn');
      const opened = await page.evaluate(() => ({ active: window.__exp.active.size, isOpen: document.getElementById('exportModal').classList.contains('open') }));
      assert.equal(opened.active, 1);
      assert.equal(opened.isOpen, true);
      await page.click('#closeExport');
      const closed = await page.evaluate(() => ({ active: window.__exp.active.size, cancels: window.__exp.cancels, isOpen: document.getElementById('exportModal').classList.contains('open') }));
      assert.equal(closed.active, 0);
      assert.equal(closed.isOpen, false);
      assert.ok(closed.cancels >= i + 1);
    }
    const webgl = await page.evaluate(() => !!document.querySelector('#canvasContainer canvas')?.getContext('webgl2'));
    assert.equal(webgl, true);
    assert.deepEqual(errors, []);
  }, { initScript });
});

test('PDF export entry points handle missing, malformed and available libraries', async () => {
  await withApp(async ({ page, errors }) => {
    const missing = await page.evaluate(() => {
      window.jspdf = undefined;
      document.getElementById('exportCostBtn').click();
      return document.getElementById('toastMsg').textContent;
    });
    assert.match(missing, /PDF library unavailable/);

    const malformed = await page.evaluate(() => {
      window.jspdf = { jsPDF: 'not-a-function' };
      document.getElementById('downloadPdf').click();
      return document.getElementById('toastMsg').textContent;
    });
    assert.match(malformed, /PDF library unavailable/);

    const working = await page.evaluate(() => {
      window.__saved = 0;
      window.jspdf = { jsPDF: class {
        constructor() {}
        addImage() {}
        setFontSize() {}
        setTextColor() {}
        setFillColor() {}
        setDrawColor() {}
        setFont() {}
        rect() {}
        line() {}
        addPage() {}
        text() {}
        save() { window.__saved++; }
      } };
      document.getElementById('exportCostBtn').click();
      document.getElementById('downloadPdf').click();
      return { saved: window.__saved, toast: document.getElementById('toastMsg').textContent };
    });
    assert.equal(working.saved, 2);
    assert.match(working.toast, /PDF downloaded successfully/);
    assert.deepEqual(errors, []);
  });
});

test('workspace exposes a main landmark, heading and working skip link', async () => {
  await withApp(async ({ page, errors }) => {
    const info = await page.evaluate(() => ({
      hasMain: !!document.querySelector('main#workspaceMain'),
      heading: document.querySelector('main h1')?.textContent.trim(),
      skip: document.querySelector('a.skip-link')?.getAttribute('href'),
    }));
    assert.equal(info.hasMain, true);
    assert.match(info.heading, /ZKR Atelier workspace/);
    assert.equal(info.skip, '#workspaceMain');
    await page.focus('a.skip-link');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => location.hash), '#workspaceMain');
    assert.deepEqual(errors, []);
  });
});

test('view and city controls expose accurate aria-pressed states', async () => {
  await withApp(async ({ page, errors }) => {
    const read = () => page.evaluate(() => ({
      view: Object.fromEntries([...document.querySelectorAll('#viewToggle button')].map(b => [b.dataset.view, b.getAttribute('aria-pressed')])),
      city: Object.fromEntries([...document.querySelectorAll('[data-city-scale]')].map(b => [b.dataset.cityScale, b.getAttribute('aria-pressed')])),
    }));
    let state = await read();
    assert.equal(state.view.perspective, 'true');
    assert.equal(state.view.city, 'false');
    await page.click('#viewToggle button[data-view="city"]');
    state = await read();
    assert.equal(state.view.city, 'true');
    assert.equal(state.view.perspective, 'false');
    await page.click('[data-city-scale="district"]');
    state = await read();
    assert.equal(state.city.district, 'true');
    assert.equal(state.view.city, 'false');
    await page.click('#viewToggle button[data-view="top"]');
    state = await read();
    assert.equal(state.view.top, 'true');
    assert.equal(state.city.district, 'false');
    assert.deepEqual(errors, []);
  });
});

test('help modal traps focus, closes with Escape and restores the trigger', async () => {
  await withApp(async ({ page, errors }) => {
    await page.focus('#railHelpBtn');
    await page.keyboard.press('Enter');
    const opened = await page.evaluate(() => ({
      open: document.getElementById('helpModal').classList.contains('open'),
      inside: document.getElementById('helpModal').contains(document.activeElement),
    }));
    assert.equal(opened.open, true);
    assert.equal(opened.inside, true);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.getElementById('helpModal').contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    const closed = await page.evaluate(() => ({
      open: document.getElementById('helpModal').classList.contains('open'),
      active: document.activeElement?.id,
    }));
    assert.equal(closed.open, false);
    assert.equal(closed.active, 'railHelpBtn');
    assert.deepEqual(errors, []);
  });
});

test('landing drafter canvas is keyboard operable and updates its readout', async () => {
  await withApp(async ({ page, errors }) => {
    await page.waitForTimeout(250);
    const attrs = await page.evaluate(() => {
      const c = document.getElementById('drafterCanvas');
      return { tabindex: c.getAttribute('tabindex'), label: c.getAttribute('aria-label') };
    });
    assert.equal(attrs.tabindex, '0');
    assert.match(attrs.label, /arrow keys/i);
    const hud = () => page.evaluate(() => ['drafterClearanceVal', 'drafterStatusVal', 'drafterEgressVal'].map(id => document.getElementById(id)?.textContent));
    const before = await hud();
    await page.focus('#drafterCanvas');
    for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowRight');
    const after = await hud();
    assert.ok(after.some((value, index) => value !== before[index]));
    assert.deepEqual(errors, []);
  }, { path: '/index.html' });
});

test('first-run welcome dialog is accessible, traps focus and restores it on close', async () => {
  await withApp(async ({ page, errors }) => {
    const initial = await page.evaluate(() => {
      const m = document.getElementById('welcomeModal');
      const label = document.getElementById(m.getAttribute('aria-labelledby'));
      const desc = document.getElementById(m.getAttribute('aria-describedby'));
      const control = document.getElementById('railHelpBtn');
      const r = control.getBoundingClientRect();
      return {
        open: m.classList.contains('open'),
        role: m.getAttribute('role'),
        modal: m.getAttribute('aria-modal'),
        label: label?.textContent.trim(),
        described: !!desc,
        inside: m.contains(document.activeElement),
        activeId: document.activeElement?.id,
        dialogs: document.querySelectorAll('#welcomeModal').length,
        ctas: document.querySelectorAll('#welcomeDismiss').length,
        backgroundBlocked: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.export-modal')?.id === 'welcomeModal',
      };
    });
    assert.equal(initial.open, true, 'new user should see onboarding');
    assert.equal(initial.role, 'dialog');
    assert.equal(initial.modal, 'true');
    assert.match(initial.label, /Welcome to ZKR Atelier/);
    assert.equal(initial.described, true);
    assert.equal(initial.inside, true, 'initial focus must be inside the dialog');
    assert.equal(initial.activeId, 'closeWelcome');
    assert.equal(initial.dialogs, 1);
    assert.equal(initial.ctas, 1);
    assert.equal(initial.backgroundBlocked, true, 'backdrop must cover workspace controls');

    await page.evaluate(() => document.getElementById('railHelpBtn').focus());
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.getElementById('welcomeModal').contains(document.activeElement)), true, 'Tab from outside must re-enter the dialog');

    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'welcomeDismiss');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'closeWelcome');
    assert.equal(await page.evaluate(() => document.getElementById('welcomeModal').contains(document.activeElement)), true);

    await page.keyboard.press('Escape');
    const dismissed = await page.evaluate(() => ({
      open: document.getElementById('welcomeModal').classList.contains('open'),
      seen: localStorage.getItem('zkr-atelier-welcome-seen-v1'),
    }));
    assert.equal(dismissed.open, false);
    assert.equal(dismissed.seen, '1');

    // Reopen via the debug hook with a known focus target, then verify restore.
    await page.focus('#railHelpBtn');
    await page.evaluate(() => window.__zkr.openWelcome());
    assert.equal(await page.evaluate(() => document.getElementById('welcomeModal').contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'railHelpBtn');
    assert.deepEqual(errors, []);
  }, { firstRun: true });
});

test('welcome dismissal survives reload and leaves saved project untouched', async () => {
  await withApp(async ({ page, errors }) => {
    const read = () => page.evaluate(() => ({
      open: document.getElementById('welcomeModal').classList.contains('open'),
      seen: localStorage.getItem('zkr-atelier-welcome-seen-v1'),
      saved: localStorage.getItem('zkr-atelier-session-v1'),
    }));
    const before = await read();
    assert.equal(before.open, true);

    await page.click('#welcomeDismiss');
    const afterDismiss = await read();
    assert.equal(afterDismiss.open, false);
    assert.equal(afterDismiss.seen, '1');
    assert.equal(afterDismiss.saved, before.saved, 'onboarding must not modify saved project data');

    await page.reload();
    await page.waitForFunction(() => !!window.__zkr);
    const afterReload = await read();
    assert.equal(afterReload.open, false, 'returning user must not be interrupted');
    assert.equal(afterReload.seen, '1');
    assert.equal(afterReload.saved, before.saved);
    assert.deepEqual(errors, []);
  }, { firstRun: true });
});

test('welcome onboarding degrades safely when storage is unavailable', async () => {
  await withApp(async ({ page, errors }) => {
    const opened = await page.evaluate(() => document.getElementById('welcomeModal').classList.contains('open'));
    assert.equal(opened, true);
    await page.click('#welcomeDismiss');
    const closed = await page.evaluate(() => document.getElementById('welcomeModal').classList.contains('open'));
    assert.equal(closed, false);
    assert.deepEqual(errors, []);
  }, {
    firstRun: true,
    initScript: () => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() { throw new Error('storage blocked'); },
      });
    },
  });
});

test('welcome dialog fits short narrow viewports and respects reduced motion', async () => {
  await withApp(async ({ page, errors }) => {
    const metrics = await page.evaluate(() => {
      const m = document.getElementById('welcomeModal');
      const sheet = m.querySelector('.welcome-sheet');
      const r = sheet.getBoundingClientRect();
      return {
        open: m.classList.contains('open'),
        left: r.left, right: r.right, top: r.top, bottom: r.bottom,
        noPageOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        sheetScrollable: ['auto', 'scroll'].includes(getComputedStyle(sheet).overflowY),
        transition: getComputedStyle(m).transitionDuration,
      };
    });
    assert.equal(metrics.open, true);
    assert.ok(metrics.left >= 0 && metrics.right <= 390, 'sheet must fit a 390px viewport');
    assert.ok(metrics.top >= 0 && metrics.bottom <= 520, 'sheet must fit a 520px viewport');
    assert.equal(metrics.noPageOverflow, true);
    assert.equal(metrics.sheetScrollable, true, 'long content must scroll inside the sheet');
    assert.equal(metrics.transition, '0s', 'reduced motion must disable transitions');
    assert.deepEqual(errors, []);
  }, { firstRun: true, viewport: { width: 390, height: 520 }, reducedMotion: 'reduce' });
});

test('wall-snapped furniture retains exact coordinates across reload, undo, and redo', async () => {
  await withApp(async ({ page, errors }) => {
    const placed = await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      const shelf = z.placeItem('shelf', new z.THREE.Vector3(-6, 0, 0), Math.PI / 2, { skipAnim: true });
      const northChair = z.placeItem('chair', new z.THREE.Vector3(1.5, 0, -5), 0, { skipAnim: true });
      const clamped = z.placeItem('chair', new z.THREE.Vector3(-25, 0, -25), 0, { skipAnim: true });
      const inRoom = (it) => Math.abs(it.position.x) <= z.ROOM_W / 2 && Math.abs(it.position.z) <= z.ROOM_D / 2;
      return {
        shelf: { id: shelf.id, x: shelf.position.x, z: shelf.position.z, rot: shelf.rotation },
        northChair: { id: northChair.id, x: northChair.position.x, z: northChair.position.z, rot: northChair.rotation },
        clampedInRoom: inRoom(clamped),
      };
    });
    assert.equal(placed.clampedInRoom, true, 'normal placement must still clamp within room boundaries');
    assert.ok(placed.shelf.x < -5.5, `shelf should sit within 0.5m of west wall, got x=${placed.shelf.x}`);
    assert.ok(placed.northChair.z < -4.5, `chair should sit within 0.5m of north wall, got z=${placed.northChair.z}`);

    // Wait for debounced localStorage persistence (500ms) then reload.
    await page.waitForTimeout(700);
    await page.reload();
    await page.waitForFunction(() => !!window.__zkr);

    const afterReload = await page.evaluate((ids) => {
      const find = (id) => window.__zkr.state.placedItems.find(i => i.id === id);
      const s = find(ids.shelfId), c = find(ids.chairId);
      return {
        shelf: s && { x: s.position.x, z: s.position.z, rot: s.rotation },
        northChair: c && { x: c.position.x, z: c.position.z, rot: c.rotation },
      };
    }, { shelfId: placed.shelf.id, chairId: placed.northChair.id });
    assert.deepEqual(afterReload.shelf, { x: placed.shelf.x, z: placed.shelf.z, rot: placed.shelf.rot });
    assert.deepEqual(afterReload.northChair, { x: placed.northChair.x, z: placed.northChair.z, rot: placed.northChair.rot });

    // Delete shelf -> Undo must restore exact coordinates without 0.5m inward shift.
    await page.evaluate((id) => {
      const z = window.__zkr;
      const item = z.state.placedItems.find(i => i.id === id);
      z.ws.ctx.setActiveItem(item);
      document.getElementById('deleteSelected').click();
    }, placed.shelf.id);
    await page.click('#undoBtn');
    const afterUndo = await page.evaluate((id) => {
      const s = window.__zkr.state.placedItems.find(i => i.id === id);
      return s && { x: s.position.x, z: s.position.z, rot: s.rotation };
    }, placed.shelf.id);
    assert.deepEqual(afterUndo, { x: placed.shelf.x, z: placed.shelf.z, rot: placed.shelf.rot });

    // Place a south-wall chair -> Undo -> Redo must restore exact coordinates.
    const south = await page.evaluate(() => {
      const z = window.__zkr;
      const c = z.placeItem('chair', new z.THREE.Vector3(0, 0, 5), Math.PI, { skipAnim: true });
      return { id: c.id, x: c.position.x, z: c.position.z, rot: c.rotation };
    });
    assert.ok(south.z > 4.5, `south chair should sit within 0.5m of south wall, got z=${south.z}`);
    await page.click('#undoBtn');
    const gone = await page.evaluate((id) => window.__zkr.state.placedItems.some(i => i.id === id), south.id);
    assert.equal(gone, false);
    await page.click('#redoBtn');
    const afterRedo = await page.evaluate((id) => {
      const c = window.__zkr.state.placedItems.find(i => i.id === id);
      return c && { x: c.position.x, z: c.position.z, rot: c.rotation };
    }, south.id);
    assert.deepEqual(afterRedo, { x: south.x, z: south.z, rot: south.rot });
    assert.deepEqual(errors, []);
  });
});

test('egress status stays decoupled from seat capacity in UI and reports', async () => {
  await withApp(async ({ page, errors }) => {
    const readStatus = async () => page.evaluate(async () => {
      const { buildReport, reportHtml } = await import('/js/report.js');
      const z = window.__zkr;
      const html = reportHtml(buildReport(z.ws.ctx));
      return {
        egressStatus: document.getElementById('egressStatus').textContent.trim(),
        complianceEgress: document.getElementById('complianceEgressValue').textContent.trim(),
        egressWarn: document.getElementById('complianceEgressIcon').classList.contains('warn'),
        complianceCapacity: document.getElementById('complianceCapacityValue').textContent.trim(),
        htmlHasAdvisoryEgress: /Fire egress \(advisory\)<\/td><td[^>]*>Clear \(advisory\)/.test(html),
        htmlHasCompliantEgress: /Fire egress[^<]*<\/td><td[^>]*>Compliant<\/td>/.test(html),
      };
    });

    // Under capacity: capacity is within limit, egress reports geometry-based Clear (advisory), never Compliant.
    await page.evaluate(() => {
      const z = window.__zkr;
      document.getElementById('clearBtn').click();
      z.placeItemAt('chair', 0, 0);
    });
    const under = await readStatus();
    assert.equal(under.complianceCapacity, 'Within limit');
    assert.equal(under.egressStatus, 'Clear (advisory)');
    assert.match(under.complianceEgress, /^Clear \(advisory\)/);
    assert.equal(under.egressWarn, false);
    assert.equal(under.htmlHasAdvisoryEgress, true);
    assert.equal(under.htmlHasCompliantEgress, false);

    // Over capacity (sofas placed clear of the east exit): capacity reports over limit, egress remains Clear (advisory).
    await page.evaluate(() => {
      const z = window.__zkr;
      for (let i = 0; i < 15; i++) z.placeItemAt('sofa', -4 + (i % 4) * 2, -3 + Math.floor(i / 4) * 2);
    });
    const over = await readStatus();
    assert.match(over.complianceCapacity, /over limit/i);
    assert.equal(over.egressStatus, 'Clear (advisory)');
    assert.match(over.complianceEgress, /^Clear \(advisory\)/);
    assert.equal(over.egressWarn, false);
    assert.equal(over.htmlHasAdvisoryEgress, true);
    assert.equal(over.htmlHasCompliantEgress, false);
    assert.deepEqual(errors, []);
  });
});
