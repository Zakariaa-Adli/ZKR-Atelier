import test from 'node:test';
import assert from 'node:assert/strict';
import { createExport } from '../../js/export.js';

function makeEl(id = '') {
  const classes = new Set();
  return {
    id, textContent: '', innerHTML: '', dataset: {}, children: [], style: {}, handlers: {},
    classList: {
      add: (c) => classes.add(c), remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    classes,
    appendChild(el) { this.children.push(el); },
    querySelector() { return { innerHTML: '' }; },
    addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); },
  };
}

function makeCtxStub() {
  const calls = [];
  const target = {
    fillStyle: '', strokeStyle: '', font: '', lineWidth: 1, globalAlpha: 1, textAlign: '',
  };
  for (const name of ['clearRect', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fillText', 'strokeRect', 'arc', 'fill', 'save', 'restore', 'translate', 'rotate', 'closePath']) {
    target[name] = (...args) => calls.push({ name, args });
  }
  return { ctx: target, calls };
}

function makeExport(items = []) {
  const elements = new Map();
  const canvasCalls = [];
  const { ctx, calls } = makeCtxStub();
  const state = {
    template: 'cafe', brandColor: '#C85A32', roomArea: 120, maxCapacity: 2, placedItems: items,
  };
  const templates = { cafe: { label: 'Café House' } };
  const catalog = { chair: { seats: 1, icon: 'fa-chair' }, table: { seats: 0, icon: 'fa-table' } };
  const frames = new Map();
  const cancelled = [];
  const toasts = [];
  const focus = { open: 0, close: 0 };
  let jsPdfLib = null;
  const pdfs = [];
  class FakePdf {
    constructor(opts) { this.opts = opts; this.calls = []; pdfs.push(this); }
    addImage(...a) { this.calls.push(['addImage', ...a]); }
    setFontSize(...a) { this.calls.push(['setFontSize', ...a]); }
    setTextColor(...a) { this.calls.push(['setTextColor', ...a]); }
    setFillColor(...a) { this.calls.push(['setFillColor', ...a]); }
    setDrawColor(...a) { this.calls.push(['setDrawColor', ...a]); }
    setFont(...a) { this.calls.push(['setFont', ...a]); }
    rect(...a) { this.calls.push(['rect', ...a]); }
    line(...a) { this.calls.push(['line', ...a]); }
    addPage() { this.calls.push(['addPage']); }
    text(...a) { this.calls.push(['text', ...a]); }
    save(name) { this.calls.push(['save', name]); }
  }
  const tool = createExport({
    getState: () => state,
    getTemplates: () => templates,
    getCatalog: () => catalog,
    getElement: (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement: (tag) => makeEl(tag),
    getCanvas: () => ({ toDataURL: (type) => { canvasCalls.push(type); return 'data:image/png;base64,AA'; } }),
    getContext: () => ctx,
    getJsPDFLib: () => jsPdfLib,
    openOverlayFocus: () => { focus.open++; },
    closeOverlayFocus: () => { focus.close++; },
    showToast: (message, icon) => toasts.push({ message, icon }),
    computeCostBreakdown: (subtotal) => ({ subtotal, delivery: subtotal * 0.12, contingency: subtotal * 0.08, total: subtotal * 1.2 }),
    requestAnimationFrame: (cb) => { const id = Symbol('raf'); frames.set(id, cb); return id; },
    cancelAnimationFrame: (id) => { cancelled.push(id); frames.delete(id); },
  });
  return {
    tool, state, elements, ctx, calls, canvasCalls, frames, cancelled, toasts, focus, pdfs,
    el: (id) => {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    setJsPdf: (v) => { jsPdfLib = v || null; },
    FakePdf,
    flush(n = 1) {
      for (let i = 0; i < n; i++) {
        const pending = [...frames.entries()];
        frames.clear();
        pending.forEach(([, cb]) => cb());
      }
    },
  };
}

const item = (id, type, name, price = 95, seats = 1) => ({
  id, type, name, price, seats, rotation: 0, position: { x: 0, z: 0 },
});

test('createExport exposes the full export API with injected dependencies only', () => {
  const h = makeExport();
  assert.deepEqual(Object.keys(h.tool).sort(), [
    'closeExportModal', 'downloadLayoutPdf', 'downloadQuotePdf', 'drawExportSheet',
    'getExportRef', 'getJsPDF', 'openExportModal', 'runExportAnimation', 'stopExportAnimation',
  ].sort());
  assert.equal(typeof h.ctx.clearRect, 'function');
});

test('export reference is stable per template prefix and regenerates when template changes', () => {
  const h = makeExport();
  const ref = h.tool.getExportRef();
  assert.match(ref, /^CAF-\d{4}$/);
  assert.equal(h.tool.getExportRef(), ref);
  h.state.template = 'bakery';
  assert.match(h.tool.getExportRef(), /^BAK-\d{4}$/);
});

test('opening and closing the export modal owns exactly one animation frame', () => {
  const h = makeExport();
  h.tool.openExportModal();
  assert.equal(h.el('exportModal').classList.contains('open'), true);
  assert.equal(h.el('exportRef').textContent, h.tool.getExportRef());
  assert.equal(h.frames.size, 1);
  assert.equal(h.focus.open, 1);
  h.tool.openExportModal();
  assert.equal(h.frames.size, 1, 'reopening must not create a second loop');
  h.tool.closeExportModal();
  assert.equal(h.el('exportModal').classList.contains('open'), false);
  assert.equal(h.frames.size, 0);
  assert.ok(h.cancelled.length >= 2);
  assert.equal(h.focus.close, 1);
});

test('export animation completes, marks every step done and clears its RAF handle', () => {
  const h = makeExport([item('a', 'chair', 'Chair')]);
  h.tool.runExportAnimation();
  const steps = h.el('exportSteps');
  assert.equal(steps.children.length, 5);
  h.flush(200);
  assert.equal(h.frames.size, 0);
  assert.ok(steps.children.every(el => el.classList.contains('done')));
  assert.ok(h.calls.some(c => c.name === 'clearRect' && c.args[2] === 920 && c.args[3] === 560));
  assert.ok(h.calls.some(c => c.name === 'fillText' && String(c.args[0]).includes('CAFÉ HOUSE')));
  const before = h.cancelled.length;
  h.tool.stopExportAnimation();
  assert.equal(h.cancelled.length, before, 'stop after completion must not cancel anything');
});

test('drawExportSheet handles empty and furnished plans without a canvas error', () => {
  const empty = makeExport([]);
  empty.tool.drawExportSheet(0);
  empty.tool.drawExportSheet(1);
  assert.ok(empty.calls.filter(c => c.name === 'clearRect').length >= 2);
  const furnished = makeExport([item('a', 'chair', 'Chair'), item('b', 'table', 'Table', 480, 0)]);
  furnished.tool.drawExportSheet(1);
  assert.ok(furnished.calls.some(c => c.name === 'fillText' && String(c.args[0]).includes('SCHEDULE')));
});

test('layout PDF delegates to the injected jsPDF accessor and closes the modal', () => {
  const h = makeExport([item('a', 'chair', 'Chair')]);
  h.tool.downloadLayoutPdf();
  assert.match(h.toasts[0].message, /PDF library unavailable/);
  assert.equal(h.canvasCalls.length, 0);

  h.setJsPdf('not-a-function');
  h.tool.downloadLayoutPdf();
  assert.equal(h.canvasCalls.length, 0, 'malformed jsPDF must be ignored');

  h.setJsPdf(h.FakePdf);
  h.tool.downloadLayoutPdf();
  assert.equal(h.canvasCalls[0], 'image/png');
  assert.equal(h.pdfs[0].opts.orientation, 'landscape');
  assert.ok(h.pdfs[0].calls.some(c => c[0] === 'addImage' && c[1] === 'data:image/png;base64,AA' && c[2] === 'PNG' && c[5] === 281 && c[6] === 193));
  assert.ok(h.pdfs[0].calls.some(c => c[0] === 'save' && c[1] === 'zkr-cafe-layout.pdf'));
  assert.match(h.toasts.at(-1).message, /PDF downloaded successfully/);
  assert.equal(h.el('exportModal').classList.contains('open'), false);
});

test('quote PDF rejects an empty plan and renders grouped totals for a furnished plan', () => {
  const h = makeExport([]);
  h.setJsPdf(h.FakePdf);
  h.tool.downloadQuotePdf();
  assert.equal(h.pdfs.length, 0);
  assert.match(h.toasts[0].message, /Add furniture before exporting/);

  const filled = makeExport([item('a', 'chair', 'Chair'), item('b', 'chair', 'Chair'), item('c', 'table', 'Table', 480, 0)]);
  filled.setJsPdf(filled.FakePdf);
  filled.tool.downloadQuotePdf();
  assert.equal(filled.pdfs.length, 1);
  assert.equal(filled.pdfs[0].opts.orientation, 'portrait');
  assert.ok(filled.pdfs[0].calls.some(c => c[0] === 'text' && c[1] === 'Chair'));
  assert.ok(filled.pdfs[0].calls.some(c => c[0] === 'text' && c[1] === '2'));
  assert.ok(filled.pdfs[0].calls.some(c => c[0] === 'text' && String(c[1]).includes('Total: $804')));
  assert.ok(filled.pdfs[0].calls.some(c => c[0] === 'save' && c[1] === 'zkr-cafe-quote.pdf'));
  assert.match(filled.toasts.at(-1).message, /Quote PDF downloaded/);
});

test('getJsPDF reports missing or malformed libraries without throwing', () => {
  const h = makeExport();
  assert.equal(h.tool.getJsPDF(), null);
  assert.match(h.toasts[0].message, /PDF library unavailable/);
  h.setJsPdf(h.FakePdf);
  assert.equal(h.tool.getJsPDF(), h.FakePdf);
});
