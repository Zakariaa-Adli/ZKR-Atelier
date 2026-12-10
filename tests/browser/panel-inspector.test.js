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

async function withPage(viewport, fn) {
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
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

test('T1: collapsed rails hide inspector body, keep titles readable, and use >=24px buttons', async () => {
  await withPage({ width: 1366, height: 768 }, async ({ page, errors }) => {
    const btnBoxes = await page.evaluate(() => {
      const l = document.getElementById('leftRailCollapse').getBoundingClientRect();
      const r = document.getElementById('rightRailCollapse').getBoundingClientRect();
      return { left: { w: l.width, h: l.height }, right: { w: r.width, h: r.height } };
    });
    assert.ok(btnBoxes.left.w >= 24 && btnBoxes.left.h >= 24, `left collapse btn >=24px: ${JSON.stringify(btnBoxes.left)}`);
    assert.ok(btnBoxes.right.w >= 24 && btnBoxes.right.h >= 24, `right collapse btn >=24px: ${JSON.stringify(btnBoxes.right)}`);

    await page.click('#leftRailCollapse');
    await page.click('#rightRailCollapse');

    const collapsedState = await page.evaluate(() => {
      const left = document.getElementById('leftPanel');
      const right = document.getElementById('rightPanel');
      const inspectorBody = document.getElementById('inspectorBody');
      const placedList = document.getElementById('placedList');
      const titles = [...document.querySelectorAll('.panel.rail-collapsed .panel-title')].map(el => {
        const cs = getComputedStyle(el);
        return { text: el.textContent.trim(), writingMode: cs.writingMode, width: el.getBoundingClientRect().width };
      });
      return {
        leftCollapsed: left.classList.contains('rail-collapsed'),
        rightCollapsed: right.classList.contains('rail-collapsed'),
        inspectorDisplay: getComputedStyle(inspectorBody).display,
        placedDisplay: getComputedStyle(placedList).display,
        titles,
      };
    });
    assert.equal(collapsedState.leftCollapsed, true);
    assert.equal(collapsedState.rightCollapsed, true);
    assert.equal(collapsedState.inspectorDisplay, 'none');
    assert.equal(collapsedState.placedDisplay, 'none');
    assert.ok(collapsedState.titles.length > 0);
    for (const t of collapsedState.titles) {
      assert.equal(t.writingMode, 'vertical-rl', `title "${t.text}" uses vertical-rl`);
      assert.ok(t.width <= 36, `title "${t.text}" fits inside collapsed rail (${t.width}px)`);
    }

    await page.click('#leftRailCollapse');
    await page.click('#rightRailCollapse');
    const restored = await page.evaluate(() => ({
      leftW: document.getElementById('leftPanel').getBoundingClientRect().width,
      rightW: document.getElementById('rightPanel').getBoundingClientRect().width,
      inspectorDisplay: getComputedStyle(document.getElementById('inspectorBody')).display,
    }));
    assert.ok(restored.leftW >= 220, `left panel restored (${restored.leftW}px)`);
    assert.ok(restored.rightW >= 240, `right panel restored (${restored.rightW}px)`);
    assert.notEqual(restored.inspectorDisplay, 'none');
    assert.deepEqual(errors, []);
  });
});

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1000, height: 700 },
]) {
  test(`T2: furniture catalog has visible rows at ${vp.width}x${vp.height} without overflow`, async () => {
    await withPage(vp, async ({ page, errors }) => {
      const metrics = await page.evaluate(() => {
        const leftPanel = document.getElementById('leftPanel').getBoundingClientRect();
        const templateGrid = document.getElementById('templateGrid').getBoundingClientRect();
        const furnitureSection = document.querySelector('#leftPanel .panel-section.scroll').getBoundingClientRect();
        const visibleCards = [...document.querySelectorAll('#itemLibrary .item-card')].filter(el => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > furnitureSection.top && r.top < leftPanel.bottom - 10;
        }).length;
        return {
          templateGridHeight: templateGrid.height,
          furnitureSectionHeight: furnitureSection.height,
          visibleCards,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      assert.ok(metrics.templateGridHeight <= 220, `templateGrid bounded (${metrics.templateGridHeight}px)`);
      assert.ok(metrics.furnitureSectionHeight >= 220, `furniture section usable (${metrics.furnitureSectionHeight}px)`);
      assert.ok(metrics.visibleCards >= 2, `visible furniture cards >= 2 (got ${metrics.visibleCards})`);
      assert.ok(metrics.docOverflow <= 0, `no horizontal overflow (${metrics.docOverflow}px)`);
      assert.deepEqual(errors, []);
    });
  });
}

test('T3: catalog chips and item cards are semantic buttons with keyboard and aria-pressed support', async () => {
  await withPage({ width: 1440, height: 900 }, async ({ page, errors }) => {
    const semantics = await page.evaluate(() => {
      const fChips = [...document.querySelectorAll('#furnitureCategoryTabs > *')];
      const tChips = [...document.querySelectorAll('#templateCategoryTabs > *')];
      const cards = [...document.querySelectorAll('#itemLibrary .item-card')];
      return {
        fTags: fChips.map(el => `${el.tagName}:${el.getAttribute('type')}:${el.getAttribute('aria-pressed')}`),
        tTags: tChips.map(el => `${el.tagName}:${el.getAttribute('type')}:${el.getAttribute('aria-pressed')}`),
        cTags: cards.slice(0, 4).map(el => `${el.tagName}:${el.getAttribute('type')}:${el.getAttribute('aria-pressed')}`),
      };
    });
    assert.ok(semantics.fTags.every(s => s.startsWith('BUTTON:button:')));
    assert.ok(semantics.tTags.every(s => s.startsWith('BUTTON:button:')));
    assert.ok(semantics.cTags.every(s => s.startsWith('BUTTON:button:')));

    await page.focus('#furnitureCategoryTabs button.chip:nth-child(2)');
    await page.keyboard.press('Enter');
    const afterEnter = await page.evaluate(() => {
      const active = document.querySelector('#furnitureCategoryTabs button.chip.active');
      return { text: active?.textContent, pressed: active?.getAttribute('aria-pressed') };
    });
    assert.equal(afterEnter.pressed, 'true');
    assert.notEqual(afterEnter.text, 'All');

    await page.focus('#templateCategoryTabs button.chip:nth-child(2)');
    await page.keyboard.press('Space');
    const afterSpace = await page.evaluate(() => {
      const active = document.querySelector('#templateCategoryTabs button.chip.active');
      return { pressed: active?.getAttribute('aria-pressed') };
    });
    assert.equal(afterSpace.pressed, 'true');

    await page.focus('#itemLibrary button.item-card:first-child');
    await page.keyboard.press('Enter');
    const cardPressed = await page.evaluate(() => document.querySelector('#itemLibrary button.item-card.active')?.getAttribute('aria-pressed'));
    assert.equal(cardPressed, 'true');
    assert.deepEqual(errors, []);
  });
});

test('T4: context toolbar clamps inside 390x844 mobile viewport and mobile drawer still works', async () => {
  await withPage({ width: 390, height: 844 }, async ({ page, errors }) => {
    await page.evaluate(() => {
      const first = window.__zkr.state.placedItems[0];
      if (!first) return;
      // Place item far to the left/top edge in world space so projection goes near/past edge
      first.mesh.position.set(-25, 0, -25);
      first.position.x = -25;
      first.position.z = -25;
      window.__zkr.ws.ctx.setActiveItem(first);
    });
    await page.waitForTimeout(80);
    const leftEdgeRect = await page.evaluate(() => {
      const tb = document.getElementById('contextToolbar');
      const r = tb.getBoundingClientRect();
      return { visible: tb.classList.contains('visible'), left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight };
    });
    assert.equal(leftEdgeRect.visible, true);
    assert.ok(leftEdgeRect.left >= 0, `toolbar left >= 0 (${leftEdgeRect.left})`);
    assert.ok(leftEdgeRect.right <= leftEdgeRect.vw, `toolbar right <= vw (${leftEdgeRect.right} <= ${leftEdgeRect.vw})`);
    assert.ok(leftEdgeRect.top >= 0, `toolbar top >= 0 (${leftEdgeRect.top})`);
    assert.ok(leftEdgeRect.bottom <= leftEdgeRect.vh, `toolbar bottom <= vh (${leftEdgeRect.bottom} <= ${leftEdgeRect.vh})`);

    await page.evaluate(() => {
      const first = window.__zkr.state.placedItems[0];
      if (!first) return;
      first.mesh.position.set(25, 0, 25);
      first.position.x = 25;
      first.position.z = 25;
    });
    await page.waitForTimeout(80);
    const rightEdgeRect = await page.evaluate(() => {
      const r = document.getElementById('contextToolbar').getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight };
    });
    assert.ok(rightEdgeRect.left >= 0, `toolbar left >= 0 (${rightEdgeRect.left})`);
    assert.ok(rightEdgeRect.right <= rightEdgeRect.vw, `toolbar right <= vw (${rightEdgeRect.right} <= ${rightEdgeRect.vw})`);
    assert.ok(rightEdgeRect.top >= 0, `toolbar top >= 0 (${rightEdgeRect.top})`);
    assert.ok(rightEdgeRect.bottom <= rightEdgeRect.vh, `toolbar bottom <= vh (${rightEdgeRect.bottom} <= ${rightEdgeRect.vh})`);

    // Mobile drawer still opens and closes cleanly without horizontal overflow
    await page.click('#leftPanelToggle');
    const drawer = await page.evaluate(() => ({
      open: document.getElementById('leftPanel').classList.contains('open'),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    assert.equal(drawer.open, true);
    assert.ok(drawer.overflow <= 0, `no horizontal overflow (${drawer.overflow})`);
    assert.deepEqual(errors, []);
  });
});
