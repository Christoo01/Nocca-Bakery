import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(msg, type = 'ok') {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast ' + type;
  t.innerHTML = icon(type === 'err' ? 'alert' : 'check', 18) + `<span>${esc(msg)}</span>`;
  box.append(t); setTimeout(() => t.remove(), type === 'err' ? 6000 : 3500);
}

// Modal: render(bodyEl) mengisi isi; onSubmit(form) → true/undefined untuk menutup
export function modal({ title, body, submitLabel = 'Simpan', wide = false, onSubmit, onMount, cancelLabel = 'Batal', danger = false }) {
  const ov = document.createElement('div'); ov.className = 'overlay';
  ov.innerHTML = `<form class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt" novalidate>
    <div class="modal-head"><h3 id="mt">${esc(title)}</h3><button type="button" class="btn btn-ghost btn-icon" data-close aria-label="Tutup">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>
    <div class="modal-foot"><button type="button" class="btn" data-close>${esc(cancelLabel)}</button>${onSubmit ? `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitLabel)}</button>` : ''}</div></form>`;
  const prevFocus = document.activeElement;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); prevFocus?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
  $$('[data-close]', ov).forEach((b) => b.addEventListener('click', close));
  const form = $('form', ov);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]'); if (btn?.disabled) return;
    if (btn) btn.disabled = true;
    try { if ((await onSubmit(form)) !== false) close(); } catch (err) { toast(err.message, 'err'); } finally { if (btn) btn.disabled = false; }
  });
  document.body.append(ov);
  onMount?.(form, close);
  (form.querySelector('input:not([type=hidden]),select,textarea') || form.querySelector('[type=submit]'))?.focus();
  return { el: form, close };
}

export const badge = (text, cls = 'b-gray') => `<span class="badge ${cls}">${esc(text)}</span>`;
export const kloterBadge = (k) => `<span class="badge kloter ${k === 2 ? 'b-blue' : 'b-caramel'}" title="Kloter ${k}">K${k}</span>`;
export const empty = (msg) => `<div class="empty">${esc(msg)}</div>`;
export const field = (label, input, help = '') => `<div class="field"><label>${esc(label)}</label>${input}${help ? `<span class="help">${help}</span>` : ''}</div>`;
export const options = (list, sel, valKey, labelFn) => list.map((x) => `<option value="${esc(x[valKey])}" ${x[valKey] === sel ? 'selected' : ''}>${esc(labelFn(x))}</option>`).join('');
export const formData = (form) => Object.fromEntries(new FormData(form).entries());

// ---------- Grafik SVG ----------
let tipEl;
function tip(e, html) {
  tipEl ||= Object.assign(document.createElement('div'), { className: 'chart-tip' });
  if (!html) { tipEl.remove(); return; }
  document.body.append(tipEl); tipEl.innerHTML = html;
  const x = Math.min(e.clientX + 14, innerWidth - tipEl.offsetWidth - 8); tipEl.style.left = x + 'px'; tipEl.style.top = (e.clientY - tipEl.offsetHeight - 12) + 'px';
}
export function bindTips(root) {
  $$('[data-tip]', root).forEach((el) => {
    el.addEventListener('mousemove', (e) => tip(e, el.dataset.tip));
    el.addEventListener('mouseleave', (e) => tip(e, null));
  });
}
const niceMax = (v) => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };

// bar berkelompok + garis opsional (sumbu kanan %)
export function barChart({ data, series, fmt, line, fmtLine = (v) => v.toFixed(0) + '%', height = 260, labelEvery = 1 }) {
  const W = 760, H = height, pl = 56, pr = line ? 44 : 12, pt = 14, pb = 30;
  const iw = W - pl - pr, ih = H - pt - pb;
  const max = niceMax(Math.max(...data.flatMap((d) => series.map((s) => d[s.key]))));
  const gw = iw / data.length, bw = Math.min(22, (gw * 0.72) / series.length);
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = pt + ih - (ih * i) / 4; g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${fmt(max * i / 4)}</text>`; }
  data.forEach((d, i) => {
    const x0 = pl + gw * i + (gw - bw * series.length - 2 * (series.length - 1)) / 2;
    series.forEach((s, j) => {
      const h = (d[s.key] / max) * ih; const x = x0 + j * (bw + 2);
      g += `<rect x="${x}" y="${pt + ih - h}" width="${bw}" height="${Math.max(h, 0)}" rx="3" fill="${s.color}" data-tip="${esc(`<b>${d.label}</b><br>${s.name}: ${fmt(d[s.key], true)}`)}"/>`;
    });
    if (i % labelEvery === 0) g += `<text x="${pl + gw * i + gw / 2}" y="${H - 10}" text-anchor="middle">${esc(d.label)}</text>`;
  });
  if (line) {
    const lmax = niceMax(Math.max(...data.map((d) => d[line.key]), 1));
    const pts = data.map((d, i) => [pl + gw * i + gw / 2, pt + ih - (Math.max(d[line.key], 0) / lmax) * ih]);
    g += `<polyline fill="none" stroke="${line.color}" stroke-width="2.2" points="${pts.map((p) => p.join(',')).join(' ')}"/>`;
    pts.forEach((p, i) => (g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#fff" stroke="${line.color}" stroke-width="2" data-tip="${esc(`<b>${data[i].label}</b><br>${line.name}: ${fmtLine(data[i][line.key])}`)}"/>`));
    for (let i = 0; i <= 4; i++) { const y = pt + ih - (ih * i) / 4; g += `<text x="${W - pr + 6}" y="${y + 4}">${fmtLine(lmax * i / 4)}</text>`; }
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik">${g}</svg>`;
}

export function lineChart({ seriesList, fmt, height = 240, xLabels, markX }) {
  const W = 760, H = height, pl = 60, pr = 16, pt = 14, pb = 30, iw = W - pl - pr, ih = H - pt - pb;
  const all = seriesList.flatMap((s) => s.points.map((p) => p.y));
  const minV = Math.min(...all), maxV = Math.max(...all);
  const lo = Math.max(0, minV - (maxV - minV) * 0.25), hi = maxV + (maxV - minV) * 0.15 || maxV * 1.1 || 1;
  const xs = [...new Set(seriesList.flatMap((s) => s.points.map((p) => p.x)))].sort();
  const X = (x) => pl + (xs.length > 1 ? (xs.indexOf(x) / (xs.length - 1)) * iw : iw / 2);
  const Y = (y) => pt + ih - ((y - lo) / (hi - lo)) * ih;
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; const y = Y(v); g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${fmt(v)}</text>`; }
  if (markX) { const [a, b] = markX; const xa = X(a), xb = X(b); g += `<rect x="${xa}" y="${pt}" width="${Math.max(xb - xa, 4)}" height="${ih}" fill="#C8894B" opacity=".12"/>`; }
  const step = Math.ceil(xs.length / 8);
  xs.forEach((x, i) => { if (i % step === 0 || i === xs.length - 1) g += `<text x="${X(x)}" y="${H - 10}" text-anchor="middle">${esc(xLabels ? xLabels(x) : x)}</text>`; });
  for (const s of seriesList) {
    const pts = s.points.map((p) => [X(p.x), Y(p.y), p]);
    g += `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" points="${pts.map((p) => p[0] + ',' + p[1]).join(' ')}"/>`;
    pts.forEach(([x, y, p]) => (g += `<circle cx="${x}" cy="${y}" r="3.2" fill="#fff" stroke="${s.color}" stroke-width="2" data-tip="${esc(`<b>${xLabels ? xLabels(p.x) : p.x}</b><br>${s.name}: ${fmt(p.y, true)}`)}"/>`));
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik garis">${g}</svg>`;
}

export function hbar(rows, fmt, color = '#C8894B') { // daftar bar horizontal (top produk)
  const max = Math.max(...rows.map((r) => r.value), 1);
  return `<div class="stack">${rows.map((r) => `<div><div class="row small"><b>${esc(r.label)}</b><span class="right num">${fmt(r.value)}</span></div>
    <div class="progress" style="height:8px;margin-top:5px"><span style="width:${(r.value / max) * 100}%;background:${color}"></span></div>${r.sub ? `<div class="small muted" style="margin-top:3px">${r.sub}</div>` : ''}</div>`).join('')}</div>`;
}

export const legend = (items) => `<div class="legend">${items.map(([c, n]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`;

// ---------- Dropdown dengan pencarian ----------
// <select data-search> otomatis tampil sebagai dropdown yang bisa dicari.
// Select aslinya tetap ada (tersembunyi), jadi FormData & event change tetap jalan seperti biasa.
let ssOpen = null;
function closeSS(focusBtn = false) {
  if (!ssOpen) return; const { panel, btn, off } = ssOpen; ssOpen = null;
  panel.remove(); off(); btn.setAttribute('aria-expanded', 'false'); if (focusBtn) btn.focus();
}
export function enhanceSelect(sel) {
  if (sel.dataset.ssDone) return; sel.dataset.ssDone = '1';
  const btn = document.createElement('button'); btn.type = 'button';
  btn.className = sel.className + ' ss-btn'; btn.style.cssText = sel.style.cssText;
  btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', sel.getAttribute('aria-label') || 'Pilih');
  const sync = () => { const o = sel.selectedOptions[0]; btn.innerHTML = `<span class="ss-val">${esc(o ? o.textContent : '')}</span>${icon('down', 14)}`; btn.classList.toggle('ss-empty', !sel.value); };
  sel.hidden = true; sel.tabIndex = -1; sel.after(btn); sync();
  sel.addEventListener('change', sync);
  btn.addEventListener('click', () => (ssOpen?.btn === btn ? closeSS() : open()));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(e.key); }
  });
  function open(awal = '') {
    closeSS(); sync();
    const panel = document.createElement('div'); panel.className = 'ss-panel';
    panel.innerHTML = `<div class="ss-search">${icon('search', 15)}<input type="text" placeholder="Ketik untuk mencari…" aria-label="Cari pilihan" autocomplete="off"></div><div class="ss-list" role="listbox"></div>`;
    const inp = $('input', panel); const list = $('.ss-list', panel);
    let items = []; let act = 0;
    const paint = () => $$('.ss-opt', list).forEach((el, i) => { el.classList.toggle('act', i === act); if (i === act) el.scrollIntoView({ block: 'nearest' }); });
    const render = () => {
      const q = inp.value.trim().toLowerCase();
      items = [...sel.options].filter((o) => (q ? o.value !== '' && o.textContent.toLowerCase().includes(q) : true));
      act = Math.max(0, items.findIndex((o) => o.value === sel.value && (q === '' || o.value !== '')));
      list.innerHTML = items.length ? items.map((o, i) => `<div class="ss-opt ${o.value === '' ? 'ss-ph' : ''} ${o.value === sel.value ? 'sel' : ''}" role="option" data-i="${i}" aria-selected="${o.value === sel.value}">${esc(o.textContent)}</div>`).join('') : '<div class="ss-none">Tidak ditemukan</div>';
      paint();
    };
    const pick = (o) => { if (!o) return; const ubah = sel.value !== o.value; sel.value = o.value; sync(); closeSS(true); if (ubah) sel.dispatchEvent(new Event('change', { bubbles: true })); };
    list.addEventListener('mousedown', (e) => { const el = e.target.closest('.ss-opt'); if (el) { e.preventDefault(); pick(items[+el.dataset.i]); } });
    inp.addEventListener('input', render);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); act = Math.min(items.length - 1, act + 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); act = Math.max(0, act - 1); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(items[act]); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.stopPropagation(); if (e.key === 'Escape') e.preventDefault(); closeSS(e.key === 'Escape'); }
    });
    document.body.append(panel);
    const r = btn.getBoundingClientRect(); const w = Math.max(r.width, 240);
    panel.style.width = w + 'px'; panel.style.left = Math.min(r.left, innerWidth - w - 8) + 'px';
    if (innerHeight - r.bottom < 300 && r.top > innerHeight - r.bottom) panel.style.bottom = (innerHeight - r.top + 4) + 'px'; else panel.style.top = (r.bottom + 4) + 'px';
    const outside = (e) => { if (!panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closeSS(); };
    const onScroll = (e) => { if (!panel.contains(e.target)) closeSS(); };
    document.addEventListener('mousedown', outside, true); window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', closeSS);
    const off = () => { document.removeEventListener('mousedown', outside, true); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', closeSS); };
    ssOpen = { panel, btn, off }; btn.setAttribute('aria-expanded', 'true');
    inp.value = awal; render(); inp.focus();
  }
}
new MutationObserver(() => {
  if (ssOpen && !ssOpen.btn.isConnected) closeSS();
  $$('select[data-search]:not([data-ss-done])').forEach(enhanceSelect);
}).observe(document.documentElement, { childList: true, subtree: true });
