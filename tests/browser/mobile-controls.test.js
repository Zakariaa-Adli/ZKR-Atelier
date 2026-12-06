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

async function withViewport(viewport, fn) {
  const context = await browser.newContext({ viewport });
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

async function openPalette(page) {
  await page.click('#paletteBtn');
  await page.waitForFunction(() => !document.getElementById('commandPalette').hidden);
}

async function runCommand(page, query, titlePattern) {
  await openPalette(page);
  await page.fill('#cmdkInput', query);
  const option = page.getByRole('option', { name: titlePattern }).first();
  assert.equal(await option.count() > 0, true, `command matching ${titlePattern} should exist`);
  await option.click();
  await page.waitForFunction(() => document.getElementById('commandPalette').hidden);
}

const TIERS = ['ultra', 'high', 'medium', 'low'];
const label = (tier) => tier[0].toUpperCase() + tier.slice(1);

test('390x844: palette exposes exactly one command per quality tier and postFX, with current-state labels', async () => {
  await withViewport({ width: 390, height: 844 }, async ({ page, errors }) => {
    await openPalette(page);
    const commands = await page.evaluate(() => window.__zkr.ws.ctx.__palette.commands().map(c => c.title));
    const qualityCommands = commands.filter(t => t.startsWith('Rendering quality:'));
    assert.equal(qualityCommands.length, 4);
    const current = await page.evaluate(() => window.__zkr.state.quality);
    for (const tier of TIERS) {
      const matches = qualityCommands.filter(t => t.startsWith(`Rendering quality: ${label(tier)}`));
      assert.equal(matches.length, 1, `exactly one command for ${tier}`);
      assert.equal(matches[0].includes('(current)'), tier === current, 'current tier label must be accurate');
    }
    assert.equal(commands.filter(t => /realistic rendering/i.test(t)).length, 1);
    const optionHeight = await page.evaluate(() => {
      const li = document.querySelector('#cmdkList li[data-i]');
      return li ? getComputedStyle(li).minHeight : null;
    });
    assert.equal(optionHeight, '44px', 'palette rows must be 44px touch targets on mobile');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
  });
});

test('390x844: keyboard-only palette operation runs commands and restores focus', async () => {
  await withViewport({ width: 390, height: 844 }, async ({ page, errors }) => {
    await page.focus('#paletteBtn');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('commandPalette').hidden);
    await page.keyboard.type('Rendering quality: Low');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__zkr.state.quality === 'low');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'paletteBtn', 'focus returns to the palette trigger');

    const before = await page.evaluate(() => window.__zkr.state.postFX);
    await page.focus('#paletteBtn');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('commandPalette').hidden);
    await page.keyboard.type('realistic rendering');
    await page.keyboard.press('Enter');
    await page.waitForFunction(v => window.__zkr.state.postFX === v, !before);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'paletteBtn');
    assert.deepEqual(errors, []);
  });
});

test('390x844: each tier can be selected from the palette even with the desktop quality rail hidden', async () => {
  await withViewport({ width: 390, height: 844 }, async ({ page, errors }) => {
    await page.evaluate(() => { document.getElementById('qualitySelector').style.display = 'none'; });
    for (const tier of TIERS) {
      await runCommand(page, `Rendering quality: ${label(tier)}`, new RegExp(`Rendering quality: ${label(tier)}`));
      await page.waitForFunction(t => window.__zkr.state.quality === t, tier);
      const state = await page.evaluate(t => ({
        selected: document.querySelector(`#qualityDropdownMenu button[data-quality="${t}"]`)?.getAttribute('aria-selected'),
        active: document.querySelector(`#qualityDropdownMenu button[data-quality="${t}"]`)?.classList.contains('active'),
        toast: document.getElementById('toast')?.textContent || '',
      }), tier);
      assert.equal(state.selected, 'true');
      assert.equal(state.active, true);
      assert.match(state.toast, new RegExp(`quality: ${label(tier)}`, 'i'));
    }
    assert.deepEqual(errors, []);
  });
});

test('375x812: postFX toggles from the palette and state stays consistent across repeats', async () => {
  await withViewport({ width: 375, height: 812 }, async ({ page, errors }) => {
    const initial = await page.evaluate(() => window.__zkr.state.postFX);
    for (let i = 0; i < 3; i++) {
      const before = await page.evaluate(() => window.__zkr.state.postFX);
      const verb = before ? 'Disable' : 'Enable';
      await runCommand(page, 'realistic rendering', new RegExp(`${verb} realistic rendering`));
      await page.waitForFunction(v => window.__zkr.state.postFX === v, !before);
      const state = await page.evaluate(() => ({
        postFX: window.__zkr.state.postFX,
        pressed: document.getElementById('postFxToggleBtn')?.getAttribute('aria-pressed'),
        active: document.getElementById('postFxToggleBtn')?.classList.contains('active'),
      }));
      assert.equal(state.postFX, !before);
      assert.equal(state.pressed, String(!before));
      assert.equal(state.active, !before);
    }
    assert.equal(await page.evaluate(() => window.__zkr.state.postFX), !initial, 'odd number of toggles should flip state');
    assert.deepEqual(errors, []);
  });
});

for (const viewport of [{ width: 390, height: 844 }, { width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}x${viewport.height}: no horizontal overflow and rail controls readable`, async () => {
    await withViewport(viewport, async ({ page, errors }) => {
      const layout = await page.evaluate(() => {
        const rect = (id) => {
          const r = document.getElementById(id).getBoundingClientRect();
          return { left: r.left, right: r.right, width: r.width };
        };
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          quality: rect('qualitySelector'),
          postfx: rect('postFxToggleBtn'),
          palette: rect('paletteBtn'),
        };
      });
      assert.equal(layout.overflow, 0);
      for (const key of ['quality', 'postfx', 'palette']) {
        assert.ok(layout[key].width >= 28, `${key} control must have a usable target`);
        assert.ok(layout[key].left >= 0 && layout[key].right <= viewport.width + 1, `${key} control must be on screen`);
      }
      assert.deepEqual(errors, []);
    });
  });
}
