import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDom, resetFakeDom } from './helpers/fake-dom.js';

const dom = createFakeDom(['presentSummary', 'projectName']);
const summary = dom.get('presentSummary');
const projectName = dom.get('projectName');

const ctx = {
  state: { template: 'cafe', placedItems: [], roomArea: 120, maxCapacity: 40, analysis: null },
  TEMPLATES: { cafe: { label: 'Cafe' } },
  computeCostBreakdown: (subtotal) => ({ total: subtotal }),
  measure: { active: false, setVisible() {} },
  selectItem() {}, disarmMove() {}, setCityScale() {}, deselectActiveItem() {},
  toggleCostPanel() {}, closeDrawers() {}, updateBreadcrumb() {}, showToast() {},
};

const { initModes } = await import('../../js/modes.js');
const api = initModes(ctx);

function renderWithName(value) {
  projectName.textContent = value;
  api.renderSummary();
  return {
    name: summary.children[1]?.textContent,
    imgCount: summary.querySelectorAll('img').length,
    innerHTMLWrites: summary.innerHTMLWrites,
    gridStats: summary.children[2]?.children.length,
    firstStatValue: summary.children[2]?.children[0]?.children[0]?.textContent,
    eyebrow: summary.children[0]?.textContent,
  };
}

test('presentation summary renders a normal project name as text', () => {
  const r = renderWithName('Canal House Cafe');
  assert.equal(r.name, 'Canal House Cafe');
  assert.equal(r.imgCount, 0);
  assert.equal(r.innerHTMLWrites, 0);
  assert.equal(r.eyebrow, 'Cafe');
  assert.equal(r.gridStats, 4);
  assert.equal(r.firstStatValue, '120 m²');
});

test('empty project name falls back to Untitled project without HTML writes', () => {
  const r = renderWithName('   ');
  assert.equal(r.name, 'Untitled project');
  assert.equal(r.innerHTMLWrites, 0);
});

test('special characters are preserved literally', () => {
  const payload = `< & > " '`;
  const r = renderWithName(payload);
  assert.equal(r.name, payload);
  assert.equal(r.innerHTMLWrites, 0);
  assert.equal(r.imgCount, 0);
});

test('HTML bold tags are displayed as text and create no elements', () => {
  const r = renderWithName('<b>bold</b>');
  assert.equal(r.name, '<b>bold</b>');
  assert.equal(r.innerHTMLWrites, 0);
  assert.equal(summary.querySelectorAll('b').length, 4); // only the four stat value elements
});

test('image event-handler payload is inert', () => {
  const r = renderWithName('<img src=x onerror="window.__xss=1">');
  assert.equal(r.name, '<img src=x onerror="window.__xss=1">');
  assert.equal(r.imgCount, 0);
  assert.equal(globalThis.window.__xss, undefined);
  assert.equal(r.innerHTMLWrites, 0);
});

test('script-like string is inert', () => {
  const r = renderWithName('<script>window.__xss=1</script>');
  assert.equal(r.name, '<script>window.__xss=1</script>');
  assert.equal(r.innerHTMLWrites, 0);
  assert.equal(globalThis.window.__xss, undefined);
});

test.after(() => resetFakeDom());
