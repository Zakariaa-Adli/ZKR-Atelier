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

async function withPage(viewport, fn, options = {}) {
  const context = await browser.newContext({ viewport, ...options });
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

test('dialogs expose modal semantics and labelled titles', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    const dialogs = await page.evaluate(() => ['welcomeModal', 'helpModal', 'exportModal', 'costPanel'].map(id => {
      const el = document.getElementById(id);
      const labelId = el.getAttribute('aria-labelledby');
      return {
        id, role: el.getAttribute('role'), modal: el.getAttribute('aria-modal'),
        label: labelId ? !!document.getElementById(labelId)?.textContent.trim() : false,
      };
    }));
    for (const d of dialogs) {
      assert.equal(d.role, 'dialog', `${d.id} role`);
      assert.equal(d.modal, 'true', `${d.id} aria-modal`);
      assert.equal(d.label, true, `${d.id} has an accessible title`);
    }
    assert.deepEqual(errors, []);
  });
});

test('template dropdown supports arrow keys, Escape and focus restoration', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    await page.focus('#templateSelector');
    await page.keyboard.press('ArrowDown');
    const opened = await page.evaluate(() => ({
      expanded: document.getElementById('templateSelector').getAttribute('aria-expanded'),
      focusedRole: document.activeElement?.getAttribute('role'),
      focusedId: document.activeElement?.dataset.templateKey,
    }));
    assert.equal(opened.expanded, 'true');
    assert.equal(opened.focusedRole, 'option');
    assert.ok(opened.focusedId);
    await page.keyboard.press('ArrowDown');
    const moved = await page.evaluate(() => document.activeElement?.dataset.templateKey);
    assert.notEqual(moved, opened.focusedId, 'ArrowDown moves to the next option');
    await page.keyboard.press('Escape');
    const closed = await page.evaluate(() => ({
      expanded: document.getElementById('templateSelector').getAttribute('aria-expanded'),
      activeId: document.activeElement?.id,
    }));
    assert.equal(closed.expanded, 'false');
    assert.equal(closed.activeId, 'templateSelector');
    assert.deepEqual(errors, []);
  });
});

test('quality dropdown keyboard selection updates state and aria-selected', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    await page.focus('#qualitySelector');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown'); // High is the second option
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__zkr.state.quality === 'high');
    const state = await page.evaluate(() => ({
      selected: document.querySelector('#qualityDropdownMenu button[data-quality="high"]')?.getAttribute('aria-selected'),
      expanded: document.getElementById('qualitySelector').getAttribute('aria-expanded'),
      activeId: document.activeElement?.id,
    }));
    assert.equal(state.selected, 'true');
    assert.equal(state.expanded, 'false');
    assert.equal(state.activeId, 'qualitySelector');
    assert.deepEqual(errors, []);
  });
});

test('RTL language switching via the real menu keeps layout and menus usable', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    await page.focus('#langSelector');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown'); // العربية
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    const rtl = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      selected: document.querySelector('#langDropdownMenu button[data-lang="ar"]')?.getAttribute('aria-selected'),
    }));
    assert.equal(rtl.lang, 'ar');
    assert.equal(rtl.overflow, 0, 'RTL must not introduce horizontal overflow');
    assert.equal(rtl.selected, 'true');
    await page.focus('#qualitySelector');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'option');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
  });
});

test('reduced motion freezes the JS day/night cycle', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    await page.evaluate(() => { window.__zkr.state.timeAuto = true; window.__zkr.state.cityTime = 12; });
    const before = await page.evaluate(() => window.__zkr.state.cityTime);
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => window.__zkr.state.cityTime);
    assert.equal(after, before, 'prefers-reduced-motion must stop auto time advance');
    assert.deepEqual(errors, []);
  }, { reducedMotion: 'reduce' });
});

test('small labels are legible and interactive controls have accessible names', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    const report = await page.evaluate(() => {
      const unnamed = [...document.querySelectorAll('button,a,[role="button"]')].filter(el =>
        !(el.textContent || '').trim() && !el.getAttribute('aria-label') && !el.getAttribute('title')).length;
      const size = (sel) => {
        const el = document.querySelector(sel);
        return el ? parseFloat(getComputedStyle(el).fontSize) : null;
      };
      const luminance = (rgb) => {
        const [r, g, b] = rgb.match(/\d+/g).map(Number).map(v => {
          const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const label = document.querySelector('.topbar .nav-selector-label');
      const topbarBg = getComputedStyle(document.querySelector('.topbar')).backgroundColor;
      const bg = topbarBg.startsWith('rgba') && topbarBg.endsWith(', 0)')
        ? getComputedStyle(document.body).backgroundColor : topbarBg;
      const l1 = luminance(getComputedStyle(label).color), l2 = luminance(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      return {
        unnamed,
        sizes: ['.topbar .nav-selector-label', '.topbar .nav-mini-label', '.city-mode-badge', '.city-kpi span', '.city-selection-card .city-selection-meta'].map(size),
        contrast: ratio,
      };
    });
    assert.equal(report.unnamed, 0);
    assert.ok(report.sizes.every(v => v !== null && v >= 10), `small labels at least 10px: ${JSON.stringify(report.sizes)}`);
    assert.ok(report.contrast >= 4.5, `label contrast ${report.contrast.toFixed(2)} should be at least 4.5`);
    assert.deepEqual(errors, []);
  });
});
