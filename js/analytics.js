// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// P3-1: design-intelligence, placed-item list and cost-panel rendering extracted
// from app.js. DOM lookups, RAF, translations, state and the existing scene
// highlight callback are injected through ctx — no globals, no app.js import,
// no module-level DOM access and no new event listeners at module load.
import { DELIVERY_RATE, CONTINGENCY_RATE } from './constants.js';

/** @param {import('./context-types.js').WorkspaceContext} ctx */
export function createAnalytics(ctx) {
  const {
    getState,
    getCatalog,
    t,
    highlightPlacedItems,
    getElement,
    createElement,
    requestAnimationFrame: raf,
    cancelAnimationFrame: cancelRaf,
    now,
  } = ctx;

  // Floor-scoped view of state (P4-3). Layout insights and the placed list
  // describe the floor being edited; cost math stays project-wide and keeps
  // using getState. Falls back to getState so callers that predate floors
  // (and the unit harness) behave exactly as before.
  const getFloorState = ctx.getFloorState || getState;

  const _numberAnims = new Map(); // tracks the in-flight RAF id per element so rapid updates don't race

  // Real rule-based analysis over the current placedItems/state — every
  // number quoted in a tip is read directly off the scene, never invented.
  function renderDesignIntelligence({ seats, total, density, overCapacity, tightestClearance, tightestClearanceIds, accessible, spaceEfficiencyPct, projectScore }) {
    const card = getElement('insightCard');
    if (!card) return;
    const state = getFloorState();
    const ITEM_CATALOG = getCatalog();
    const tips = [];

    if (state.placedItems.length === 0) {
      card.innerHTML = `<div class="insight-empty">${t('insight.empty')}</div>`;
      return;
    }

    // Approximation: treats maxCapacity as an item-count cutoff over the
    // seating items in placement order, not an exact seats-per-item accounting
    // (a single item can provide more than one seat). Good enough to point at
    // genuinely seating-related, likely-excess items — the capacity numbers
    // in the tip text itself are the precise figures, this is just "what to
    // glow."
    const overCapacityIds = overCapacity
      ? state.placedItems.filter(i => ITEM_CATALOG[i.type]?.seats).slice(state.maxCapacity).map(i => i.id)
      : [];
    if (overCapacity) {
      tips.push({ level: 'warn', icon: 'fa-triangle-exclamation', relatedIds: overCapacityIds,
        text: `Seating (${seats}) exceeds the ${state.maxCapacity}-seat capacity limit — remove or relocate ${seats - state.maxCapacity} seat${seats - state.maxCapacity === 1 ? '' : 's'} to stay compliant.` });
    }

    if (!accessible && isFinite(tightestClearance)) {
      tips.push({ level: 'warn', icon: 'fa-person-walking-arrow-right', relatedIds: tightestClearanceIds,
        text: `Clearance between ${tightestClearanceIds.length > 1 ? 'two objects' : 'an object and the room boundary'} is only ${Math.max(0, tightestClearance).toFixed(2)}m — widen the gap to at least 0.9m for accessible circulation.` });
    }

    if (density > 0.45) {
      tips.push({ level: 'suggestion', icon: 'fa-compress',
        text: `Seating density is ${density.toFixed(2)} seats/m², on the high side — spacing seating out slightly usually improves perceived comfort and flow.` });
    } else if (density > 0 && density < 0.12 && state.placedItems.length > 2) {
      tips.push({ level: 'suggestion', icon: 'fa-expand',
        text: `Seating density is ${density.toFixed(2)} seats/m² — this floor has room for more covers if higher capacity is the goal.` });
    }

    if (spaceEfficiencyPct > 0 && spaceEfficiencyPct < 25) {
      tips.push({ level: 'suggestion', icon: 'fa-border-none',
        text: `Space efficiency is ${spaceEfficiencyPct}% — a fair amount of usable floor is still open for additional furniture or storage.` });
    } else if (spaceEfficiencyPct > 78) {
      tips.push({ level: 'warn', icon: 'fa-triangle-exclamation',
        text: `Space efficiency is ${spaceEfficiencyPct}% — the floor is close to fully packed, which typically hurts circulation and fire-egress margins.` });
    }

    const surfaceItems = state.placedItems.filter(i => ITEM_CATALOG[i.type]?.cat === 'surfaces');
    const comfortCount = state.placedItems.filter(i => ITEM_CATALOG[i.type]?.cat === 'comfort').length;
    if (surfaceItems.length > 0 && comfortCount === 0) {
      tips.push({ level: 'suggestion', icon: 'fa-chair', relatedIds: surfaceItems.map(i => i.id),
        text: `${surfaceItems.length} table/counter surface${surfaceItems.length === 1 ? ' is' : 's are'} placed with no seating yet — add chairs or stools to make this area usable.` });
    }

    if (tips.length === 0) {
      tips.push({ level: 'good', icon: 'fa-circle-check',
        text: `Layout is balanced — ${spaceEfficiencyPct}% space efficiency and full clearance compliance at a project score of ${projectScore}.` });
    }

    card.innerHTML = tips.slice(0, 4).map((tip, idx) => `
    <div class="insight-item insight-item--${tip.level}${tip.relatedIds?.length ? ' insight-item--clickable' : ''}" ${tip.relatedIds?.length ? `data-insight-idx="${idx}" role="button" tabindex="0" title="Click to highlight in the 3D view"` : ''}>
      <i class="fa-solid ${tip.icon}" aria-hidden="true"></i>
      <span>${tip.text}</span>
      ${tip.relatedIds?.length ? '<i class="fa-solid fa-cube insight-item-locate" aria-hidden="true"></i>' : ''}
    </div>
  `).join('');

    // Wire up "locate in scene" clicks — reuses the existing OutlinePass
    // rather than introducing a second highlight system, and briefly
    // deselects any active item first so the two selection states don't
    // visually conflict.
    card.querySelectorAll('[data-insight-idx]').forEach(el => {
      const tip = tips[Number(el.dataset.insightIdx)];
      const activate = () => highlightPlacedItems(tip.relatedIds);
      el.addEventListener('click', activate);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } });
    });
  }

  function animateNumber(id, target) {
    const el = getElement(id);
    const current = parseInt(el.textContent) || 0;
    if (current === target) return;
    const prevAnim = _numberAnims.get(id);
    if (prevAnim) cancelRaf(prevAnim);
    const diff = target - current;
    const start = now();
    const dur = 400;
    function tick() {
      const p = Math.min(1, (now() - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(current + diff * eased);
      if (p < 1) {
        _numberAnims.set(id, raf(tick));
      } else {
        el.textContent = target;
        _numberAnims.delete(id);
      }
    }
    tick();
  }

  function updatePlacedList() {
    const state = getFloorState();
    const ITEM_CATALOG = getCatalog();
    const list = getElement('placedList');
    if (state.placedItems.length === 0) {
      list.innerHTML = `<div class="placed-list-empty"><i class="fa-solid fa-couch" aria-hidden="true"></i><span>No items yet.<br>Click a furniture piece<br>on the left to start.</span></div>`;
      return;
    }
    const grouped = {};
    state.placedItems.forEach(i => {
      if (!grouped[i.type]) grouped[i.type] = { count: 0, ...i };
      grouped[i.type].count++;
    });
    list.innerHTML = '';
    Object.values(grouped).forEach(g => {
      const row = createElement('div');
      row.className = 'flex items-center gap-2.5 p-2 rounded-md border';
      row.style.borderColor = 'var(--line-soft)';
      row.style.background = 'var(--surface-2)';
      row.innerHTML = `
        <div class="w-7 h-7 rounded flex items-center justify-center" style="background: var(--bg-2);">
          <i class="fa-solid ${ITEM_CATALOG[g.type].icon} text-[11px]"></i>
        </div>
        <div class="flex-1 min-w-0">
          <div class="text-[11px] font-semibold truncate">${g.name}</div>
          <div class="text-[10px] font-mono" style="color: var(--charcoal-3);">×${g.count} · $${g.price}</div>
        </div>
        <div class="text-[11px] font-mono font-semibold">$${(g.price * g.count).toLocaleString()}</div>
      `;
      list.appendChild(row);
    });
  }

  // Single source of truth for cost math — used by both the cost panel and PDF export
  // so delivery/contingency rates can never drift out of sync between the two views.
  function computeCostBreakdown(subtotal) {
    const delivery = subtotal * DELIVERY_RATE;
    const contingency = subtotal * CONTINGENCY_RATE;
    const total = subtotal + delivery + contingency;
    return { subtotal, delivery, contingency, total };
  }

  function updateCostPanel(subtotal) {
    const state = getState();
    const ITEM_CATALOG = getCatalog();
    const { delivery, contingency, total } = computeCostBreakdown(subtotal);
    getElement('costSubtotal').textContent = '$' + subtotal.toLocaleString();
    getElement('costDelivery').textContent = '$' + Math.round(delivery).toLocaleString();
    getElement('costContingency').textContent = '$' + Math.round(contingency).toLocaleString();
    getElement('costTotal').textContent = '$' + Math.round(total).toLocaleString();
    const analyticsCostEl = getElement('analyticsCostTotal');
    if (analyticsCostEl) analyticsCostEl.textContent = '$' + Math.round(total).toLocaleString();

    const content = getElement('costContent');
    const grouped = {};
    state.placedItems.forEach(i => {
      if (!grouped[i.type]) grouped[i.type] = { count: 0, ...i };
      grouped[i.type].count++;
    });

    if (Object.keys(grouped).length === 0) {
      content.innerHTML = `
        <div class="text-center py-12">
          <div class="w-14 h-14 mx-auto rounded-full flex items-center justify-center mb-3" style="background: var(--bg-2);">
            <i class="fa-solid fa-receipt text-xl" style="color: var(--oat-dark);"></i>
          </div>
          <div class="text-sm font-semibold mb-1">No items yet</div>
          <div class="text-[11px] leading-relaxed" style="color: var(--charcoal-3);">Place furniture in the canvas<br>to see cost breakdown.</div>
        </div>
      `;
      return;
    }

    content.innerHTML = '';
    Object.values(grouped).forEach(g => {
      const row = createElement('div');
      row.className = 'flex items-center gap-3 py-3 border-b';
      row.style.borderColor = 'var(--line-soft)';
      row.innerHTML = `
        <div class="w-10 h-10 rounded-lg flex items-center justify-center" style="background: var(--bg-2);">
          <i class="fa-solid ${ITEM_CATALOG[g.type].icon} text-sm"></i>
        </div>
        <div class="flex-1">
          <div class="text-[13px] font-semibold">${g.name}</div>
          <div class="text-[11px]" style="color: var(--charcoal-3);">$${g.price} × ${g.count}</div>
        </div>
        <div class="font-display font-bold">$${(g.price * g.count).toLocaleString()}</div>
      `;
      content.appendChild(row);
    });
  }

  return { renderDesignIntelligence, animateNumber, updatePlacedList, computeCostBreakdown, updateCostPanel };
}
