// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// Real-time cost delta — the cost impact of the latest action, without opening
// the cost panel. Totals come from the app's own computeCostBreakdown()
// (subtotal + 12% delivery & install + 8% contingency); nothing is estimated
// separately. The delta is the difference between two consecutive real totals,
// with the cause derived by diffing the placed-item set.
// @ts-check
import { bus } from './bus.js';
import { ws, esc, money, signedMoney } from './ws.js';

/** @typedef {{ id: string | number, name: string, price: number }} CostItem */
/** @typedef {{ items: Map<string | number, { name: string, price: number }>, subtotal: number, total: number }} CostSnapshot */
/** @typedef {{ delta: number, why: string }} CostChange */
/** @typedef {{
 *   state: { placedItems: CostItem[] },
 *   computeCostBreakdown: (subtotal: number) => { total: number },
 *   toggleCostPanel: () => void,
 * }} CostDeltaCtx */

/** @param {Element | null} el @returns {HTMLElement | null} */
const asHtml = (el) => /** @type {HTMLElement | null} */ (el);

/** @param {CostDeltaCtx} ctx */
export function initCostDelta(ctx) {
  const pill = asHtml(document.getElementById('costPill')); if (!pill) return { reset() {} };
  const totalEl = asHtml(pill.querySelector('[data-f="total"]'));
  const chipEl = asHtml(pill.querySelector('[data-f="delta"]'));
  const whyEl = asHtml(pill.querySelector('[data-f="why"]'));
  /** @type {CostSnapshot | null} */
  let prev = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  const snapshot = () => {
    const items = new Map(ctx.state.placedItems.map(i => [i.id, { name: i.name, price: i.price }]));
    const subtotal = ctx.state.placedItems.reduce((s, i) => s + i.price, 0);
    return { items, subtotal, total: ctx.computeCostBreakdown(subtotal).total };
  };
  const describe = (added, removed) => {
    const one = (arr, verb) => arr.length === 1 ? `${arr[0].name} ${verb}` : `${arr.length} items ${verb}`;
    const sum = (arr) => arr.reduce((s, x) => s + x.price, 0);
    // Use the same breakdown as the displayed total, so the explanation of a
    // delta always matches the fee-inclusive amount actually shown.
    const feeInclusive = (arr) => ctx.computeCostBreakdown(sum(arr)).total;
    if (added.length && !removed.length) return `${one(added, 'added')} · ${money(feeInclusive(added))} incl. est. fees`;
    if (removed.length && !added.length) return `${one(removed, 'removed')} · ${money(feeInclusive(removed))} incl. est. fees`;
    return `${added.length} added, ${removed.length} removed`;
  };

  function render(cur, change) {
    totalEl.textContent = money(cur.total);
    pill.classList.toggle('is-empty', cur.items.size === 0);
    if (!change) return;
    chipEl.textContent = signedMoney(change.delta);
    chipEl.dataset.dir = change.delta < 0 ? 'down' : 'up';
    whyEl.textContent = change.why;
    pill.classList.add('has-delta');
    pill.setAttribute('aria-label', `Estimated total ${money(cur.total)}, ${signedMoney(change.delta)}: ${change.why}. Open cost estimate.`);
    clearTimeout(timer);
    timer = setTimeout(() => pill.classList.remove('has-delta'), 7000);
  }

  function update() {
    const cur = snapshot();
    let change = null;
    if (prev && Math.round(cur.total) !== Math.round(prev.total)) {
      const added = [], removed = [];
      cur.items.forEach((v, id) => { if (!prev.items.has(id)) added.push(v); });
      prev.items.forEach((v, id) => { if (!cur.items.has(id)) removed.push(v); });
      if (added.length || removed.length) change = { delta: cur.total - prev.total, why: describe(added, removed) };
    }
    prev = cur;
    render(cur, change);
  }
  const reset = () => { clearTimeout(timer); pill.classList.remove('has-delta'); prev = snapshot(); render(prev, null); };

  bus.on('layout', update);
  bus.on('baseline', reset);
  pill.addEventListener('click', () => ctx.toggleCostPanel());
  reset();
  return { reset, update };
}
