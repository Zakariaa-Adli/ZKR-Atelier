// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// P3-1: export subsystem extracted verbatim from app.js. Canvas, DOM, jsPDF,
// RAF, translations and app state are injected through ctx — no app.js import,
// no module-level DOM access and no new event listeners. Event bindings and
// canvas/modal element ownership stay in app.js; this module only owns the
// single export-sheet animation handle and the per-session reference code.
export function createExport(ctx) {
  const { getState, getTemplates, getCatalog, getElement, createElement,
    getCanvas, getContext, getJsPDFLib, openOverlayFocus, closeOverlayFocus,
    showToast, computeCostBreakdown, requestAnimationFrame: raf, cancelAnimationFrame: cancelRaf } = ctx;

  // Floor-scoped items for the layout sheet; falls back to the project-wide
  // list so callers that predate floors behave exactly as before.
  const floorItems = () => (ctx.getFloorItems ? ctx.getFloorItems() : getState().placedItems);
  // "Floor 2 of 3" (or just "Floor 1" for a single-floor project).
  const floorLabel = () => {
    const s = getState();
    const idx = Number.isInteger(s.activeFloor) ? s.activeFloor : 0;
    const count = Number.isInteger(s.floorCount) ? s.floorCount : 1;
    return count > 1 ? `Floor ${idx + 1} of ${count}` : 'Floor 1';
  };

  let exportAnimFrame = null; // single owner of the export-sheet animation; never the main render loop
  // One reference per session so the layout sheet and the report always carry the same REF.
  let _exportRef = null;
  function getExportRef() {
  const state = getState();
  const prefix = state.template.substring(0, 3).toUpperCase();
  if (!_exportRef || !_exportRef.startsWith(prefix + '-')) _exportRef = prefix + '-' + Math.floor(Math.random() * 9000 + 1000);
  return _exportRef;
}

function stopExportAnimation() {
  if (exportAnimFrame !== null) {
    cancelRaf(exportAnimFrame);
    exportAnimFrame = null;
  }
}

function openExportModal() {
  const modal = getElement('exportModal');
  modal.classList.add('open');
  getElement('exportRef').textContent = getExportRef();
  stopExportAnimation();
  runExportAnimation();
  openOverlayFocus(modal);
}

function closeExportModal() {
  getElement('exportModal').classList.remove('open');
  stopExportAnimation();
  closeOverlayFocus();
}

function runExportAnimation() {
  stopExportAnimation();
  getContext().clearRect(0, 0, 920, 560);

  const steps = [
    'Drawing floor plan',
    'Placing furniture',
    'Adding material schedule',
    'Checking fire compliance',
    'Finalizing layout sheet'
  ];
  const stepsEl = getElement('exportSteps');
  stepsEl.innerHTML = '';
  steps.forEach((s, i) => {
    const el = createElement('div');
    el.className = 'step-item';
    el.dataset.idx = i;
    el.innerHTML = `<div class="step-dot"><span class="text-[9px] font-mono">${i+1}</span></div><span>${s}</span>`;
    stepsEl.appendChild(el);
  });

  let progress = 0;
  let currentStep = -1;

  function animate() {
    progress = Math.min(1, progress + 0.012);
    drawExportSheet(progress);

    const stepIdx = Math.floor(progress * steps.length);
    if (stepIdx > currentStep && stepIdx < steps.length) {
      currentStep = stepIdx;
      const el = stepsEl.children[currentStep - 1];
      if (el) {
        el.classList.add('done');
        el.querySelector('.step-dot').innerHTML = '<i class="fa-solid fa-check text-[9px]"></i>';
      }
    }

    if (progress < 1) exportAnimFrame = raf(animate);
    else {
      exportAnimFrame = null;
      [...stepsEl.children].forEach(el => {
        el.classList.add('done');
        el.querySelector('.step-dot').innerHTML = '<i class="fa-solid fa-check text-[9px]"></i>';
      });
    }
  }
  animate();
}

function drawExportSheet(progress) {
  const state = getState();
  const ctx = getContext();
  const W = 920, H = 560;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#F5F1EA';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(31, 58, 95, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(31, 58, 95, 0.12)';
  for (let x = 0; x < W; x += 100) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 100) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

  ctx.fillStyle = '#2A2826';
  ctx.fillRect(0, 0, W, 36);
  ctx.fillStyle = '#F5F1EA';
  ctx.font = "bold 13px 'Manrope', sans-serif";
  ctx.fillText('ZKR ATELIER · LAYOUT SHEET', 18, 23);
  ctx.font = '11px JetBrains Mono, monospace';
  ctx.fillText(getTemplates()[state.template].label.toUpperCase() + ' · ' + floorLabel() + ' · ' + new Date().toLocaleDateString(), 200, 23);
  ctx.fillText('SHEET 01 / 04', W - 110, 23);

  const planX = 50, planY = 70, planW = 560, planH = 420;

  ctx.strokeStyle = '#2A2826';
  ctx.lineWidth = 3;
  ctx.strokeRect(planX, planY, planW, planH);

  ctx.fillStyle = '#F5F1EA';
  ctx.fillRect(planX + planW - 2, planY + planH * 0.7, 4, 60);
  ctx.strokeStyle = state.brandColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(planX + planW, planY + planH * 0.7 + 60, 30, Math.PI/2, Math.PI);
  ctx.stroke();

  ctx.fillStyle = '#F5F1EA';
  ctx.fillRect(planX + planW * 0.18, planY - 2, 130, 4);
  ctx.fillRect(planX + planW * 0.55, planY - 2, 110, 4);
  ctx.strokeStyle = '#1F3A5F';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(planX + planW * 0.18, planY); ctx.lineTo(planX + planW * 0.18 + 130, planY);
  ctx.moveTo(planX + planW * 0.55, planY); ctx.lineTo(planX + planW * 0.55 + 110, planY);
  ctx.stroke();

  ctx.strokeStyle = '#1F3A5F';
  ctx.fillStyle = '#1F3A5F';
  ctx.lineWidth = 1;
  ctx.font = '10px JetBrains Mono, monospace';
  ctx.beginPath();
  ctx.moveTo(planX, planY - 18); ctx.lineTo(planX + planW, planY - 18);
  ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const x = planX + (planW / 4) * i;
    ctx.beginPath(); ctx.moveTo(x, planY - 22); ctx.lineTo(x, planY - 14); ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.fillText('12.0 m', planX + planW/2, planY - 26);
  ctx.beginPath();
  ctx.moveTo(planX - 18, planY); ctx.lineTo(planX - 18, planY + planH);
  ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const y = planY + (planH / 4) * i;
    ctx.beginPath(); ctx.moveTo(planX - 22, y); ctx.lineTo(planX - 14, y); ctx.stroke();
  }
  ctx.save();
  ctx.translate(planX - 30, planY + planH/2);
  ctx.rotate(-Math.PI/2);
  ctx.fillText('10.0 m', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';

  const sheetItems = floorItems();
  const visibleCount = Math.floor(sheetItems.length * Math.min(1, progress * 1.5));
  sheetItems.slice(0, visibleCount).forEach(item => {
    const px = planX + ((item.position.x + 6) / 12) * planW;
    const py = planY + ((item.position.z + 5) / 10) * planH;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(item.rotation);

    const isSeat = getCatalog()[item.type].seats > 0;
    ctx.fillStyle = isSeat ? state.brandColor : '#2A2826';

    if (item.type === 'round_table' || item.type === 'oval_table') {
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#2A2826'; ctx.lineWidth = 1; ctx.stroke();
    } else if (item.type === 'rect_table' || item.type === 'desk' || item.type === 'bed') {
      ctx.fillRect(-18, -10, 36, 20);
      ctx.strokeStyle = '#2A2826'; ctx.lineWidth = 1; ctx.strokeRect(-18, -10, 36, 20);
    } else if (item.type === 'chair' || item.type === 'accent_chair' || item.type === 'armchair') {
      ctx.fillRect(-5, -5, 10, 10);
    } else if (item.type === 'stool') {
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI*2); ctx.fill();
    } else if (item.type === 'sofa') {
      ctx.fillRect(-20, -8, 40, 16);
    } else if (item.type === 'counter' || item.type === 'reception') {
      ctx.fillRect(-30, -8, 60, 16);
      ctx.fillStyle = state.brandColor;
      ctx.fillRect(-30, -8, 60, 2);
    } else if (item.type === 'shelf' || item.type === 'bookshelf') {
      ctx.fillRect(-10, -4, 20, 8);
      ctx.fillStyle = state.brandColor;
      ctx.fillRect(-10, -4, 20, 1);
    } else if (item.type === 'rack') {
      ctx.strokeStyle = '#2A2826'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -4, 20, 8);
      ctx.fillStyle = state.brandColor;
      ctx.fillRect(-8, -2, 4, 4); ctx.fillRect(-2, -2, 4, 4);
      ctx.fillRect(4, -2, 4, 4);
    } else if (item.type === 'plant' || item.type === 'out_planter') {
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI*2);
      ctx.fillStyle = '#4A6741'; ctx.fill();
    } else if (item.type === 'pendant') {
      ctx.strokeStyle = '#2A2826'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(0, 3);
      ctx.stroke();
      ctx.fillStyle = state.brandColor;
      ctx.beginPath(); ctx.arc(0, 3, 3, 0, Math.PI*2); ctx.fill();
    } else if (item.type === 'pedestal' || item.type === 'column') {
      ctx.strokeStyle = '#2A2826'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -6, 12, 12);
    } else if (item.type === 'partition') {
      ctx.strokeStyle = state.brandColor; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.stroke();
    } else if (item.type === 'rug') {
      ctx.strokeStyle = state.brandColor; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI*2); ctx.stroke();
    } else if (item.type === 'painting') {
      ctx.strokeStyle = '#2A2826'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -8, 12, 16);
    } else if (item.type === 'out_bench') {
      ctx.fillRect(-14, -4, 28, 8);
    } else if (item.type === 'out_table') {
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = state.brandColor; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  });

  if (progress > 0.55) {
    const alpha = Math.min(1, (progress - 0.55) * 2.5);
    ctx.globalAlpha = alpha;

    const infoX = 660, infoY = 70;

    ctx.strokeStyle = '#2A2826';
    ctx.lineWidth = 2;
    ctx.strokeRect(infoX, infoY, 230, 220);

    ctx.fillStyle = '#2A2826';
    ctx.fillRect(infoX, infoY, 230, 26);
    ctx.fillStyle = '#F5F1EA';
    ctx.font = "bold 11px 'Manrope', sans-serif";
    ctx.fillText('SCHEDULE', infoX + 12, infoY + 17);

    const seats = sheetItems.reduce((s,i) => s+i.seats, 0);
    const subtotal = sheetItems.reduce((s,i) => s+i.price, 0);
    const cost = computeCostBreakdown(subtotal);
    const totalWithFees = Math.round(cost.total);

    ctx.font = "11px 'Manrope', sans-serif";
    const rows = [
      ['Floor area', state.roomArea + ' m²'],
      ['Items', sheetItems.length + ''],
      ['Seats', seats + ''],
      ['Density', (seats/state.roomArea).toFixed(2) + ' /m²'],
      ['Fire egress', seats > state.maxCapacity ? 'OVER LIMIT' : 'OK'],
      ['Subtotal', '$' + subtotal.toLocaleString()],
      ['+ est. fees', '$' + Math.round(cost.delivery + cost.contingency).toLocaleString()],
      ['Total', '$' + totalWithFees.toLocaleString()],
    ];
    rows.forEach((r, i) => {
      const y = infoY + 48 + i * 20;
      ctx.fillStyle = '#6B6863';
      ctx.fillText(r[0], infoX + 12, y);
      ctx.fillStyle = '#2A2826';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(r[1], infoX + 218, y);
      ctx.font = "11px 'Manrope', sans-serif";
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = state.brandColor;
    ctx.fillRect(infoX, infoY + 240, 230, 50);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = "bold 11px 'Manrope', sans-serif";
    ctx.fillText('BRAND COLOR', infoX + 12, infoY + 258);
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.fillText(state.brandColor.toUpperCase(), infoX + 12, infoY + 278);

    if (progress > 0.85) {
      const stampAlpha = Math.min(1, (progress - 0.85) * 6);
      ctx.globalAlpha = alpha * stampAlpha;
      ctx.save();
      ctx.translate(infoX + 115, infoY + 360);
      ctx.rotate(-0.08);
      ctx.strokeStyle = seats > state.maxCapacity ? '#B0432E' : '#6B8E4E';
      ctx.lineWidth = 2;
      ctx.strokeRect(-70, -20, 140, 40);
      ctx.fillStyle = seats > state.maxCapacity ? '#B0432E' : '#6B8E4E';
      ctx.font = "bold 14px 'Manrope', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText(seats > state.maxCapacity ? 'REVIEW NEEDED' : 'COMPLIANT', 0, 5);
      ctx.restore();
      ctx.textAlign = 'left';
    }

    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = '#2A2826';
  ctx.fillStyle = '#2A2826';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(planX, planY + planH + 30);
  ctx.lineTo(planX + 100, planY + planH + 30);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(planX, planY + planH + 25); ctx.lineTo(planX, planY + planH + 35);
  ctx.moveTo(planX + 50, planY + planH + 28); ctx.lineTo(planX + 50, planY + planH + 32);
  ctx.moveTo(planX + 100, planY + planH + 25); ctx.lineTo(planX + 100, planY + planH + 35);
  ctx.stroke();
  ctx.font = '9px JetBrains Mono, monospace';
  ctx.fillText('0', planX - 3, planY + planH + 48);
  ctx.fillText('2 m', planX + 42, planY + planH + 48);
  ctx.fillText('4 m', planX + 92, planY + planH + 48);

  ctx.save();
  ctx.translate(planX + planW - 30, planY + 30);
  ctx.fillStyle = '#2A2826';
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(5, 5); ctx.lineTo(0, 0); ctx.lineTo(-5, 5); ctx.closePath();
  ctx.fill();
  ctx.font = "bold 9px 'Manrope', sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -18);
  ctx.textAlign = 'left';
  ctx.restore();

  ctx.fillStyle = '#6B6863';
  ctx.font = '9px JetBrains Mono, monospace';
  ctx.fillText('ZKR Atelier · Generated ' + new Date().toLocaleString(), 18, H - 12);
}

function getJsPDF() {
  const lib = getJsPDFLib();
  if (typeof lib !== 'function') {
    showToast('PDF library unavailable - try the HTML report', 'fa-triangle-exclamation');
    return null;
  }
  return lib;
}

function downloadLayoutPdf() {
  const state = getState();
  const JsPDF = getJsPDF();
  if (!JsPDF) return;
  const pdf = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const imgData = getCanvas().toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', 8, 8, 281, 193);
  pdf.setFontSize(8);
  pdf.setTextColor(120, 120, 120);
  pdf.text('ZKR Atelier · ' + new Date().toLocaleString(), 8, 205);
  pdf.save(`zkr-${state.template}-layout.pdf`);
  showToast('PDF downloaded successfully', 'fa-circle-check');
  closeExportModal();
}

function downloadQuotePdf() {
  const state = getState();
  if (state.placedItems.length === 0) {
    showToast('Add furniture before exporting a quote', 'fa-triangle-exclamation');
    return;
  }
  const JsPDF = getJsPDF();
  if (!JsPDF) return;
  const pdf = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const subtotal = state.placedItems.reduce((s,i) => s+i.price, 0);
  const total = Math.round(computeCostBreakdown(subtotal).total);

  pdf.setFillColor(245, 241, 234);
  pdf.rect(0, 0, 210, 297, 'F');

  pdf.setTextColor(40, 40, 40);
  pdf.setFontSize(22); pdf.setFont('helvetica', 'bold');
  pdf.text('Cost Estimate', 20, 30);
  pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(100, 100, 100);
  pdf.text(getTemplates()[state.template].label.toUpperCase() + ' template · ' + new Date().toLocaleDateString(), 20, 38);

  pdf.setFontSize(11); pdf.setTextColor(40, 40, 40);
  let y = 55;
  pdf.setFont('helvetica', 'bold');
  pdf.text('ITEM', 20, y); pdf.text('QTY', 110, y); pdf.text('PRICE', 130, y); pdf.text('TOTAL', 170, y);
  pdf.setDrawColor(200, 200, 200); pdf.line(20, y + 2, 190, y + 2);
  y += 10;
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10);

  const grouped = {};
  state.placedItems.forEach(i => {
    if (!grouped[i.type]) grouped[i.type] = { count: 0, ...i };
    grouped[i.type].count++;
  });
  Object.values(grouped).forEach(g => {
    pdf.text(g.name, 20, y);
    pdf.text(g.count + '', 115, y);
    pdf.text('$' + g.price, 130, y);
    pdf.text('$' + (g.price * g.count).toLocaleString(), 170, y);
    y += 7;
    if (y > 270) { pdf.addPage(); y = 20; }
  });

  y += 10;
  pdf.line(20, y, 190, y); y += 10;
  pdf.setFontSize(13); pdf.setFont('helvetica', 'bold');
  pdf.text('Total: $' + total.toLocaleString(), 130, y);

  pdf.save(`zkr-${state.template}-quote.pdf`);
  showToast('Quote PDF downloaded', 'fa-circle-check');
}

  return { getExportRef, stopExportAnimation, openExportModal, closeExportModal,
    runExportAnimation, drawExportSheet, getJsPDF, downloadLayoutPdf, downloadQuotePdf };
}
