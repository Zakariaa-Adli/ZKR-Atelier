import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnalytics } from '../../js/analytics.js';

function makeEl(id = '') {
  return {
    id, textContent: '', innerHTML: '', className: '', style: {}, children: [],
    dataset: {}, handlers: {},
    appendChild(el) { this.children.push(el); },
    addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); },
    querySelectorAll() { return this.queried || []; },
  };
}

function makeAnalytics(items = []) {
  const elements = new Map();
  const created = [];
  const state = { placedItems: items, maxCapacity: 2 };
  const catalog = {
    chair: { name: 'Chair', icon: 'fa-chair', price: 95, seats: 1, cat: 'comfort' },
    table: { name: 'Table', icon: 'fa-table', price: 480, seats: 0, cat: 'surfaces' },
  };
  const highlights = [];
  let time = 0, rafId = 0;
  const frames = new Map();
  const cancelled = [];
  const translations = { 'insight.empty': 'Add furniture to see live layout suggestions.' };
  const analytics = createAnalytics({
    getState: () => state,
    getCatalog: () => catalog,
    t: (key) => translations[key] || key,
    highlightPlacedItems: (ids) => highlights.push(ids),
    getElement: (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement: (tag) => { const el = makeEl(tag); created.push(el); return el; },
    requestAnimationFrame: (cb) => { const id = ++rafId; frames.set(id, cb); return id; },
    cancelAnimationFrame: (id) => { cancelled.push(id); frames.delete(id); },
    now: () => time,
  });
  return {
    analytics, elements, created, state, catalog, highlights, cancelled,
    el: (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    flush(dt) {
      time += dt;
      const pending = [...frames.entries()];
      frames.clear();
      pending.forEach(([, cb]) => cb());
    },
    setTime: (v) => { time = v; },
    frames,
  };
}

const item = (id, type, name, price = 95) => ({ id, type, name, price, position: { x: 0, z: 0 }, rotation: 0 });

test('computeCostBreakdown uses the shared 12%/8% rates for all subtotals', () => {
  const { analytics } = makeAnalytics();
  assert.deepEqual(analytics.computeCostBreakdown(1000), { subtotal: 1000, delivery: 120, contingency: 80, total: 1200 });
  assert.deepEqual(analytics.computeCostBreakdown(0), { subtotal: 0, delivery: 0, contingency: 0, total: 0 });
  assert.equal(analytics.computeCostBreakdown(95).total, 114);
});

test('updateCostPanel renders totals and grouped rows, with an empty-state branch', () => {
  const h = makeAnalytics([item('a', 'chair', 'Chair'), item('b', 'chair', 'Chair'), item('c', 'table', 'Table', 480)]);
  h.analytics.updateCostPanel(670);
  assert.equal(h.elements.get('costSubtotal').textContent, '$670');
  assert.equal(h.elements.get('costDelivery').textContent, '$80');
  assert.equal(h.elements.get('costContingency').textContent, '$54');
  assert.equal(h.elements.get('costTotal').textContent, '$804');
  assert.equal(h.elements.get('analyticsCostTotal').textContent, '$804');
  assert.equal(h.created.length, 2, 'two type groups → two rows');
  assert.match(h.created[0].innerHTML, /Chair/);
  assert.match(h.created[0].innerHTML, /× 2/);

  const empty = makeAnalytics([]);
  empty.analytics.updateCostPanel(0);
  assert.match(empty.elements.get('costContent').innerHTML, /No items yet/);
});

test('updatePlacedList groups by type and preserves the no-items message', () => {
  const h = makeAnalytics([item('a', 'chair', 'Chair'), item('b', 'chair', 'Chair'), item('c', 'table', 'Table', 480)]);
  h.analytics.updatePlacedList();
  assert.equal(h.created.length, 2);
  assert.match(h.created[0].innerHTML, /×2/);
  assert.match(h.created[1].innerHTML, /Table/);

  const empty = makeAnalytics([]);
  empty.analytics.updatePlacedList();
  assert.match(empty.elements.get('placedList').innerHTML, /No items yet/);
});

test('renderDesignIntelligence keeps rule-based tips and delegates locate clicks', () => {
  const h = makeAnalytics([item('a', 'chair', 'Chair'), item('b', 'table', 'Table', 480)]);
  const card = h.el('insightCard');
  const locate = makeEl();
  locate.dataset.insightIdx = '1';
  card.queried = [locate];
  h.analytics.renderDesignIntelligence({
    seats: 5, total: 670, density: 0.5, overCapacity: true, tightestClearance: 0.4,
    tightestClearanceIds: ['a', 'b'], accessible: false, spaceEfficiencyPct: 80, projectScore: 71,
  });
  assert.match(card.innerHTML, /exceeds the 2-seat capacity limit/);
  assert.match(card.innerHTML, /insight-item--warn/);
  assert.match(card.innerHTML, /data-insight-idx="1"/);
  locate.handlers.click[0]();
  assert.deepEqual(h.highlights[0], ['a', 'b'], 'clickable tip highlights its related items');
  locate.handlers.keydown[0]({ key: 'Enter', preventDefault() {} });
  assert.equal(h.highlights.length, 2);

  const empty = makeAnalytics([]);
  empty.analytics.renderDesignIntelligence({
    seats: 0, total: 0, density: 0, overCapacity: false, tightestClearance: Infinity,
    tightestClearanceIds: [], accessible: true, spaceEfficiencyPct: 0, projectScore: 0,
  });
  assert.match(empty.elements.get('insightCard').innerHTML, /Add furniture to see live layout suggestions/);
});

test('animateNumber reaches its target through injected RAF and cancels stale frames', () => {
  const h = makeAnalytics();
  const el = h.el('capacityCount');
  el.textContent = '0';
  h.analytics.animateNumber('capacityCount', 100);
  assert.equal(Number(el.textContent), 0);
  h.flush(200);
  assert.ok(Number(el.textContent) > 0 && Number(el.textContent) < 100);
  h.flush(200);
  assert.equal(el.textContent, 100);
  assert.equal(h.frames.size, 0);
  const before = h.cancelled.length;
  h.analytics.animateNumber('capacityCount', 100);
  assert.equal(h.cancelled.length, before, 'unchanged target must not schedule or cancel');
  assert.equal(el.textContent, 100);
});
