import fs from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer } from './helpers/server.js';

const CHROME = process.env.CHROME_PATH
  || ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
let server, browser;

const filePayload = (name, text) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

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

async function withPage(fn, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  await context.addInitScript(() => {
    try { localStorage.setItem('zkr-atelier-welcome-seen-v1', '1'); } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('dialog', dialog => dialog.accept());
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://fonts.gstatic.com/**', route => route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }));
  await page.goto(`${server.url}/app.html?debug`);
  await page.waitForFunction(() => !!window.__zkr);
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

test('T1: activating Measure shows measurement Inspector while preserving selected issue', async () => {
  await withPage(async ({ page, errors }) => {
    const setup = await page.evaluate(() => {
      const z = window.__zkr;
      // Ensure at least one spatial issue exists by placing two chairs close together
      z.placeItemAt('chair', 0, 0);
      z.placeItemAt('chair', 0.3, 0);
      const a = z.state.analysis;
      const issue = a.pairs[0] || a.walls[0];
      if (!issue) return null;
      const key = issue.bId != null ? `p:${issue.aId}:${issue.bId}` : `w:${issue.id}:${issue.wall}`;
      z.ws.issueKey = key;
      z.ws.ctx.deselectActiveItem();
      z.bus.emit('issue', { key });
      return {
        key,
        context: document.getElementById('inspectorSection').dataset.context,
      };
    });
    assert.ok(setup, 'expected a spatial issue');
    assert.equal(setup.context, 'issue');

    await page.click('#measureToggleBtn');
    const duringMeasure = await page.evaluate(() => ({
      context: document.getElementById('inspectorSection').dataset.context,
      tag: document.getElementById('inspectorContext').textContent,
      issueKey: window.__zkr.ws.issueKey,
      hasDoneBtn: !!document.querySelector('#inspectorBody [data-act="m-done"]'),
    }));
    assert.equal(duringMeasure.context, 'measure');
    assert.equal(duringMeasure.tag, 'Measure');
    assert.equal(duringMeasure.issueKey, setup.key, 'issueKey preserved while Measure active');
    assert.equal(duringMeasure.hasDoneBtn, true);

    await page.click('#inspectorBody [data-act="m-done"]');
    const afterMeasure = await page.evaluate(() => ({
      context: document.getElementById('inspectorSection').dataset.context,
      issueKey: window.__zkr.ws.issueKey,
    }));
    assert.equal(afterMeasure.context, 'issue');
    assert.equal(afterMeasure.issueKey, setup.key);
    assert.deepEqual(errors, []);
  });
});

test('T2 & T3: Inspector scrolls only on context/entity change and respects prefers-reduced-motion', async () => {
  await withPage(async ({ page, errors }) => {
    await page.evaluate(() => {
      const rp = document.getElementById('rightPanel');
      window.__scrollCalls = [];
      const orig = rp.scrollTo.bind(rp);
      rp.scrollTo = (opts) => {
        window.__scrollCalls.push(opts);
        return orig(opts);
      };
      const items = window.__zkr.state.placedItems;
      window.__zkr.ws.ctx.setActiveItem(items[0]);
    });

    const afterFirstSelect = await page.evaluate(() => window.__scrollCalls.splice(0));
    assert.equal(afterFirstSelect.length, 1);
    assert.equal(afterFirstSelect[0].behavior, 'smooth');

    // Move same item so clearance/signature changes and layout fires
    await page.evaluate(() => {
      const item = window.__zkr.state.placedItems[0];
      window.__zkr.ws.ctx.setItemPositionChecked(item, item.position.x + 0.35, item.position.z);
    });
    const duringDrag = await page.evaluate(() => window.__scrollCalls.splice(0));
    assert.equal(duringDrag.length, 0, 'no scroll jump when moving the same selected item');

    // Switch to another item -> should scroll once
    await page.evaluate(() => {
      window.__zkr.ws.ctx.setActiveItem(window.__zkr.state.placedItems[1]);
    });
    const afterSecondSelect = await page.evaluate(() => window.__scrollCalls.splice(0));
    assert.equal(afterSecondSelect.length, 1);

    // Emulate prefers-reduced-motion: reduce -> behavior should be 'auto'
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      window.__zkr.ws.ctx.setActiveItem(window.__zkr.state.placedItems[0]);
    });
    const reducedCalls = await page.evaluate(() => window.__scrollCalls.splice(0));
    assert.equal(reducedCalls.length, 1);
    assert.equal(reducedCalls[0].behavior, 'auto');
    assert.deepEqual(errors, []);
  });
});

test('T4: live announcements are narrowed to #inspectorStatus on meaningful context changes', async () => {
  await withPage(async ({ page, errors }) => {
    const structure = await page.evaluate(() => {
      const sec = document.getElementById('inspectorSection');
      const status = document.getElementById('inspectorStatus');
      return {
        sectionAriaLive: sec.getAttribute('aria-live'),
        statusAriaLive: status?.getAttribute('aria-live'),
        statusAtomic: status?.getAttribute('aria-atomic'),
        statusSrOnly: status?.classList.contains('sr-only'),
      };
    });
    assert.equal(structure.sectionAriaLive, null, '#inspectorSection must not have aria-live');
    assert.equal(structure.statusAriaLive, 'polite');
    assert.equal(structure.statusAtomic, 'true');
    assert.equal(structure.statusSrOnly, true);

    const announcements = await page.evaluate(() => {
      const status = document.getElementById('inspectorStatus');
      const item = window.__zkr.state.placedItems[0];
      window.__zkr.ws.ctx.setActiveItem(item);
      const onSelect = status.textContent;
      status.textContent = '';
      // Ordinary position/field update on the same item must not re-announce
      window.__zkr.ws.ctx.setItemPositionChecked(item, item.position.x + 0.2, item.position.z);
      const onMove = status.textContent;
      // Switching to Measure should announce
      window.__zkr.ws.ctx.measure.toggle(true);
      const onMeasure = status.textContent;
      return { onSelect, onMove, onMeasure };
    });
    assert.ok(announcements.onSelect.startsWith('Inspecting '), `got "${announcements.onSelect}"`);
    assert.equal(announcements.onMove, '', 'moving same item must not re-announce');
    assert.equal(announcements.onMeasure, 'Measurement tool active');
    assert.deepEqual(errors, []);
  });
});

test('T5: imported item ids containing markup stay inert in inspector issue controls', async () => {
  await withPage(async ({ page, errors }) => {
    const payload = '"><img src=x onerror="window.__xss_insp=1">';
    const doc = await page.evaluate(() => window.__zkr.captureProjectDocument());
    doc.items = [
      { id: 'audit-a', type: 'chair', x: 0, z: 0, rotation: 0 },
      { id: payload, type: 'chair', x: 0.05, z: 0.05, rotation: 0 },
    ];
    doc.measurements = [];
    await page.setInputFiles('#loadProjectJsonInput', filePayload('xss-id.json', JSON.stringify(doc)));
    await page.waitForFunction(() => /Loaded schema/.test(document.getElementById('projectFileStatus').textContent));

    await page.evaluate(() => document.querySelector('#inspectorBody [data-act="review"]')?.click());
    await page.waitForFunction(() => window.__zkr.ws.mode === 'inspect');
    await page.evaluate(() => document.querySelector('#inspectorBody [data-act="issue"]')?.click());
    await page.waitForFunction(() => document.getElementById('inspectorSection').dataset.context === 'issue');

    const rendered = await page.evaluate(() => ({
      executed: window.__xss_insp,
      injected: !!document.querySelector('#inspectorBody img'),
      context: document.getElementById('inspectorSection').dataset.context,
      hasCollision: /Collision/.test(document.getElementById('inspectorBody').textContent),
      selectIds: [...document.querySelectorAll('#inspectorBody [data-act="select"]')].map(el => el.dataset.id),
    }));
    assert.equal(rendered.executed, undefined, 'payload must not execute');
    assert.equal(rendered.injected, false, 'no injected markup may become DOM');
    assert.equal(rendered.context, 'issue');
    assert.equal(rendered.hasCollision, true, 'the issue detail still renders');
    assert.ok(rendered.selectIds.includes(payload), 'the untrusted id is stored as an attribute value, not markup');

    const selected = await page.evaluate(() => {
      const target = [...document.querySelectorAll('#inspectorBody [data-act="select"]')]
        .find(el => el.dataset.id === window.__zkr.state.placedItems[1].id);
      target?.click();
      return window.__zkr.state.activeItem?.id;
    });
    assert.equal(selected, payload, 'selecting the imported object still works');
    assert.deepEqual(errors, []);
  });
});
