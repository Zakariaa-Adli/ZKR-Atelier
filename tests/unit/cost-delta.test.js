import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDom, resetFakeDom } from './helpers/fake-dom.js';
import { bus } from '../../js/bus.js';
import { money, signedMoney } from '../../js/ws.js';

const dom = createFakeDom(['costPill']);
const pill = dom.get('costPill');
for (const f of ['total', 'delta', 'why']) {
  const el = dom.document.createElement('span');
  el.dataset.f = f;
  pill.appendChild(el);
}
const totalEl = pill.querySelector('[data-f="total"]');
const chipEl = pill.querySelector('[data-f="delta"]');
const whyEl = pill.querySelector('[data-f="why"]');

let rates = { delivery: 0.12, contingency: 0.08 };
const breakdown = (subtotal) => {
  const delivery = subtotal * rates.delivery;
  const contingency = subtotal * rates.contingency;
  return { subtotal, delivery, contingency, total: subtotal + delivery + contingency };
};
const ctx = {
  state: { placedItems: [] },
  computeCostBreakdown: breakdown,
  toggleCostPanel() {},
};

const { initCostDelta } = await import('../../js/cost-delta.js');
initCostDelta(ctx);

function setRates(delivery, contingency) { rates = { delivery, contingency }; }
function setItems(items) { ctx.state.placedItems = items; }
function baseline(items = []) { setItems(items); bus.emit('baseline'); }
function changeTo(items) { setItems(items); bus.emit('layout'); }
const item = (id, price, name = `Item ${id}`) => ({ id, name, price });

test('adding an item shows a fee-inclusive delta matching the shared breakdown', () => {
  setRates(0.12, 0.08);
  baseline();
  changeTo([item('a', 95, 'Dining Chair')]);
  const expected = breakdown(95).total;
  assert.equal(chipEl.textContent, signedMoney(expected));
  assert.equal(totalEl.textContent, money(expected));
  assert.match(whyEl.textContent, /Dining Chair added/);
  assert.ok(whyEl.textContent.includes(money(expected)));
  assert.match(whyEl.textContent, /incl\. est\. fees/);
});

test('removing an item shows a negative fee-inclusive delta', () => {
  setRates(0.12, 0.08);
  baseline([item('a', 95, 'Dining Chair')]);
  changeTo([]);
  assert.equal(chipEl.textContent, signedMoney(-breakdown(95).total));
  assert.match(whyEl.textContent, /Dining Chair removed/);
  assert.ok(whyEl.textContent.includes(money(breakdown(95).total)));
});

test('zero-fee breakdown produces a delta equal to the raw subtotal', () => {
  setRates(0, 0);
  baseline();
  changeTo([item('a', 95)]);
  assert.equal(chipEl.textContent, signedMoney(95));
  assert.ok(whyEl.textContent.includes(money(95)));
});

test('delivery-only and contingency-only rates are both honoured', () => {
  setRates(0.1, 0);
  baseline();
  changeTo([item('a', 100)]);
  assert.equal(chipEl.textContent, signedMoney(110));
  setRates(0, 0.05);
  baseline();
  changeTo([item('b', 100)]);
  assert.equal(chipEl.textContent, signedMoney(105));
});

test('combined fees with a different price do not assume a fixed multiplier', () => {
  setRates(0.12, 0.08);
  baseline();
  changeTo([item('a', 250)]);
  assert.equal(chipEl.textContent, signedMoney(300));
  setRates(0.2, 0.1);
  baseline();
  changeTo([item('b', 200)]);
  assert.equal(chipEl.textContent, signedMoney(260));
});

test('fractional prices follow the same rounding as the displayed total', () => {
  setRates(0.12, 0.08);
  baseline();
  changeTo([item('a', 1)]);
  assert.equal(chipEl.textContent, signedMoney(breakdown(1).total));
  assert.ok(whyEl.textContent.includes(money(breakdown(1).total)));
});

test('simultaneous add and remove reports counts and a consistent delta', () => {
  setRates(0.12, 0.08);
  baseline([item('a', 100, 'Sofa')]);
  changeTo([item('b', 50, 'Chair')]);
  const expected = breakdown(50).total - breakdown(100).total;
  assert.equal(chipEl.textContent, signedMoney(expected));
  assert.match(whyEl.textContent, /1 added, 1 removed/);
});

test.after(() => resetFakeDom());
