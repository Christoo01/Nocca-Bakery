import * as st from './store.js';
import { icon } from './icons.js';
import { esc, $, $$, toast, modal, badge, kloterBadge, empty, field, options, formData, barChart, lineChart, hbar, legend, bindTips } from './ui.js';

const D = () => st.db;
export const S = { // state UI per halaman
  dashKloter: 0, psView: 'tabel', psStatus: '', psKanal: '', psRange: 'aktif', psQ: '',
  prodTanggal: null, belanjaTab: 'nota', stokQ: '', supBahan: null, katalogTab: 'produk', hppProduk: null,
  lapTab: 'ringkasan', lapPeriode: '90', evId: null, evGrowth: null, masterTab: 'MsUser', prefillBelanja: null,
};
const go = (h) => (location.hash = h);
const userId = () => st.currentUser?.UserID;
async function hydrateNota(root) { // foto nota di bucket privat -> signed URL
  const imgs = $$('[data-nota-img]', root); if (!imgs.length) return;
  const urls = await st.notaUrls(imgs.map((i) => i.dataset.notaImg));
  imgs.forEach((i) => { const u = urls[i.dataset.notaImg]; if (u) i.src = u; });
}
const T = () => st.todayStr();
const kanalBadge = (k) => (k === 'titip_jual' ? badge('Titip Jual', 'b-brown') : badge('Online', 'b-blue'));
const statusBadge = (s) => badge(st.STATUS_LABEL[s], st.STATUS_CLS[s]);
const expBadge = (hari) => (hari < 0 ? badge('Expired ' + -hari + ' hr lalu', 'b-red') : hari === 0 ? badge('Expired hari ini', 'b-red') : badge(hari + ' hari lagi', hari <= 1 ? 'b-orange' : 'b-caramel'));
const marginBadge = (pct) => badge(st.fmtPct(pct), pct < D().meta.settings.marginDanger ? 'b-red' : pct < D().meta.settings.marginWarn ? 'b-orange' : 'b-green');
const card = (title, ic, body, { actions = '', hint = '', flush = false, id = '' } = {}) =>
  `<section class="card" ${id ? `id="${id}"` : ''}><div class="card-head"><h2>${icon(ic, 18)}${esc(title)}</h2>${hint ? `<span class="hint">${hint}</span>` : ''}<span class="spacer"></span>${actions}</div><div class="card-body ${flush ? 'flush' : ''}">${body}</div></section>`;
const kpi = (label, ic, value, foot = '', cls = '') => `<div class="kpi"><div class="kpi-label"><span class="kpi-icon ${cls}">${icon(ic, 16)}</span>${label}</div><div class="kpi-value">${value}</div><div class="kpi-foot">${foot}</div></div>`;
const delta = (now, prev) => { if (!prev) return '<span class="muted">tanpa pembanding</span>'; const p = (now - prev) / prev * 100; return `<span class="${p >= 0 ? 'delta-up' : 'delta-down'}">${icon(p >= 0 ? 'up' : 'down', 14)} ${st.fmtPct(Math.abs(p))}</span>`; };
// nomor WA → link wa.me yang langsung membuka chat WhatsApp
const waHtml = (no) => { const u = st.waLink(no); return u ? `<a href="${u}" target="_blank" rel="noopener" class="wa" title="Chat WhatsApp ${esc(no)}">${icon('phone', 14)}${esc(no)}</a>` : `<span class="muted">${esc(no || '–')}</span>`; };
const mapsHtml = (lok, short = false) => { const u = st.mapsLink(lok); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener" class="maps" data-stop title="Buka di Google Maps">${icon('pin', 14)}${short ? 'Maps' : esc(lok)}</a>` : `<span class="muted">–</span>`; };
const itemsText = (pid) => st.detailPesanan(pid).map((d) => `${esc(st.produk(d.ProdukID).ProdukNama)} × ${d.QtyPesanAtauTitip}`).join(', ');
const kloterSet = (pid) => [...new Set(st.detailPesanan(pid).map((d) => d.RencanaKloter || 1))].sort();

// ============================== DASHBOARD ==============================
export function dashboard() {
  const t = T(); const rk = st.rekapProduksi(t);
  const hariIni = D().PesananHeader.filter((h) => h.TanggalKirimAmbil === t);
  const pcsHariIni = hariIni.reduce((s, h) => s + st.detailPesanan(h.PesananID).reduce((a, d) => a + d.QtyPesanAtauTitip, 0), 0);
  const kl = [1, 2].map((k) => { const g = rk.filter((x) => x.kloter === k); const target = g.reduce((s, x) => s + x.pcs, 0); const done = g.filter((x) => x.sudah).reduce((s, x) => s + x.pcs, 0); return { k, target, done }; });
  const belanja = st.daftarBelanja(t);
  const expB = st.bahanMendekatiExpired(t); const expT = st.titipMendekatiExpired(t, 1);
  const awalBulan = t.slice(0, 8) + '01'; const hariKe = st.diffDays(t, awalBulan);
  const bl = new Date(t + 'T00:00:00'); bl.setMonth(bl.getMonth() - 1); const awalLalu = st.iso(bl).slice(0, 8) + '01';
  const omzet = st.ringkasan(awalBulan, t).omzet; const omzetLalu = st.ringkasan(awalLalu, st.addDays(awalLalu, hariKe)).omzet;
  const rows = hariIni.filter((h) => !S.dashKloter || kloterSet(h.PesananID).includes(S.dashKloter)).sort((a, b) => kloterSet(a.PesananID)[0] - kloterSet(b.PesananID)[0]);

  const days = []; for (let i = 13; i >= 0; i--) { const d = st.addDays(t, -i); const r = st.ringkasan(d, d); days.push({ label: new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), omzet: r.omzet }); }

  const body = `
  <div class="kpis-wrap"><div class="kpis">
    ${kpi('Pesanan hari ini', 'clipboard', `${hariIni.length}<small>pesanan</small>`, `${st.fmtN(pcsHariIni)} pcs dikirim/diambil`)}
    ${kl.map(({ k, target, done }) => kpi(`Kloter ${k}`, 'flame', `${st.fmtN(done)}<small>/ ${st.fmtN(target)} pcs</small>`,
      target ? `<div class="progress ${done >= target ? 'ok' : ''}" style="flex:1"><span style="width:${target ? (done / target) * 100 : 0}%"></span></div>` : 'tidak ada jadwal', k === 2 ? 'blue' : '')).join('')}
    ${kpi('Bahan perlu dibeli', 'cart', `${belanja.length}<small>bahan</small>`, belanja.filter((b) => b.alasan === 'pesanan').length + ' kurang untuk pesanan', belanja.length ? 'warn' : 'ok')}
    ${kpi('Akan expired', 'alert', `${expB.length + expT.length}<small>batch</small>`, `${expB.length} bahan · ${expT.length} roti titip`, expB.length + expT.length ? 'danger' : 'ok')}
    ${kpi('Omzet bulan ini', 'coins', st.fmtRpK(omzet), `${delta(omzet, omzetLalu)} vs periode sama bulan lalu`, 'ok')}
  </div></div>

  <div class="grid grid-main">
    ${card('Jadwal pesanan hari ini', 'calendar', rows.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Kloter</th><th>Pelanggan / mitra</th><th>Produk</th><th class="num">Nilai</th><th>Status</th></tr></thead>
      <tbody>${rows.map((h) => `<tr class="clickable" data-open="${h.PesananID}">
        <td><div class="pill-row">${kloterSet(h.PesananID).map(kloterBadge).join('')}</div></td>
        <td><b>${esc(st.pihak(h.PihakID).PihakNama)}</b><span class="sub">${kanalBadge(h.JenisKanal)} <span class="mono">${h.PesananID}</span></span></td>
        <td class="small">${itemsText(h.PesananID)}</td>
        <td class="num">${st.fmtRp(st.nilaiPesanan(h.PesananID))}</td><td>${statusBadge(h.StatusPesanan)}</td></tr>`).join('')}</tbody></table></div>` : empty('Tidak ada pesanan untuk filter ini.'),
      { flush: true, hint: st.fmtHari(t), actions: `<div class="seg" role="group" aria-label="Filter kloter">${[[0, 'Semua'], [1, 'K1'], [2, 'K2']].map(([v, l]) => `<button type="button" data-kl="${v}" class="${S.dashKloter === v ? 'on' : ''}">${l}</button>`).join('')}</div><button class="btn btn-sm btn-primary" data-go="#/produksi">${icon('chef', 16)}Ke produksi</button>` })}

    ${card('Peringatan expired', 'alert', (expB.length || expT.length) ? `<div class="list">
      ${expT.map(({ h, d, bp, sisaHari }) => `<div class="list-item"><span class="dot" style="background:${sisaHari <= 0 ? 'var(--danger)' : 'var(--warning)'}"></span><div class="grow"><b>${esc(st.produk(d.ProdukID).ProdukNama)} × ${d.QtyPesanAtauTitip}</b><div class="small muted">Titip di ${esc(st.pihak(h.PihakID).PihakNama)} · batch ${bp.BatchProdukID}</div></div>${expBadge(sisaHari)}<button class="btn btn-sm" data-open="${h.PesananID}">Retur</button></div>`).join('')}
      ${expB.map(({ b, sisaHari }) => `<div class="list-item"><span class="dot" style="background:${sisaHari < 0 ? 'var(--danger)' : 'var(--warning)'}"></span><div class="grow"><b>${esc(st.bahan(b.BahanID).BahanNama)}</b><div class="small muted">${b.BatchBahanID} · sisa ${st.fmtG(b.QtySisaGram)}</div></div>${expBadge(sisaHari)}${sisaHari < 0 ? `<button class="btn btn-sm btn-danger" data-buang="${b.BatchBahanID}">Buang</button>` : ''}</div>`).join('')}
    </div>` : empty('Tidak ada batch yang mendekati expired.'), { flush: true, hint: `bahan ≤ ${D().meta.settings.ambangExpiredHari} hari · roti titip ≤ 1 hari` })}
  </div>

  <div class="grid grid-main">
    ${card('Daftar belanja bahan yang kurang', 'cart', belanja.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Bahan</th><th class="num">Butuh (hari ini + besok)</th><th class="num">Stok tersedia</th><th class="num">Perlu beli</th><th>Supplier termurah</th><th class="num">Estimasi biaya</th></tr></thead>
      <tbody>${belanja.map((x) => `<tr><td><b>${esc(x.b.BahanNama)}</b><span class="sub">${x.alasan === 'pesanan' ? badge('Kurang untuk pesanan', 'b-red') : badge('Di bawah stok minimum', 'b-orange')}</span></td>
        <td class="num">${st.fmtG(x.butuh)}</td><td class="num">${st.fmtG(x.stok)}</td><td class="num"><b>${st.fmtG(x.kurang)}</b></td>
        <td>${x.best ? `${esc(st.supplier(x.best.SupplierID).SupplierNama)}<span class="sub">${st.fmtRpG(x.best.harga)}/g</span>` : '–'}</td><td class="num">${st.fmtRp(x.estimasi)}</td></tr>`).join('')}</tbody></table></div>` : empty('Stok cukup untuk pesanan hari ini dan besok.'),
      { flush: true, actions: belanja.length ? `<button class="btn btn-sm btn-accent" data-belanja>${icon('receipt', 16)}Catat belanja</button>` : '' })}
    ${card('Omzet 14 hari terakhir', 'chart', barChart({ data: days, series: [{ key: 'omzet', name: 'Omzet', color: '#C8894B' }], fmt: (v, full) => (full ? st.fmtRp(v) : st.fmtRpK(v)), height: 250, labelEvery: 2 }), { hint: 'pesanan dikirim/selesai' })}
  </div>`;

  return {
    title: 'Dashboard Harian', sub: st.fmtHari(t), body,
    mount(root) {
      $$('[data-kl]', root).forEach((b) => b.onclick = () => { S.dashKloter = Number(b.dataset.kl); rerender(); });
      $$('[data-open]', root).forEach((b) => b.onclick = (e) => { e.stopPropagation(); detailPesananModal(b.dataset.open); });
      $$('[data-buang]', root).forEach((b) => b.onclick = () => confirmBuang(b.dataset.buang));
      $('[data-belanja]', root)?.addEventListener('click', () => { S.prefillBelanja = belanja.map((x) => ({ BahanID: x.b.BahanID, qty: Math.ceil(x.kurang / 1000), satuan: 'kg', SupplierID: x.best?.SupplierID })); S.belanjaTab = 'nota'; go('#/belanja'); });
      $$('[data-go]', root).forEach((b) => b.onclick = () => go(b.dataset.go));
    },
  };
}
function confirmBuang(id) {
  const b = st.byId('BatchBahan', id);
  modal({ title: 'Buang batch expired', danger: true, submitLabel: 'Buang & catat', body: `<p>Batch <b>${id}</b> (${esc(st.bahan(b.BahanID).BahanNama)}) expired ${st.fmtTgl(b.TanggalExpired)}. Sisa <b>${st.fmtG(b.QtySisaGram)}</b> senilai <b>${st.fmtRp(b.QtySisaGram * b.HargaPerGram)}</b> akan dicatat sebagai mutasi <span class="mono">penyesuaian</span>.</p>`,
    onSubmit: () => { const v = st.buangExpired(id); toast(`Batch ${id} dibuang (${st.fmtRp(v)}).`); } });
}

// ============================== PESANAN ==============================
export function pesanan() {
  const t = T();
  let list = D().PesananHeader.slice();
  if (S.psRange === 'aktif') list = list.filter((h) => h.StatusPesanan !== 'selesai' || h.TanggalKirimAmbil >= t);
  if (S.psRange === 'hariini') list = list.filter((h) => h.TanggalKirimAmbil === t);
  if (S.psRange === '7') list = list.filter((h) => h.TanggalKirimAmbil >= t && h.TanggalKirimAmbil <= st.addDays(t, 7));
  if (S.psStatus) list = list.filter((h) => h.StatusPesanan === S.psStatus);
  if (S.psKanal) list = list.filter((h) => h.JenisKanal === S.psKanal);
  if (S.psQ) { const q = S.psQ.toLowerCase(); list = list.filter((h) => (st.pihak(h.PihakID).PihakNama + ' ' + h.PesananID).toLowerCase().includes(q)); }
  list.sort((a, b) => b.TanggalKirimAmbil.localeCompare(a.TanggalKirimAmbil) || b.PesananID.localeCompare(a.PesananID));
  const shown = list.slice(0, 200);

  const toolbar = `<div class="toolbar">
    <div class="seg" role="group" aria-label="Rentang">${[['aktif', 'Aktif'], ['hariini', 'Hari ini'], ['7', '7 hari ke depan'], ['semua', 'Semua']].map(([v, l]) => `<button type="button" data-range="${v}" class="${S.psRange === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <select class="input input-sm" style="width:150px" data-f="psStatus" aria-label="Status"><option value="">Semua status</option>${st.STATUS.map((s) => `<option value="${s}" ${S.psStatus === s ? 'selected' : ''}>${st.STATUS_LABEL[s]}</option>`).join('')}</select>
    <select class="input input-sm" style="width:150px" data-f="psKanal" aria-label="Kanal"><option value="">Semua kanal</option><option value="pesanan_online" ${S.psKanal === 'pesanan_online' ? 'selected' : ''}>Online</option><option value="titip_jual" ${S.psKanal === 'titip_jual' ? 'selected' : ''}>Titip jual</option></select>
    <input class="input input-sm" style="width:200px" placeholder="Cari nama / ID…" value="${esc(S.psQ)}" data-q aria-label="Cari pesanan">
    <span class="spacer" style="flex:1"></span>
    <div class="seg" role="group" aria-label="Tampilan">${[['tabel', 'Tabel'], ['kanban', 'Kanban']].map(([v, l]) => `<button type="button" data-view="${v}" class="${S.psView === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;

  const table = shown.length ? `<div class="table-wrap"><table><thead><tr><th>ID</th><th>Kirim / ambil</th><th>Pelanggan / mitra</th><th>Produk</th><th>Kloter</th><th class="num">Nilai</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
    ${shown.map((h) => `<tr class="clickable" data-open="${h.PesananID}"><td class="mono">${h.PesananID}</td><td>${st.fmtTgl(h.TanggalKirimAmbil)}${h.EventID ? `<span class="sub">${esc(st.byId('MsEventMusiman', h.EventID).EventNama)}</span>` : ''}</td>
      <td><b>${esc(st.pihak(h.PihakID).PihakNama)}</b><span class="sub">${kanalBadge(h.JenisKanal)}${h.LokasiPengiriman ? ' ' + mapsHtml(h.LokasiPengiriman, true) : ''}</span></td><td class="small">${itemsText(h.PesananID)}</td>
      <td><div class="pill-row">${kloterSet(h.PesananID).map(kloterBadge).join('')}</div></td>
      <td class="num">${st.fmtRp(h.JenisKanal === 'titip_jual' && h.StatusPesanan !== 'selesai' ? st.nilaiPesanan(h.PesananID) : h.TotalHarga)}${h.JenisKanal === 'titip_jual' && h.StatusPesanan !== 'selesai' ? '<span class="sub">nilai titip</span>' : ''}</td><td>${statusBadge(h.StatusPesanan)}</td>
      <td>${st.bisaDiubah(h.PesananID) ? `<button type="button" class="btn btn-sm" data-edit="${h.PesananID}" aria-label="Ubah pesanan ${h.PesananID}">${icon('edit', 15)}Edit</button>` : `<span class="small muted" title="Hanya pesanan Dipesan yang belum diproduksi yang bisa diubah">terkunci</span>`}</td></tr>`).join('')}
    </tbody></table></div>${list.length > shown.length ? `<div class="empty small">Menampilkan 200 dari ${list.length} pesanan — persempit filter.</div>` : ''}` : empty('Tidak ada pesanan untuk filter ini.');

  const kanban = `<div class="kanban">${st.STATUS.map((s) => { const col = shown.filter((h) => h.StatusPesanan === s).slice(0, 40); return `<div class="kcol"><h3>${statusBadge(s)}<span class="muted">${shown.filter((h) => h.StatusPesanan === s).length}</span></h3>
    ${col.map((h) => `<div class="kcard" data-open="${h.PesananID}" tabindex="0" role="button"><div class="row"><span class="t">${esc(st.pihak(h.PihakID).PihakNama)}</span><span class="right pill-row">${kloterSet(h.PesananID).map(kloterBadge).join('')}</span></div>
      <div class="m">${st.fmtTgl(h.TanggalKirimAmbil)} · ${h.JenisKanal === 'titip_jual' ? 'Titip jual' : 'Online'}</div><div class="m">${itemsText(h.PesananID)}</div></div>`).join('') || '<div class="small muted" style="padding:6px">Kosong</div>'}</div>`; }).join('')}</div>`;

  return {
    title: 'Pesanan & Titip Jual', sub: 'Input pesanan online & konsinyasi, pantau status, catat terjual dan retur',
    actions: `<button class="btn btn-primary" data-new>${icon('plus', 16)}Pesanan baru</button>`,
    body: card('Daftar pesanan', 'clipboard', `<div class="ps-toolbar">${toolbar}</div>${S.psView === 'tabel' ? (isHP() ? kartuPesanan(shown, list.length) : table) : `<div class="ps-kanban">${kanban}</div>`}`, { flush: true, hint: `${list.length} pesanan` }),
    mount(root) {
      $$('[data-range]', root).forEach((b) => b.onclick = () => { S.psRange = b.dataset.range; rerender(); });
      $$('[data-view]', root).forEach((b) => b.onclick = () => { S.psView = b.dataset.view; rerender(); });
      $$('[data-f]', root).forEach((s) => s.onchange = () => { S[s.dataset.f] = s.value; rerender(); });
      const q = $('[data-q]', root); let tm; q.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { S.psQ = q.value; rerender(); requestAnimationFrame(() => { const n = $('[data-q]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); };
      $$('[data-edit]', root).forEach((b) => b.onclick = (e) => { e.stopPropagation(); pesananFormModal(b.dataset.edit); });
      $$('[data-stop]', root).forEach((a) => a.addEventListener('click', (e) => e.stopPropagation()));
      $$('[data-open]', root).forEach((b) => { b.onclick = () => detailPesananModal(b.dataset.open); b.onkeydown = (e) => { if (e.key === 'Enter') detailPesananModal(b.dataset.open); }; });
      document.querySelector('[data-new]')?.addEventListener('click', pesananBaruModal);
    },
  };
}

// Layar HP: daftar pesanan sebagai kartu (tabel 7 kolom terlalu sempit di layar kecil)
const isHP = () => matchMedia('(max-width: 640px)').matches;
function kartuPesanan(shown, total) {
  if (!shown.length) return empty('Tidak ada pesanan untuk filter ini.');
  const titipBelum = (h) => h.JenisKanal === 'titip_jual' && h.StatusPesanan !== 'selesai';
  return `<div class="ps-cards">${shown.slice(0, 60).map((h) => `<button type="button" class="ps-card" data-open="${h.PesananID}">
      <div class="row"><b>${esc(st.pihak(h.PihakID).PihakNama)}</b><span class="right">${statusBadge(h.StatusPesanan)}</span></div>
      <div class="row small muted">${kanalBadge(h.JenisKanal)}${kloterSet(h.PesananID).map(kloterBadge).join('')}<span>${st.fmtTgl(h.TanggalKirimAmbil)}</span><span class="mono">${h.PesananID}</span></div>
      <div class="small">${itemsText(h.PesananID)}</div>
      <div class="row small"><span class="muted">${titipBelum(h) ? 'Nilai titip' : 'Total'}</span><b class="right num">${st.fmtRp(titipBelum(h) ? st.nilaiPesanan(h.PesananID) : h.TotalHarga)}</b></div>
    </button>`).join('')}</div>${total > 60 ? `<div class="empty small">Menampilkan 60 dari ${total} pesanan — persempit filter.</div>` : ''}`;
}

function pesananBaruModal() { pesananFormModal(); }

// Form pesanan untuk Create (pid kosong) dan Update (pid diisi)
function pesananFormModal(pid = null) {
  const t = T(); const edit = pid ? st.byId('PesananHeader', pid) : null; const det = edit ? st.detailPesanan(pid) : [];
  const prods = D().MsProduk.filter((p) => p.IsActive || det.some((d) => d.ProdukID === p.ProdukID));
  const lineHtml = (i, d = {}) => `<tr data-line><td><select class="input input-sm" name="p${i}" aria-label="Produk" data-search><option value="">Pilih produk…</option>${options(prods, d.ProdukID || '', 'ProdukID', (p) => p.ProdukNama)}</select></td>
    <td><input class="input input-sm num" name="q${i}" type="number" min="1" step="1" style="width:80px" value="${d.QtyPesanAtauTitip ?? ''}" aria-label="Qty"></td>
    <td><input class="input input-sm num" name="h${i}" type="number" min="0" step="500" style="width:110px" value="${d.HargaSatuanSaatItu ?? ''}" aria-label="Harga satuan"></td>
    <td><select class="input input-sm" name="k${i}" style="width:76px" aria-label="Kloter"><option value="1">K1</option><option value="2" ${d.RencanaKloter === 2 ? 'selected' : ''}>K2</option></select></td>
    <td class="num" data-sub>–</td><td><button type="button" class="btn btn-ghost btn-sm btn-icon" data-rm aria-label="Hapus baris">${icon('trash', 16)}</button></td></tr>`;
  const awal = det.length ? det : [{}, {}];
  let n = awal.length;
  const kanal = edit?.JenisKanal || 'pesanan_online';
  modal({ title: edit ? `Ubah pesanan ${pid}` : 'Pesanan baru', wide: true, submitLabel: edit ? 'Simpan perubahan' : 'Simpan pesanan', body: `
    <div class="form-grid">
      ${field('Pelanggan / mitra', `<select class="input" name="PihakID" required data-search aria-label="Pelanggan / mitra"><option value="">Pilih…</option>${options(D().MsPelangganMitra, edit?.PihakID || '', 'PihakID', (p) => `${p.PihakNama} (${p.TipePihak === 'mitra_titip_jual' ? 'mitra' : 'online'})`)}</select>`)}
      ${field('Kanal', `<select class="input" name="JenisKanal"><option value="pesanan_online" ${kanal === 'pesanan_online' ? 'selected' : ''}>Pesanan online</option><option value="titip_jual" ${kanal === 'titip_jual' ? 'selected' : ''}>Titip jual</option></select>`, 'Otomatis dari tipe pihak, bisa diubah')}
      ${field('Tanggal pesan', `<input class="input" type="date" name="TanggalPesan" value="${edit?.TanggalPesan || t}">`)}
      ${field('Tanggal kirim / ambil', `<input class="input" type="date" name="TanggalKirimAmbil" value="${edit?.TanggalKirimAmbil || st.addDays(t, 1)}" ${edit ? '' : `min="${t}"`}>`)}
      <div class="field span-2"><label for="lok">Lokasi pengiriman</label><div class="row" style="flex-wrap:nowrap"><input class="input" id="lok" name="LokasiPengiriman" value="${esc(edit?.LokasiPengiriman || '')}" placeholder="Alamat lengkap atau tempel link Google Maps" style="flex:1"><a class="btn btn-sm" data-cekmaps target="_blank" rel="noopener">${icon('pin', 15)}Cek di Maps</a></div><span class="help">Otomatis terisi alamat pelanggan; bisa diganti atau dikosongkan jika diambil sendiri.</span></div>
      ${field('Event hari raya', `<select class="input" name="EventID"><option value="">Tidak ada</option>${options(D().MsEventMusiman, edit?.EventID || '', 'EventID', (e) => e.EventNama)}</select>`, '<span data-evhint></span>')}
    </div>
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Produk</th><th class="num">Qty (pcs)</th><th class="num">Harga satuan</th><th>Kloter</th><th class="num">Subtotal</th><th></th></tr></thead>
      <tbody data-lines>${awal.map((d, i) => lineHtml(i, d)).join('')}</tbody></table></div>
    ${edit ? '<div class="alert alert-info">' + icon('info') + '<div>Harga satuan tersimpan sesuai saat pesanan dibuat. Ubah hanya jika memang disepakati harga baru.</div></div>' : ''}
    <div class="row"><button type="button" class="btn btn-sm" data-add>${icon('plus', 16)}Tambah produk</button><span class="right">Total: <b class="num" data-total style="font-size:18px">Rp0</b></span></div>
    <div class="small muted" data-note>Pesanan online: subtotal = qty × harga. Titip jual: omzet dihitung dari qty terjual saat retur dicatat.</div>`,
  onMount(f) {
    const recalc = () => {
      let tot = 0; const titip = f.JenisKanal.value === 'titip_jual';
      $$('[data-line]', f).forEach((tr) => { const q = Number($('[name^=q]', tr).value) || 0; const h = Number($('[name^=h]', tr).value) || 0; tr.querySelector('[data-sub]').textContent = q && h ? st.fmtRp(q * h) : '–'; tot += q * h; });
      $('[data-total]', f).textContent = st.fmtRp(tot) + (titip ? ' (nilai titip)' : '');
    };
    const evHint = () => { const ev = st.eventUntuk(f.TanggalKirimAmbil.value); $('[data-evhint]', f).textContent = ev ? `Disarankan: ${ev.EventNama}` : ''; if (ev && !f.EventID.value) f.EventID.value = ev.EventID; };
    const bind = () => $$('[data-line]', f).forEach((tr) => {
      $('[name^=p]', tr).onchange = (e) => { const p = st.produk(e.target.value); if (p) $('[name^=h]', tr).value = p.HargaJual; recalc(); };
      $$('input', tr).forEach((i) => (i.oninput = recalc));
      $('[data-rm]', tr).onclick = () => { if ($$('[data-line]', f).length > 1) { tr.remove(); recalc(); } };
    });
    let alamatLama = st.pihak(f.PihakID.value)?.Alamat || '';
    const cekMaps = () => { const u = st.mapsLink(f.LokasiPengiriman.value); const a = $('[data-cekmaps]', f); a.href = u || '#'; a.style.opacity = u ? '' : '.5'; a.style.pointerEvents = u ? '' : 'none'; };
    f.PihakID.onchange = () => { const p = st.pihak(f.PihakID.value); if (p) { f.JenisKanal.value = p.TipePihak === 'mitra_titip_jual' ? 'titip_jual' : 'pesanan_online'; if (!f.LokasiPengiriman.value.trim() || f.LokasiPengiriman.value === alamatLama) f.LokasiPengiriman.value = p.Alamat || ''; alamatLama = p.Alamat || ''; } cekMaps(); recalc(); };
    f.LokasiPengiriman.oninput = cekMaps; cekMaps();
    f.JenisKanal.onchange = recalc; f.TanggalKirimAmbil.onchange = evHint; evHint();
    $('[data-add]', f).onclick = () => { $('[data-lines]', f).insertAdjacentHTML('beforeend', lineHtml(n++)); bind(); };
    bind(); recalc();
  },
  onSubmit(f) {
    const fd = formData(f); const lines = $$('[data-line]', f).map((tr) => ({ ProdukID: $('[name^=p]', tr).value, qty: $('[name^=q]', tr).value, harga: $('[name^=h]', tr).value, kloter: $('[name^=k]', tr).value }));
    if (lines.some((l) => l.ProdukID && !(Number(l.harga) >= 0 && l.harga !== ''))) throw new Error('Isi harga satuan setiap produk.');
    const ids = lines.filter((l) => l.ProdukID).map((l) => l.ProdukID + '|' + l.kloter);
    if (new Set(ids).size !== ids.length) throw new Error('Produk yang sama di kloter yang sama muncul dua kali — gabungkan jumlahnya.');
    if (edit) { st.ubahPesanan(pid, { ...fd, lines }); toast(`Pesanan ${pid} diperbarui.`); return; }
    const h = st.buatPesanan({ ...fd, lines }, userId()); toast(`Pesanan ${h.PesananID} tersimpan.`);
  } });
}

export function detailPesananModal(pid) {
  const h = st.byId('PesananHeader', pid); const p = st.pihak(h.PihakID); const det = st.detailPesanan(pid);
  const titip = h.JenisKanal === 'titip_jual'; const bisaRetur = titip && (h.StatusPesanan === 'dikirim' || h.StatusPesanan === 'selesai');
  const i = st.STATUS.indexOf(h.StatusPesanan); const next = st.STATUS[i + 1];
  const m = modal({ title: `Pesanan ${pid}`, wide: true, cancelLabel: 'Tutup', submitLabel: bisaRetur ? 'Simpan terjual & retur' : '', onSubmit: bisaRetur ? (f) => {
      for (const d of det) st.catatTerjualRetur(d.PesananDetailID, f['t_' + d.PesananDetailID].value, f['r_' + d.PesananDetailID].value);
      toast('Terjual & retur tersimpan.');
    } : null,
    body: `<div class="row">${kanalBadge(h.JenisKanal)}${statusBadge(h.StatusPesanan)}${h.EventID ? badge(st.byId('MsEventMusiman', h.EventID).EventNama, 'b-caramel') : ''}<span class="right small muted">Dicatat oleh ${esc(st.byId('MsUser', h.UserID)?.UserNama || h.UserID)}</span></div>
    <div class="form-grid small">
      <div><div class="muted">Pelanggan / mitra</div><b>${esc(p.PihakNama)}</b><div>${waHtml(p.NoWa)}</div></div>
      <div><div class="muted">Tanggal pesan</div><b>${st.fmtTgl(h.TanggalPesan)}</b></div>
      <div><div class="muted">Kirim / ambil</div><b>${st.fmtTgl(h.TanggalKirimAmbil)}</b></div>
      <div><div class="muted">Total ${titip ? '(dari qty terjual)' : ''}</div><b class="num">${st.fmtRp(h.TotalHarga)}</b></div>
      <div class="span-2"><div class="muted">Lokasi pengiriman</div>${h.LokasiPengiriman ? `<b>${esc(h.LokasiPengiriman)}</b><div>${mapsHtml(h.LokasiPengiriman, true)}</div>` : '<span class="muted">Belum diisi (diambil sendiri)</span>'}</div></div>
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Produk</th><th>Kloter</th><th>Batch produksi</th><th class="num">${titip ? 'Qty titip' : 'Qty'}</th>${bisaRetur ? '<th class="num">Terjual</th><th class="num">Retur / sisa</th>' : ''}<th class="num">Harga</th><th class="num">Subtotal</th></tr></thead><tbody>
      ${det.map((d) => { const bp = d.BatchProdukID && st.byId('ProduksiBatch', d.BatchProdukID); return `<tr><td><b>${esc(st.produk(d.ProdukID).ProdukNama)}</b></td><td>${kloterBadge(d.RencanaKloter || 1)}</td>
        <td>${bp ? `<span class="mono">${bp.BatchProdukID}</span><span class="sub">exp ${st.fmtTgl(bp.TanggalExpired)}</span>` : '<span class="muted small">belum diproduksi</span>'}</td><td class="num">${d.QtyPesanAtauTitip}</td>
        ${bisaRetur ? `<td class="num"><input class="input input-sm num" style="width:76px" type="number" min="0" name="t_${d.PesananDetailID}" value="${d.QtyTerjual}" aria-label="Terjual"></td><td class="num"><input class="input input-sm num" style="width:76px" type="number" min="0" name="r_${d.PesananDetailID}" value="${d.QtyReturSisa}" aria-label="Retur"></td>` : ''}
        <td class="num">${st.fmtRp(d.HargaSatuanSaatItu)}</td><td class="num">${st.fmtRp(d.Subtotal)}</td></tr>`; }).join('')}</tbody></table></div>
    ${bisaRetur ? `<div class="row"><span class="small muted">Terjual + retur ≤ qty titip. Subtotal titip jual = qty terjual × harga satuan saat itu.</span>${det.some((d) => d.QtyReturSisa > 0) ? `<button type="button" class="btn btn-sm btn-danger right" data-hapusretur>${icon('trash', 15)}Hapus retur</button>` : ''}</div>` : ''}
    <hr class="sep"><div class="row"><b>Status:</b>${st.STATUS.map((s, j) => `<span class="badge ${j <= i ? st.STATUS_CLS[s] : 'b-gray'}" style="opacity:${j <= i ? 1 : .5}">${j < i ? '✓ ' : ''}${st.STATUS_LABEL[s]}</span>${j < 3 ? icon('right', 14, 'style="color:var(--muted)"') : ''}`).join('')}
      <span class="right row">${st.bisaDiubah(pid) ? `<button type="button" class="btn btn-sm btn-danger" data-hapus>${icon('trash', 15)}Hapus</button><button type="button" class="btn btn-sm" data-ubah>${icon('edit', 15)}Ubah pesanan</button>` : ''}${i > 0 ? '<button type="button" class="btn btn-sm" data-back>Mundurkan</button>' : ''}${next ? `<button type="button" class="btn btn-sm btn-accent" data-next>Tandai ${st.STATUS_LABEL[next]}</button>` : ''}</span></div>`,
    onMount(f, close) {
      $('[data-next]', f)?.addEventListener('click', () => { try { st.majukanStatus(pid); toast(`Status ${pid} → ${st.STATUS_LABEL[next]}`); close(); detailPesananModal(pid); } catch (e) { toast(e.message, 'err'); } });
      $('[data-hapus]', f)?.addEventListener('click', () => {
        close();
        modal({ title: `Hapus pesanan ${pid}`, danger: true, submitLabel: 'Hapus permanen',
          body: `<p>Hapus pesanan <b>${esc(p.PihakNama)}</b> untuk ${st.fmtTgl(h.TanggalKirimAmbil)} (${itemsText(pid)})? Header dan semua item pesanan dihapus dari database dan tidak bisa dikembalikan.</p>`,
          onSubmit: () => { st.hapusPesanan(pid); toast(`Pesanan ${pid} dihapus.`); } });
      });
      $('[data-ubah]', f)?.addEventListener('click', () => { close(); pesananFormModal(pid); });
      $('[data-hapusretur]', f)?.addEventListener('click', () => {
        const ret = det.filter((d) => d.QtyReturSisa > 0);
        const daftar = ret.map((d) => `${esc(st.produk(d.ProdukID).ProdukNama)}: <b>${d.QtyReturSisa} pcs</b>`).join('<br>');
        close();
        // Konfirmasi 1
        modal({ title: `Hapus retur ${pid}?`, danger: true, submitLabel: 'Lanjut', body: `<p>Catatan retur titip jual <b>${esc(p.PihakNama)}</b> berikut akan dikosongkan (diubah ke 0):</p><div class="alert alert-warn">${icon('alert')}<div>${daftar}</div></div><p class="small muted">Qty terjual dan omzet tidak berubah.</p>`,
          onSubmit: () => {
            // Konfirmasi 2 (double konfirmasi)
            setTimeout(() => modal({ title: 'Konfirmasi terakhir', danger: true, submitLabel: 'Ya, hapus retur', body: `<p>Yakin ingin menghapus retur pesanan <b class="mono">${pid}</b>? Data retur yang dihapus tidak bisa dikembalikan.</p>${field('Ketik HAPUS untuk mengonfirmasi', '<input class="input" name="konf" autocomplete="off" placeholder="HAPUS">')}`,
              onSubmit: (mf) => { if (mf.konf.value.trim().toUpperCase() !== 'HAPUS') throw new Error('Ketik HAPUS untuk mengonfirmasi.'); st.hapusRetur(pid); toast(`Retur ${pid} dihapus.`); setTimeout(() => detailPesananModal(pid), 0); } }), 0);
          } });
      });
      $('[data-back]', f)?.addEventListener('click', () => {
        const prev = st.STATUS_LABEL[st.STATUS[i - 1]];
        close();
        modal({ title: `Mundurkan status ${pid}`, submitLabel: `Kembalikan ke ${prev}`, body: `
          <p>Status pesanan <b>${esc(p.PihakNama)}</b> akan dikembalikan dari <b>${st.STATUS_LABEL[h.StatusPesanan]}</b> ke <b>${prev}</b>.</p>
          ${field('Alasan', '<textarea class="input" name="alasan" placeholder="Contoh: salah klik, pesanan belum jadi dikirim" required></textarea>', 'Wajib diisi; tersimpan di catatan status pesanan.')}`,
          onSubmit: (mf) => { st.mundurStatus(pid, mf.alasan.value); toast(`Status ${pid} dikembalikan ke ${prev}.`); } });
      });
    } });
  return m;
}

// ============================== PRODUKSI ==============================
export function produksi() {
  const t = S.prodTanggal || T(); const rk = st.rekapProduksi(t); const kb = st.kebutuhanBahan(rk);
  const isianPerlu = kb.isian.filter((x) => x.masak > 0);
  const semuaSudah = rk.length && rk.every((g) => g.sudah);
  const step = !rk.length ? 0 : isianPerlu.length ? 2 : semuaSudah ? 4 : 3;
  const steps = [['Rekap resep', `${rk.length} kelompok produk × kloter`], ['Masak isian', isianPerlu.length ? `${isianPerlu.length} isian perlu dimasak` : 'isian siap'], ['Eksekusi kloter', semuaSudah ? 'semua kloter selesai' : `${rk.filter((g) => !g.sudah).length} belum dieksekusi`]];

  const sisaHtml = (s, tgl) => !s ? '<span class="muted">–</span>' : `<b class="${s.sisa > 0 ? '' : 'muted'}">${s.sisa} pcs</b><span class="sub">dari ${st.fmtTglS(s.tanggal)}${s.sisa > 0 ? (s.expired < tgl ? ' · expired' : ` · exp ${st.fmtTglS(s.expired)}`) : ''}</span>`;
  const rekapTbl = rk.length ? `<div class="table-wrap"><table><thead><tr><th>Kloter</th><th>Produk</th><th class="num">Pcs pesanan</th><th class="num" title="Sisa = layak jual − pcs pesanan pada hari produksi terakhir sebelumnya">Sisa produksi sebelumnya</th><th class="num">Cadangan</th><th class="num">Target</th><th class="num">Hasil / resep</th><th class="num">Jumlah resep</th><th>Status</th></tr></thead><tbody>
    ${rk.map((g) => `<tr><td>${kloterBadge(g.kloter)}</td><td><b>${esc(st.produk(g.ProdukID).ProdukNama)}</b><span class="sub">${g.pesanan.length} pesanan</span></td><td class="num">${g.pcs}</td>
      <td class="num">${sisaHtml(st.sisaSebelumnya(g.ProdukID, t), t)}</td>
      <td class="num">${g.sudah ? g.cadangan : `<input class="input input-sm num" type="number" min="0" step="1" style="width:76px" value="${g.cadangan}" data-cad="${g.ProdukID}|${g.kloter}" aria-label="Cadangan pcs">`}</td>
      <td class="num"><b>${g.target}</b></td><td class="num">${g.resep?.HasilPerResepPcs ?? '–'}</td><td class="num"><b>${g.jumlahResep}</b></td>
      <td>${g.sudah ? badge(`Selesai · ${g.qtyDibuat} pcs`, 'b-green') : badge('Belum', 'b-gray')}</td></tr>`).join('')}</tbody></table></div>` : empty('Tidak ada pesanan untuk tanggal ini.');

  const bahanTbl = kb.mentah.length ? `<div class="table-wrap"><table><thead><tr><th>Bahan mentah</th><th class="num">Butuh</th><th class="num">Stok</th><th></th></tr></thead><tbody>
    ${kb.mentah.map((m) => `<tr><td>${esc(st.bahan(m.BahanID).BahanNama)}</td><td class="num">${st.fmtG(m.butuh)}</td><td class="num">${st.fmtG(m.stok)}</td><td>${m.kurang > 0 ? badge('Kurang ' + st.fmtG(m.kurang), 'b-red') : badge('Cukup', 'b-green')}</td></tr>`).join('')}</tbody></table></div>` : empty('Tidak ada kebutuhan bahan tersisa.');

  const isianTbl = kb.isian.length ? `<div class="list">${kb.isian.map((x) => `<div class="list-item"><div class="grow"><b>${esc(st.bahan(x.BahanID).BahanNama)}</b><div class="small muted">Butuh ${st.fmtG(x.butuh)} · stok ${st.fmtG(x.stok)}</div></div>
    ${x.masak > 0 ? `${badge('Masak ' + st.fmtG(x.masak), 'b-orange')}<button class="btn btn-sm btn-accent" data-masak="${x.BahanID}" data-g="${x.masak}">${icon('flame', 16)}Masak</button>` : badge('Siap', 'b-green')}</div>`).join('')}</div>` : empty('Tidak ada isian yang dibutuhkan.');

  const kloterCards = [1, 2].map((k) => { const g = rk.filter((x) => x.kloter === k); if (!g.length) return ''; return `<div class="kloter-card"><div class="kh">${kloterBadge(k)}<b>Kloter ${k}</b><span class="muted small">${g.reduce((s, x) => s + x.target, 0)} pcs · ${g.reduce((s, x) => s + x.jumlahResep, 0)} resep</span></div>
    <div class="list">${g.map((x) => { const plan = !x.sudah && x.resep ? st.rencanaProduksi(x.ProdukID, x.jumlahResep, t) : []; const kur = plan.filter((p) => p.kurang > 0);
      return `<div class="list-item"><div class="grow"><b>${esc(st.produk(x.ProdukID).ProdukNama)}</b><div class="small muted">${x.target} pcs · ${x.jumlahResep} resep</div>
        ${kur.length ? `<div class="small warn-text">${icon('lock', 13)} Kurang: ${kur.map((p) => esc(st.bahan(p.BahanID).BahanNama) + ' ' + st.fmtG(p.kurang)).join(', ')}</div>` : ''}</div>
        ${x.sudah ? x.produksi.map((b) => `<span class="badge b-green">${icon('check', 13)} ${b.BatchProdukID} · ${b.QtyLayakJual} pcs · HPP ${st.fmtRp(b.EstimasiHppPerUnit)}</span>`).join('')
          : `<button class="btn btn-sm btn-primary" data-exec="${x.ProdukID}|${k}|${x.jumlahResep}|${x.target}" ${kur.length ? 'disabled title="Stok/isian belum cukup"' : ''}>Eksekusi</button>`}</div>`; }).join('')}</div></div>`; }).join('');

  const recent = D().ProduksiBatch.slice().sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt)).slice(0, 8);

  return {
    title: 'Produksi & Isian', sub: 'Rekap resep dari pesanan → masak isian → eksekusi per kloter (FEFO otomatis)',
    actions: `<label class="row small"><span class="muted">Tanggal produksi</span><input class="input input-sm" type="date" value="${t}" data-tgl style="width:160px"></label>`,
    body: `<div class="steps">${steps.map(([b, s], j) => `<div class="step ${step > j + 1 || (j === 2 && step === 4) ? 'done' : step === j + 1 ? 'active' : ''}"><span class="n">${step > j + 1 || (j === 2 && step === 4) ? icon('check', 16) : j + 1}</span><div><b>${b}</b><span>${s}</span></div></div>`).join('')}</div>
      ${card('1. Rekap resep otomatis', 'layers', rekapTbl, { flush: true, hint: 'jumlah resep = pembulatan ke atas (target ÷ hasil per resep)' })}
      <div class="grid grid-2">
        ${card('2. Masak isian terlebih dahulu', 'flame', isianTbl, { flush: true, hint: 'bahan mentah dipotong FEFO' })}
        ${card('Kebutuhan bahan mentah (sisa)', 'scale', bahanTbl, { flush: true, hint: 'termasuk turunan isian' })}
      </div>
      ${card('3. Eksekusi produksi per kloter', 'chef', kloterCards ? `<div class="grid grid-2">${kloterCards}</div>` : empty('Tidak ada kloter terjadwal.'), { hint: isianPerlu.length ? 'Masak isian dulu — eksekusi terkunci jika isian/stok kurang' : '' })}
      ${card('Batch produksi terakhir', 'package', recent.length ? `<div class="table-wrap"><table><thead><tr><th>Batch</th><th>Tanggal</th><th>Produk</th><th class="num">Resep</th><th class="num">Layak</th><th class="num">Gagal</th><th class="num" title="Layak jual − pcs pesanan yang memakai batch ini">Sisa</th><th>Expired</th><th class="num">HPP / unit</th></tr></thead><tbody>
        ${recent.map((b) => `<tr><td class="mono">${b.BatchProdukID}</td><td>${st.fmtTgl(b.TanggalProduksi)} ${kloterBadge(b.NomorKloter)}</td><td>${esc(st.produk(b.ProdukID).ProdukNama)}</td><td class="num">${b.JumlahResepDibuat}</td><td class="num">${b.QtyLayakJual}</td><td class="num">${b.QtyGagal}</td><td class="num">${((x) => x > 0 ? badge(x + ' pcs', 'b-caramel') : '<span class="muted">0</span>')(st.sisaBatch(b))}</td><td>${st.fmtTgl(b.TanggalExpired)}</td><td class="num">${st.fmtRp(b.EstimasiHppPerUnit)}</td></tr>`).join('')}</tbody></table></div>` : empty('Belum ada produksi.'), { flush: true })}`,
    mount(root) {
      document.querySelector('[data-tgl]').onchange = (e) => { S.prodTanggal = e.target.value; rerender(); };
      $$('[data-cad]', root).forEach((i) => i.onchange = () => { const [p, k] = i.dataset.cad.split('|'); st.setCadangan(t, p, Number(k), i.value); });
      $$('[data-masak]', root).forEach((b) => b.onclick = () => masakModal(b.dataset.masak, Number(b.dataset.g), t));
      $$('[data-exec]', root).forEach((b) => b.onclick = () => { const [p, k, jr, tg] = b.dataset.exec.split('|'); eksekusiModal(p, Number(k), Number(jr), Number(tg), t); });
    },
  };
}

const fefoTable = (plan) => `<div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Bahan</th><th class="num">Dipakai</th><th>Diambil dari batch (FEFO)</th><th class="num">Biaya</th></tr></thead><tbody>
  ${plan.map((p) => `<tr><td>${esc(st.bahan(p.BahanID).BahanNama)}</td><td class="num">${st.fmtG(p.gram)}</td><td class="small">${p.ambil.map((a) => `<span class="mono">${a.batch.BatchBahanID}</span> ${st.fmtG(a.gram)} <span class="muted">(exp ${st.fmtTglS(a.batch.TanggalExpired)})</span>`).join('<br>') || '–'}
    ${p.kurang > 0 ? `<br>${badge('Kurang ' + st.fmtG(p.kurang), 'b-red')}` : ''}</td><td class="num">${st.fmtRp(p.ambil.reduce((s, a) => s + a.biaya, 0))}</td></tr>`).join('')}</tbody></table></div>`;

function masakModal(isianId, gramButuh, t) {
  const isi = st.bahan(isianId); const def = Math.ceil(gramButuh / 100) * 100;
  modal({ title: `Masak ${isi.BahanNama}`, wide: true, submitLabel: 'Selesai masak isian', body: `
    <div class="form-grid">${field('Hasil isian (gram)', `<input class="input num" type="number" min="1" step="50" name="g" value="${def}">`, `Kebutuhan ${st.fmtG(gramButuh)} — dibulatkan ke 100 g`)}
      ${field('Expired isian', `<input class="input" value="${st.fmtTgl(st.addDays(t, isi.MasaSimpanHari || 3))}" disabled>`, `masa simpan ${isi.MasaSimpanHari || 3} hari`)}</div>
    <div data-plan></div><div class="alert alert-info">${icon('info')}<div>Saat disimpan: bahan mentah dipotong FEFO (mutasi <span class="mono">keluar_isian</span>), dibuat batch isian baru bersumber <span class="mono">produksi_isian</span> dengan harga/gram = total biaya ÷ gram hasil (mutasi <span class="mono">masuk_isian</span>).</div></div>`,
  onMount(f) { const upd = () => { const g = Number(f.g.value) || 0; const plan = st.rencanaIsian(isianId, g, t); const cost = plan.reduce((s, p) => s + p.ambil.reduce((a, x) => a + x.biaya, 0), 0);
      $('[data-plan]', f).innerHTML = fefoTable(plan) + `<div class="row" style="margin-top:10px"><span class="muted">Harga isian</span><b class="right num">${g ? st.fmtRpG(cost / g) : '–'} / g · total ${st.fmtRp(cost)}</b></div>`; };
    f.g.oninput = upd; upd(); },
  onSubmit(f) { const bb = st.masakIsian(isianId, f.g.value, t, userId()); toast(`${isi.BahanNama} ${st.fmtG(bb.QtyAwalGram)} masuk stok (${bb.BatchBahanID}).`); } });
}

function eksekusiModal(produkId, kloter, jr, target, t) {
  const p = st.produk(produkId); const r = st.resepAktif(produkId);
  modal({ title: `Eksekusi ${p.ProdukNama} — Kloter ${kloter}`, wide: true, submitLabel: 'Simpan & potong stok', body: `
    <div class="form-grid">${field('Jumlah resep dibuat', `<input class="input num" type="number" min="0.5" step="0.5" name="jr" value="${jr}">`, `1 resep = ${r.HasilPerResepPcs} pcs · target ${target} pcs`)}
      ${field('Qty layak jual (pcs)', `<input class="input num" type="number" min="0" step="1" name="ok" value="${Math.round(jr * r.HasilPerResepPcs)}">`)}
      ${field('Qty gagal (pcs)', `<input class="input num" type="number" min="0" step="1" name="ng" value="0">`)}
      ${field('Tanggal expired', `<input class="input" value="${st.fmtTgl(st.addDays(t, p.MasaSimpanHari))}" disabled>`, `produksi + ${p.MasaSimpanHari} hari`)}</div>
    <div data-plan></div>`,
  onMount(f) { const upd = () => { const j = Number(f.jr.value) || 0; const plan = j > 0 ? st.rencanaProduksi(produkId, j, t) : []; const cost = plan.reduce((s, x) => s + x.ambil.reduce((a, y) => a + y.biaya, 0), 0); const ok = Number(f.ok.value) || 0;
      $('[data-plan]', f).innerHTML = fefoTable(plan) + `<div class="kpis" style="margin-top:12px">${kpi('Biaya bahan (FEFO aktual)', 'coins', st.fmtRp(cost))}${kpi('HPP per unit', 'scale', ok ? st.fmtRp(cost / ok) : '–', `margin ${ok ? st.fmtPct((p.HargaJual - cost / ok) / p.HargaJual * 100) : '–'} dari ${st.fmtRp(p.HargaJual)}`)}</div>`; };
    f.jr.oninput = () => { f.ok.value = Math.round((Number(f.jr.value) || 0) * r.HasilPerResepPcs); upd(); }; f.ok.oninput = upd; upd(); },
  onSubmit(f) { const bp = st.eksekusiProduksi({ tanggal: t, kloter, produkId, jumlahResep: f.jr.value, qtyLayak: f.ok.value, qtyGagal: f.ng.value }, userId()); toast(`${bp.BatchProdukID}: ${bp.QtyLayakJual} pcs ${p.ProdukNama}, HPP ${st.fmtRp(bp.EstimasiHppPerUnit)}/pcs.`); } });
}

// ============================== BELANJA, STOK & SUPPLIER ==============================
export function belanja() {
  const tabs = [['nota', 'receipt', 'Nota belanja'], ['stok', 'package', 'Stok per batch'], ['supplier', 'store', 'Harga supplier']];
  let body = '';
  if (S.belanjaTab === 'nota') {
    const list = D().PembelianBahan.slice().sort((a, b) => b.TanggalBeli.localeCompare(a.TanggalBeli) || b.PembelianID.localeCompare(a.PembelianID));
    const d30 = list.filter((p) => st.diffDays(T(), p.TanggalBeli) < 30);
    body = `<div class="kpis-wrap"><div class="kpis">${kpi('Belanja 30 hari', 'coins', st.fmtRpK(d30.reduce((s, p) => s + p.TotalBiaya, 0)), `${d30.length} nota`)}
      ${kpi('Nota dengan foto', 'upload', `${list.filter((p) => p.FotoNotaUrl).length}<small>/ ${list.length}</small>`, 'arsip nota digital', 'blue')}
      ${kpi('Supplier aktif (90 hari)', 'store', new Set(list.filter((p) => st.diffDays(T(), p.TanggalBeli) < 90).map((p) => p.SupplierID)).size, 'dari ' + D().MsSupplier.length + ' supplier')}</div></div>
      ${card('Arsip nota belanja', 'receipt', `<div class="table-wrap"><table><thead><tr><th>Nota</th><th>Tanggal</th><th>Supplier</th><th>Bahan</th><th class="num">Total</th><th>Foto</th></tr></thead><tbody>
        ${list.slice(0, 60).map((p) => { const bs = D().BatchBahan.filter((b) => b.PembelianID === p.PembelianID); return `<tr class="clickable" data-nota="${p.PembelianID}"><td class="mono">${p.PembelianID}</td><td>${st.fmtTgl(p.TanggalBeli)}</td><td>${esc(st.supplier(p.SupplierID).SupplierNama)}</td>
          <td class="small">${bs.length} bahan<span class="sub">${bs.slice(0, 3).map((b) => esc(st.bahan(b.BahanID).BahanNama.split(' ')[0])).join(', ')}${bs.length > 3 ? '…' : ''}</span></td><td class="num">${st.fmtRp(p.TotalBiaya)}</td>
          <td>${p.FotoNotaUrl ? `<img class="thumb" data-nota-img="${esc(p.FotoNotaUrl)}" alt="Foto nota ${p.PembelianID}">` : '<span class="muted small">–</span>'}</td></tr>`; }).join('')}</tbody></table></div>`, { flush: true, hint: 'klik untuk detail batch', actions: `<button class="btn btn-primary btn-sm" data-catat>${icon('plus', 16)}Catat belanja</button>` })}`;
  } else if (S.belanjaTab === 'stok') {
    const q = S.stokQ.toLowerCase();
    const rows = D().MsBahanBaku.filter((b) => b.BahanNama.toLowerCase().includes(q)).map((b) => { const av = st.batchTersedia(b.BahanID); return { b, stok: st.stokTersedia(b.BahanID), av, s: st.statusStok(b), hpg: st.hargaPerGram(b.BahanID) }; });
    body = card('Stok bahan per batch', 'package', `<div style="padding:14px 20px;border-bottom:1px solid var(--border)" class="toolbar"><input class="input input-sm" style="width:240px" placeholder="Cari bahan…" value="${esc(S.stokQ)}" data-sq aria-label="Cari bahan"><span class="small muted">Stok = jumlah sisa batch berstatus tersedia & belum expired. Klik baris untuk batch & mutasi.</span></div>
      <div class="table-wrap"><table><thead><tr><th>Bahan</th><th>Tipe</th><th class="num">Stok tersedia</th><th class="num">Stok minimum</th><th>Status</th><th class="num">Batch aktif</th><th>Expired terdekat</th><th class="num">Harga/g acuan</th></tr></thead><tbody>
      ${rows.map(({ b, stok, av, s, hpg }) => `<tr class="clickable" data-bahan="${b.BahanID}"><td><b>${esc(b.BahanNama)}</b><span class="sub mono">${b.BahanID}</span></td><td>${b.TipeBahan === 'isian' ? badge('Isian', 'b-caramel') : badge('Mentah', 'b-gray')}</td>
        <td class="num"><b>${st.fmtG(stok)}</b></td><td class="num">${st.fmtG(b.StokMinimum)}</td><td>${badge(s.label, s.cls)}</td><td class="num">${av.length}</td>
        <td>${av[0] ? `${st.fmtTgl(av[0].TanggalExpired)} ${st.diffDays(av[0].TanggalExpired, T()) <= D().meta.settings.ambangExpiredHari ? badge('segera', 'b-orange') : ''}` : '–'}</td><td class="num">${st.fmtRpG(hpg)}</td></tr>`).join('')}</tbody></table></div>`, { flush: true });
  } else {
    const mentah = D().MsBahanBaku.filter((b) => b.TipeBahan === 'mentah'); S.supBahan ||= mentah[0].BahanID;
    const hs = st.hargaSupplier(S.supBahan); const colors = ['#6E3A1C', '#C8894B', '#4A6FA5', '#2F855A'];
    const series = hs.map((h, i) => ({ name: st.supplier(h.SupplierID).SupplierNama, color: colors[i % 4], points: h.list.map((x) => ({ x: x.tanggal, y: x.harga })) }));
    body = `<div class="grid grid-main">${card('Perbandingan harga per gram', 'scale', `<div style="padding:14px 20px;border-bottom:1px solid var(--border)" class="toolbar"><label class="row small"><span class="muted">Bahan</span><select class="input input-sm" style="width:260px" data-sb data-search aria-label="Bahan">${options(mentah, S.supBahan, 'BahanID', (b) => b.BahanNama)}</select></label></div>
      ${hs.length ? `<div class="table-wrap"><table><thead><tr><th>Supplier</th><th class="num">Harga/g terakhir</th><th class="num">Rata-rata 90 hari</th><th class="num">Terendah</th><th>Beli terakhir</th></tr></thead><tbody>
      ${hs.map((h, i) => `<tr><td><b>${esc(st.supplier(h.SupplierID).SupplierNama)}</b> ${i === 0 ? badge('Termurah', 'b-green') : `<span class="sub">+${st.fmtPct((h.terakhir / hs[0].terakhir - 1) * 100)} dari termurah</span>`}</td>
        <td class="num"><b>${st.fmtRpG(h.terakhir)}</b><span class="sub">${st.fmtRp(h.terakhir * 1000)}/kg</span></td><td class="num">${h.rata90 ? st.fmtRpG(h.rata90) : '–'}</td><td class="num">${st.fmtRpG(h.min)}</td><td>${st.fmtTgl(h.tanggalTerakhir)}</td></tr>`).join('')}</tbody></table></div>
      <div class="card-body">${legend(series.map((s) => [s.color, s.name]))}${lineChart({ seriesList: series, fmt: (v, full) => (full ? st.fmtRpG(v) + '/g' : 'Rp' + v.toFixed(1)), xLabels: (x) => st.fmtTglS(x) })}</div>` : empty('Belum ada riwayat pembelian bahan ini.')}`, { flush: true })}
      ${card('Direktori supplier', 'store', `<div class="list">${D().MsSupplier.map((s) => `<div class="list-item"><div class="grow"><b>${esc(s.SupplierNama)}</b><div class="small">${waHtml(s.SupplierKontak)} <span class="muted">· ${esc(s.SupplierAlamat || '')}</span></div>${s.Catatan ? `<div class="small">${esc(s.Catatan)}</div>` : ''}</div></div>`).join('')}</div>`, { flush: true, actions: `<button class="btn btn-sm" data-go="#/master" data-mt="MsSupplier">Kelola</button>` })}</div>`;
  }
  return {
    title: 'Belanja, Stok & Supplier', sub: 'Nota digital, stok per batch dengan tanggal expired, perbandingan harga supplier',
    actions: `<button class="btn btn-primary" data-catat>${icon('receipt', 16)}Catat belanja</button>`,
    body: `<div class="tabs" role="tablist">${tabs.map(([k, ic, l]) => `<button role="tab" aria-selected="${S.belanjaTab === k}" class="${S.belanjaTab === k ? 'on' : ''}" data-tab="${k}">${icon(ic, 16)}${l}</button>`).join('')}</div>${body}`,
    mount(root) {
      $$('[data-tab]', root).forEach((b) => b.onclick = () => { S.belanjaTab = b.dataset.tab; rerender(); });
      $$('[data-catat]').forEach((b) => b.onclick = () => belanjaModal());
      $$('[data-nota]', root).forEach((r) => r.onclick = () => notaModal(r.dataset.nota));
      $$('[data-bahan]', root).forEach((r) => r.onclick = () => batchModal(r.dataset.bahan));
      const sq = $('[data-sq]', root); if (sq) { let tm; sq.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { S.stokQ = sq.value; rerender(); const n = $('[data-sq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); }; }
      const sb = $('[data-sb]', root); if (sb) sb.onchange = () => { S.supBahan = sb.value; rerender(); };
      $$('[data-mt]', root).forEach((b) => b.onclick = () => { S.masterTab = b.dataset.mt; go('#/master'); });
      bindTips(root); hydrateNota(root);
      if (S.prefillBelanja) { const p = S.prefillBelanja; S.prefillBelanja = null; belanjaModal(p); }
    },
  };
}

function belanjaModal(prefill = null) {
  const t = T(); const mentah = D().MsBahanBaku;
  const line = (i, pf = {}) => `<tr data-line><td><select class="input input-sm" name="b${i}" aria-label="Bahan" data-search><option value="">Pilih bahan…</option>${options(mentah, pf.BahanID || '', 'BahanID', (b) => b.BahanNama)}</select></td>
    <td><input class="input input-sm num" type="number" min="0" step="0.01" name="q${i}" value="${pf.qty ?? ''}" style="width:84px" aria-label="Jumlah"></td>
    <td><select class="input input-sm" name="u${i}" style="width:84px" aria-label="Satuan">${st.SATUAN.map((s) => `<option ${s === (pf.satuan || 'kg') ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
    <td class="num small" data-gram>–</td>
    <td><input class="input input-sm num" type="number" min="0" step="100" name="h${i}" style="width:120px" aria-label="Harga total baris"></td>
    <td class="num small" data-hpg>–</td>
    <td><input class="input input-sm" type="date" name="e${i}" style="width:150px" aria-label="Tanggal expired"></td>
    <td><button type="button" class="btn btn-ghost btn-sm btn-icon" data-rm aria-label="Hapus baris">${icon('trash', 16)}</button></td></tr>`;
  let n = 0; const init = prefill?.length ? prefill : [{}, {}];
  const sp0 = prefill?.find((x) => x.SupplierID)?.SupplierID || '';
  let foto = null; let fotoBlob = null;
  modal({ title: 'Catat belanja (nota digital)', wide: true, submitLabel: 'Simpan nota', body: `
    <div class="form-grid">${field('Supplier', `<select class="input" name="SupplierID" data-search aria-label="Supplier"><option value="">Pilih supplier…</option>${options(D().MsSupplier, sp0, 'SupplierID', (s) => s.SupplierNama)}</select>`)}
      ${field('Tanggal beli', `<input class="input" type="date" name="TanggalBeli" value="${t}" max="${t}">`)}
      ${field('Foto nota', `<input class="input" type="file" name="foto" accept="image/*" capture="environment" style="padding:6px">`, 'JPG/PNG, maks. 5 MB — langsung dari kamera HP')}
      ${field('Catatan', `<input class="input" name="Catatan" placeholder="opsional">`)}</div>
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Bahan</th><th class="num">Jumlah</th><th>Satuan</th><th class="num">= gram</th><th class="num">Harga total (Rp)</th><th class="num">Harga/g</th><th>Expired</th><th></th></tr></thead>
      <tbody data-lines>${init.map((pf) => line(n++, pf)).join('')}</tbody></table></div>
    <div class="row"><button type="button" class="btn btn-sm" data-add>${icon('plus', 16)}Tambah baris</button><span class="right">Total nota: <b class="num" data-total style="font-size:18px">Rp0</b></span></div>
    <div class="small muted">Konversi otomatis: kg × 1.000; liter/ml memakai berat jenis bahan; pcs memakai berat per pcs (mis. telur 60 g). Tiap baris menjadi 1 batch stok + 1 mutasi <span class="mono">masuk_beli</span>.</div>
    <div data-preview></div>`,
  onMount(f) {
    const recalc = () => { let tot = 0; $$('[data-line]', f).forEach((tr) => {
      const b = st.bahan($('[name^=b]', tr).value); const g = b ? st.keGram(b, $('[name^=q]', tr).value, $('[name^=u]', tr).value) : 0; const h = Number($('[name^=h]', tr).value) || 0;
      $('[data-gram]', tr).textContent = g ? st.fmtN(g) + ' g' : (b && $('[name^=u]', tr).value === 'pcs' && !b.GramPerPcs ? 'isi berat/pcs' : '–');
      $('[data-hpg]', tr).textContent = g && h ? st.fmtRpG(h / g) : '–'; tot += h; });
      $('[data-total]', f).textContent = st.fmtRp(tot); };
    const bind = () => $$('[data-line]', f).forEach((tr) => {
      $('[name^=b]', tr).onchange = () => { const b = st.bahan($('[name^=b]', tr).value); const e = $('[name^=e]', tr); if (b && !e.value) e.value = st.addDays(f.TanggalBeli.value, b.MasaSimpanHari || 30); recalc(); };
      $$('input,select', tr).forEach((i) => i.addEventListener('input', recalc));
      $('[data-rm]', tr).onclick = () => { if ($$('[data-line]', f).length > 1) { tr.remove(); recalc(); } };
      $('[name^=b]', tr).dispatchEvent(new Event('change'));
    });
    $('[data-add]', f).onclick = () => { $('[data-lines]', f).insertAdjacentHTML('beforeend', line(n++)); bind(); };
    f.foto.onchange = () => { const file = f.foto.files[0]; if (!file) return; if (file.size > 5 * 1024 * 1024) { toast('Foto maksimal 5 MB.', 'err'); f.foto.value = ''; return; }
      const img = new Image(); const url = URL.createObjectURL(file); img.onload = () => { const c = document.createElement('canvas'); const s = Math.min(1, 900 / Math.max(img.width, img.height)); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); foto = c.toDataURL('image/jpeg', 0.7); c.toBlob((b) => (fotoBlob = b), 'image/jpeg', 0.75);
        $('[data-preview]', f).innerHTML = `<div class="row"><img class="thumb" style="width:88px;height:88px" src="${foto}" alt="Pratinjau nota"><span class="small muted">Foto dikompres lalu disimpan di Supabase Storage (privat); kolom FotoNotaUrl berisi path-nya.</span></div>`; }; img.src = url; };
    bind(); recalc();
  },
  async onSubmit(f) {
    const lines = $$('[data-line]', f).map((tr) => ({ BahanID: $('[name^=b]', tr).value, qty: $('[name^=q]', tr).value, satuan: $('[name^=u]', tr).value, hargaTotal: $('[name^=h]', tr).value, TanggalExpired: $('[name^=e]', tr).value }));
    if (lines.some((l) => l.BahanID && Number(l.qty) > 0 && l.hargaTotal === '')) throw new Error('Isi harga total tiap baris bahan.');
    if (!f.SupplierID.value) throw new Error('Pilih supplier.');
    const path = fotoBlob ? await st.uploadNota(fotoBlob) : null;
    const pb = st.catatBelanja({ SupplierID: f.SupplierID.value, TanggalBeli: f.TanggalBeli.value, Catatan: f.Catatan.value, FotoNotaUrl: path, lines }, userId());
    toast(`Nota ${pb.PembelianID} tersimpan · ${st.fmtRp(pb.TotalBiaya)}. HPP produk diperbarui.`);
  } });
}

function notaModal(id) {
  const p = st.byId('PembelianBahan', id); const bs = D().BatchBahan.filter((b) => b.PembelianID === id);
  modal({ title: `Nota ${id}`, wide: true, cancelLabel: 'Tutup', body: `<div class="form-grid small"><div><div class="muted">Supplier</div><b>${esc(st.supplier(p.SupplierID).SupplierNama)}</b></div><div><div class="muted">Tanggal</div><b>${st.fmtTgl(p.TanggalBeli)}</b></div><div><div class="muted">Total</div><b>${st.fmtRp(p.TotalBiaya)}</b></div><div><div class="muted">Dicatat oleh</div><b>${esc(st.byId('MsUser', p.UserID)?.UserNama || '')}</b></div></div>
    ${p.FotoNotaUrl ? `<img data-nota-img="${esc(p.FotoNotaUrl)}" alt="Foto nota" style="max-width:100%;max-height:360px;border-radius:12px;border:1px solid var(--border)">` : '<div class="alert alert-info">' + icon('info') + 'Tidak ada foto nota.</div>'}
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Batch</th><th>Bahan</th><th class="num">Qty awal</th><th class="num">Sisa</th><th class="num">Harga/g</th><th>Expired</th><th>Status</th></tr></thead><tbody>
    ${bs.map((b) => `<tr><td class="mono">${b.BatchBahanID}</td><td>${esc(st.bahan(b.BahanID).BahanNama)}</td><td class="num">${st.fmtG(b.QtyAwalGram)}</td><td class="num">${st.fmtG(b.QtySisaGram)}</td><td class="num">${st.fmtRpG(b.HargaPerGram)}</td><td>${st.fmtTgl(b.TanggalExpired)}</td><td>${batchStatus(b)}</td></tr>`).join('')}</tbody></table></div>`, onMount: (f) => hydrateNota(f) });
}
const batchStatus = (b) => badge(b.StatusBatch, b.StatusBatch === 'tersedia' ? 'b-green' : b.StatusBatch === 'expired' ? 'b-red' : 'b-gray');

function batchModal(bahanId) {
  const b = st.bahan(bahanId);
  const bs = D().BatchBahan.filter((x) => x.BahanID === bahanId).sort((a, c) => (a.StatusBatch === 'tersedia' ? -1 : 1) - (c.StatusBatch === 'tersedia' ? -1 : 1) || a.TanggalExpired.localeCompare(c.TanggalExpired)).slice(0, 14);
  const ids = new Set(D().BatchBahan.filter((x) => x.BahanID === bahanId).map((x) => x.BatchBahanID));
  const mut = D().MutasiStokBahan.filter((m) => ids.has(m.BatchBahanID)).sort((a, c) => c.TanggalOperasional.localeCompare(a.TanggalOperasional) || c.MutasiID.localeCompare(a.MutasiID)).slice(0, 12);
  const m = modal({ title: b.BahanNama, wide: true, cancelLabel: 'Tutup', body: `<div class="row">${badge(st.statusStok(b).label, st.statusStok(b).cls)}<span>Stok tersedia <b>${st.fmtG(st.stokTersedia(bahanId))}</b> · minimum ${st.fmtG(b.StokMinimum)}</span></div>
    <b>Batch (urutan FEFO)</b>
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Batch</th><th>Sumber</th><th>Masuk</th><th>Expired</th><th>Sisa / awal</th><th class="num">Harga/g</th><th>Status</th><th></th></tr></thead><tbody>
    ${bs.map((x) => `<tr><td class="mono">${x.BatchBahanID}</td><td class="small">${x.Sumber === 'pembelian' ? 'Beli ' + (x.PembelianID || '') : 'Masak isian'}</td><td>${st.fmtTglS(x.TanggalMasuk)}</td><td>${st.fmtTglS(x.TanggalExpired)}</td>
      <td style="min-width:140px"><div class="small num">${st.fmtG(x.QtySisaGram)} / ${st.fmtG(x.QtyAwalGram)}</div><div class="progress"><span style="width:${x.QtySisaGram / x.QtyAwalGram * 100}%"></span></div></td>
      <td class="num">${st.fmtRpG(x.HargaPerGram)}</td><td>${batchStatus(x)}</td><td>${x.StatusBatch !== 'habis' || x.QtySisaGram > 0 ? `<button type="button" class="btn btn-sm" data-adj="${x.BatchBahanID}">Sesuaikan</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <b>Mutasi terakhir</b>
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Mutasi</th><th>Tanggal</th><th>Batch</th><th>Jenis</th><th class="num">Gram</th><th>Catatan</th></tr></thead><tbody>
    ${mut.map((x) => `<tr><td class="mono">${x.MutasiID}</td><td>${st.fmtTglS(x.TanggalOperasional)}</td><td class="mono">${x.BatchBahanID}</td><td>${badge(x.JenisMutasi, x.QtyGram > 0 ? 'b-green' : 'b-gray')}</td><td class="num ${x.QtyGram > 0 ? 'pos' : 'neg'}">${x.QtyGram > 0 ? '+' : ''}${st.fmtN(x.QtyGram)}</td><td class="small">${esc(x.Catatan || '')}</td></tr>`).join('')}</tbody></table></div>`,
  onMount(f, close) { $$('[data-adj]', f).forEach((btn) => btn.onclick = () => { close(); adjModal(btn.dataset.adj); }); } });
  return m;
}
function adjModal(batchId) {
  const b = st.byId('BatchBahan', batchId);
  modal({ title: `Penyesuaian stok ${batchId}`, submitLabel: 'Simpan penyesuaian', body: `<p class="small muted">${esc(st.bahan(b.BahanID).BahanNama)} · sisa sistem ${st.fmtG(b.QtySisaGram)} dari ${st.fmtG(b.QtyAwalGram)}</p>
    <div class="form-grid">${field('Sisa hasil hitung fisik (gram)', `<input class="input num" type="number" min="0" max="${b.QtyAwalGram}" step="1" name="v" value="${b.QtySisaGram}">`)}
    ${field('Alasan', `<select class="input" name="a"><option>Stock opname</option><option>Tumpah / rusak</option><option>Dibuang: expired</option><option>Koreksi input</option></select>`)}</div>`,
  onSubmit(f) { st.penyesuaian(batchId, f.v.value, f.a.value); toast('Penyesuaian dicatat sebagai mutasi penyesuaian.'); } });
}

// ============================== KATALOG & HPP ==============================
function hppBulanan(produkId, bulan = 12) {
  const r = st.resepAktif(produkId); if (!r) return [];
  const det = st.detailResep(r.ResepID); const out = []; const t = new Date(T() + 'T00:00:00');
  const avg = (bid, a, b) => { const xs = D().BatchBahan.filter((x) => x.BahanID === bid && x.Sumber === 'pembelian' && x.TanggalMasuk >= a && x.TanggalMasuk <= b); return xs.length ? xs.reduce((s, x) => s + x.HargaPerGram, 0) / xs.length : null; };
  const last = {};
  for (let i = bulan - 1; i >= 0; i--) {
    const s = new Date(t.getFullYear(), t.getMonth() - i, 1); const e = new Date(s.getFullYear(), s.getMonth() + 1, 0); const a = st.iso(s), b = st.iso(e);
    const price = (bid) => { const bb = st.bahan(bid); if (bb.TipeBahan === 'isian') { const k = st.komposisiIsian(bid); return k.reduce((x, rr) => x + rr.TakaranBahanGram * price(rr.BahanMentahID), 0) / (k[0]?.HasilIsianGram || 1); } const v = avg(bid, a, b); if (v != null) last[bid] = v; return last[bid] ?? st.hargaPerGram(bid); };
    out.push({ x: a, y: det.reduce((sum, d) => sum + d.QtyPerResepGram * price(d.BahanID), 0) / r.HasilPerResepPcs });
  }
  return out;
}
export function katalog() {
  const tabs = [['produk', 'croissant', 'Produk & resep roti'], ['isian', 'flame', 'Resep isian']];
  let body = '';
  if (S.katalogTab === 'produk') {
    const ps = D().MsProduk; S.hppProduk ||= ps[0].ProdukID;
    const tr = hppBulanan(S.hppProduk);
    body = `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${ps.map((p) => { const m = st.margin(p.ProdukID); const r = st.resepAktif(p.ProdukID);
      return `<button class="card" style="text-align:left;cursor:pointer;padding:18px;border-width:1px" data-prod="${p.ProdukID}"><div class="row"><span class="kpi-icon">${icon('croissant', 16)}</span><b style="font-size:15px">${esc(p.ProdukNama)}</b>${p.IsActive ? '' : badge('nonaktif', 'b-gray')}</div>
        <div class="row" style="margin-top:14px;align-items:flex-end"><div><div class="small muted">Harga jual</div><div class="num" style="font-size:20px;font-weight:700">${st.fmtRp(p.HargaJual)}</div></div><div class="right" style="text-align:right"><div class="small muted">HPP / pcs</div><div class="num" style="font-size:20px;font-weight:700">${st.fmtRp(m.hpp)}</div></div></div>
        <div class="row" style="margin-top:10px"><span class="small muted">Margin ${st.fmtRp(m.rp)}</span><span class="right">${marginBadge(m.pct)}</span></div>
        <div class="progress ${m.pct >= D().meta.settings.marginWarn ? 'ok' : ''}" style="margin-top:8px"><span style="width:${Math.max(0, Math.min(100, m.pct))}%"></span></div>
        <div class="small muted" style="margin-top:10px">1 resep = ${r?.HasilPerResepPcs ?? '–'} pcs · ${r ? st.detailResep(r.ResepID).length : 0} bahan · simpan ${p.MasaSimpanHari} hari</div></button>`; }).join('')}</div>
      <div class="grid grid-main">${card('Tren HPP per pcs (12 bulan)', 'chart', `<div class="toolbar" style="margin-bottom:10px"><select class="input input-sm" style="width:220px" data-hp data-search aria-label="Produk">${options(ps, S.hppProduk, 'ProdukID', (p) => p.ProdukNama)}</select><span class="small muted">rata-rata harga beli per bulan × takaran resep aktif</span></div>
        ${lineChart({ seriesList: [{ name: 'HPP/pcs', color: '#6E3A1C', points: tr }], fmt: (v) => st.fmtRp(v), xLabels: (x) => new Date(x + 'T00:00:00').toLocaleDateString('id-ID', { month: 'short' }) })}`)}
      ${card('Pengaturan HPP', 'scale', `<div class="stack"><div class="field"><label>Harga per gram acuan</label><div class="seg" role="group">${[['rata', 'Rata-rata batch tersedia'], ['terakhir', 'Harga beli terakhir']].map(([v, l]) => `<button type="button" data-ha="${v}" class="${D().meta.settings.hargaAcuan === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <span class="help">Rata-rata tertimbang sisa gram per batch (default) mengikuti FEFO; harga terakhir lebih cepat menangkap kenaikan.</span></div>
        <div class="form-grid">${field('Margin oranye di bawah (%)', `<input class="input num input-sm" type="number" data-set="marginWarn" value="${D().meta.settings.marginWarn}">`)}${field('Margin merah di bawah (%)', `<input class="input num input-sm" type="number" data-set="marginDanger" value="${D().meta.settings.marginDanger}">`)}</div>
        <div class="alert alert-info">${icon('info')}<div>HPP dihitung ulang setiap ada belanja baru, masak isian, atau perubahan resep — tidak perlu tombol hitung.</div></div>
        <button class="btn" data-newprod>${icon('plus', 16)}Produk baru</button></div>`)}</div>`;
  } else {
    const isi = D().MsBahanBaku.filter((b) => b.TipeBahan === 'isian');
    body = `<div class="grid grid-2">${isi.map((b) => { const k = st.komposisiIsian(b.BahanID); const hasil = k[0]?.HasilIsianGram || 0; const harga = st.hargaIsianDariResep(b.BahanID);
      const dipakai = D().ResepProdukDetail.filter((d) => d.BahanID === b.BahanID).map((d) => st.produk(st.byId('ResepProduk', d.ResepID).ProdukID).ProdukNama);
      return card(b.BahanNama, 'flame', `<div class="table-wrap"><table><thead><tr><th>Bahan mentah</th><th class="num">Takaran</th><th class="num">Harga/g</th><th class="num">Biaya</th></tr></thead><tbody>
        ${k.map((r) => `<tr><td>${esc(st.bahan(r.BahanMentahID).BahanNama)}</td><td class="num">${st.fmtN(r.TakaranBahanGram)} g</td><td class="num">${st.fmtRpG(st.hargaPerGram(r.BahanMentahID))}</td><td class="num">${st.fmtRp(r.TakaranBahanGram * st.hargaPerGram(r.BahanMentahID))}</td></tr>`).join('')}
        <tr><td><b>Hasil isian</b></td><td class="num"><b>${st.fmtN(hasil)} g</b></td><td class="num"><b>${st.fmtRpG(harga)}</b></td><td class="num"><b>${st.fmtRp(harga * hasil)}</b></td></tr></tbody></table></div>
        <div class="card-body small muted">Dipakai di: ${dipakai.map(esc).join(', ') || '–'} · masa simpan ${b.MasaSimpanHari} hari</div>`, { flush: true, actions: `<button class="btn btn-sm" data-isian="${b.BahanID}">${icon('edit', 15)}Ubah</button>` }); }).join('')}</div>`;
  }
  return {
    title: 'Katalog Roti & Resep (HPP)', sub: 'Takaran per resep, HPP & margin otomatis mengikuti harga bahan terbaru',
    body: `<div class="tabs" role="tablist">${tabs.map(([k, ic, l]) => `<button role="tab" aria-selected="${S.katalogTab === k}" class="${S.katalogTab === k ? 'on' : ''}" data-tab="${k}">${icon(ic, 16)}${l}</button>`).join('')}</div>${body}`,
    mount(root) {
      $$('[data-tab]', root).forEach((b) => b.onclick = () => { S.katalogTab = b.dataset.tab; rerender(); });
      $$('[data-prod]', root).forEach((b) => b.onclick = () => resepModal(b.dataset.prod));
      $$('[data-isian]', root).forEach((b) => b.onclick = () => isianModal(b.dataset.isian));
      $$('[data-ha]', root).forEach((b) => b.onclick = () => st.setSetting('hargaAcuan', b.dataset.ha));
      $$('[data-set]', root).forEach((i) => i.onchange = () => st.setSetting(i.dataset.set, Number(i.value)));
      const hp = $('[data-hp]', root); if (hp) hp.onchange = () => { S.hppProduk = hp.value; rerender(); };
      $('[data-newprod]', root)?.addEventListener('click', () => masterModal('MsProduk'));
      bindTips(root);
    },
  };
}

function resepModal(produkId) {
  const p = st.produk(produkId); const r = st.resepAktif(produkId); const det = r ? st.detailResep(r.ResepID) : [];
  const allB = D().MsBahanBaku;
  const line = (i, d = {}) => `<tr data-line><td><select class="input input-sm" name="b${i}" aria-label="Bahan" data-search><option value="">Pilih…</option>${options(allB, d.BahanID || '', 'BahanID', (b) => b.BahanNama + (b.TipeBahan === 'isian' ? ' (isian)' : ''))}</select></td>
    <td><input class="input input-sm num" type="number" min="0" step="1" name="g${i}" value="${d.QtyPerResepGram ?? ''}" style="width:90px" aria-label="Gram per resep"></td>
    <td class="num small" data-hpg></td><td class="num small" data-biaya></td><td style="min-width:90px"><div class="progress"><span data-porsi style="width:0"></span></div></td>
    <td><button type="button" class="btn btn-ghost btn-sm btn-icon" data-rm aria-label="Hapus">${icon('trash', 16)}</button></td></tr>`;
  let n = 0;
  modal({ title: `Resep & HPP — ${p.ProdukNama}`, wide: true, submitLabel: 'Simpan resep & harga', body: `
    <div class="form-grid">${field('Harga jual (Rp)', `<input class="input num" type="number" min="0" step="500" name="harga" value="${p.HargaJual}">`)}
      ${field('Hasil per resep (pcs)', `<input class="input num" type="number" min="1" step="1" name="hasil" value="${r?.HasilPerResepPcs || 20}">`)}
      ${field('Simulasi kenaikan harga bahan', `<div class="row"><input type="range" min="-20" max="40" step="5" value="0" name="sim" style="flex:1" aria-label="Simulasi harga bahan"><b class="num" data-simv style="width:48px;text-align:right">0%</b></div>`, 'sementara, tidak disimpan')}</div>
    <div class="table-wrap" style="border:1px solid var(--border);border-radius:12px"><table><thead><tr><th>Bahan</th><th class="num">Gram / resep</th><th class="num">Harga/g</th><th class="num">Biaya / resep</th><th>Porsi HPP</th><th></th></tr></thead><tbody data-lines>${(det.length ? det : [{}]).map((d) => line(n++, d)).join('')}</tbody></table></div>
    <div class="row"><button type="button" class="btn btn-sm" data-add>${icon('plus', 16)}Tambah bahan</button></div>
    <div class="kpis" data-sum></div>
    ${field('Catatan cara buat (tampil di Mode Dapur)', `<textarea class="input" name="cat">${esc(r?.Catatan || '')}</textarea>`)}
    <label class="row small"><input type="checkbox" name="versi"> Simpan sebagai versi resep baru (resep lama dinonaktifkan, catatan HPP & produksi lama tetap utuh)</label>
    ${r && D().ProduksiBatch.some((b) => b.ResepID === r.ResepID) ? `<div class="small muted">${icon('info', 14)} Resep ${r.ResepID} sudah dipakai produksi — perubahan takaran otomatis menjadi versi baru.</div>` : ''}`,
  onMount(f) {
    const calc = () => { const sim = 1 + Number(f.sim.value) / 100; $('[data-simv]', f).textContent = (f.sim.value > 0 ? '+' : '') + f.sim.value + '%';
      const rows = $$('[data-line]', f).map((tr) => { const id = $('[name^=b]', tr).value; const g = Number($('[name^=g]', tr).value) || 0; const h = id ? st.hargaPerGram(id) * sim : 0; return { tr, biaya: g * h, h }; });
      const tot = rows.reduce((s, x) => s + x.biaya, 0);
      rows.forEach(({ tr, biaya, h }) => { $('[data-hpg]', tr).textContent = h ? st.fmtRpG(h) : '–'; $('[data-biaya]', tr).textContent = biaya ? st.fmtRp(biaya) : '–'; $('[data-porsi]', tr).style.width = tot ? (biaya / tot * 100) + '%' : 0; $('[data-porsi]', tr).parentElement.title = tot ? st.fmtPct(biaya / tot * 100) : ''; });
      const hasil = Number(f.hasil.value) || 1; const hpp = tot / hasil; const hj = Number(f.harga.value) || 0; const mp = hj ? (hj - hpp) / hj * 100 : 0;
      $('[data-sum]', f).innerHTML = kpi('HPP per resep', 'layers', st.fmtRp(tot)) + kpi('HPP per pcs', 'scale', st.fmtRp(hpp)) + kpi('Margin per pcs', 'coins', st.fmtRp(hj - hpp), marginBadge(mp), mp < D().meta.settings.marginDanger ? 'danger' : mp < D().meta.settings.marginWarn ? 'warn' : 'ok'); };
    const bind = () => $$('[data-line]', f).forEach((tr) => { $$('input,select', tr).forEach((i) => i.oninput = calc); $('[name^=b]', tr).onchange = calc; $('[data-rm]', tr).onclick = () => { tr.remove(); calc(); }; });
    $('[data-add]', f).onclick = () => { $('[data-lines]', f).insertAdjacentHTML('beforeend', line(n++)); bind(); calc(); };
    [f.harga, f.hasil, f.sim].forEach((i) => i.oninput = calc); bind(); calc();
  },
  onSubmit(f) {
    const lines = $$('[data-line]', f).map((tr) => ({ BahanID: $('[name^=b]', tr).value, gram: $('[name^=g]', tr).value }));
    const ids = lines.filter((l) => l.BahanID).map((l) => l.BahanID); if (new Set(ids).size !== ids.length) throw new Error('Bahan yang sama muncul dua kali (uq_resep_produk_bahan).');
    if (!lines.some((l) => l.BahanID && Number(l.gram) > 0)) throw new Error('Resep minimal punya satu bahan.');
    const hasil = parseInt(f.hasil.value, 10); if (!(hasil > 0)) throw new Error('Hasil per resep harus > 0.');
    p.HargaJual = Number(f.harga.value) || 0;
    const res = st.simpanResep(r.ResepID, { HasilPerResepPcs: hasil, Catatan: f.cat.value, lines }, f.versi.checked);
    toast(res.versiBaru ? `Resep versi baru ${res.resep.ResepID} aktif.` : 'Resep & harga tersimpan.');
  } });
}

function isianModal(isianId) {
  const b = st.bahan(isianId); const k = st.komposisiIsian(isianId); const mentah = D().MsBahanBaku.filter((x) => x.TipeBahan === 'mentah');
  const line = (i, r = {}) => `<tr data-line><td><select class="input input-sm" name="b${i}" aria-label="Bahan mentah" data-search>${'<option value="">Pilih…</option>' + options(mentah, r.BahanMentahID || '', 'BahanID', (x) => x.BahanNama)}</select></td><td><input class="input input-sm num" type="number" min="0" name="g${i}" value="${r.TakaranBahanGram ?? ''}" style="width:100px"></td><td><button type="button" class="btn btn-ghost btn-sm btn-icon" data-rm aria-label="Hapus">${icon('trash', 16)}</button></td></tr>`;
  let n = 0;
  modal({ title: `Resep isian — ${b.BahanNama}`, submitLabel: 'Simpan', body: `${field('Hasil isian per resep (gram)', `<input class="input num" type="number" min="1" name="hasil" value="${k[0]?.HasilIsianGram || 1000}">`)}
    <table><thead><tr><th>Bahan mentah</th><th class="num">Takaran (g)</th><th></th></tr></thead><tbody data-lines>${(k.length ? k : [{}]).map((r) => line(n++, r)).join('')}</tbody></table>
    <button type="button" class="btn btn-sm" data-add style="align-self:flex-start">${icon('plus', 16)}Tambah bahan</button>`,
  onMount(f) { const bind = () => $$('[data-rm]', f).forEach((x) => x.onclick = () => x.closest('tr').remove()); $('[data-add]', f).onclick = () => { $('[data-lines]', f).insertAdjacentHTML('beforeend', line(n++)); bind(); }; bind(); },
  onSubmit(f) { const lines = $$('[data-line]', f).map((tr) => ({ BahanID: $('select', tr).value, gram: $('input', tr).value })); if (!(Number(f.hasil.value) > 0)) throw new Error('Hasil harus > 0.');
    const ids = lines.filter((l) => l.BahanID).map((l) => l.BahanID); if (new Set(ids).size !== ids.length) throw new Error('Bahan yang sama muncul dua kali.');
    st.simpanResepIsian(isianId, f.hasil.value, lines); toast('Resep isian tersimpan — HPP roti terkait diperbarui.'); } });
}

// ============================== LAPORAN & ANALITIK ==============================
export function laporan() {
  const t = T(); const tabs = [['ringkasan', 'chart', 'Omzet vs biaya'], ['hariraya', 'sparkle', 'Analitik hari raya']];
  let body = '';
  if (S.lapTab === 'ringkasan') {
    const per = { '30': [st.addDays(t, -29), t], '90': [st.addDays(t, -89), t], bulan: [t.slice(0, 8) + '01', t], '365': [st.addDays(t, -364), t] }[S.lapPeriode];
    const r = st.ringkasan(...per); const len = st.diffDays(per[1], per[0]) + 1; const rp = st.ringkasan(st.addDays(per[0], -len), st.addDays(per[0], -1));
    const ser = st.seriBulanan(12, t);
    const top = Object.entries(r.perProduk).map(([id, v]) => ({ label: st.produk(id).ProdukNama, value: v.omzet, sub: `${st.fmtN(v.pcs)} pcs terjual` })).sort((a, b) => b.value - a.value);
    const mitra = Object.entries(r.perMitra).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.omzet - a.omzet);
    body = `<div class="row"><div class="seg" role="group" aria-label="Periode">${[['30', '30 hari'], ['90', '90 hari'], ['bulan', 'Bulan ini'], ['365', '12 bulan']].map(([v, l]) => `<button type="button" data-per="${v}" class="${S.lapPeriode === v ? 'on' : ''}">${l}</button>`).join('')}</div><span class="small muted">${st.fmtTgl(per[0])} – ${st.fmtTgl(per[1])} · dibanding periode sebelumnya</span><button class="btn btn-sm right" data-csv>${icon('upload', 15)}Ekspor CSV</button></div>
      <div class="kpis-wrap"><div class="kpis">${kpi('Omzet', 'coins', st.fmtRpK(r.omzet), delta(r.omzet, rp.omzet), 'ok')}${kpi('Biaya belanja', 'receipt', st.fmtRpK(r.belanja), delta(r.belanja, rp.belanja), 'warn')}
        ${kpi('HPP terjual', 'scale', st.fmtRpK(r.hpp), 'biaya bahan roti yang terjual')}${kpi('Laba kotor', 'up', st.fmtRpK(r.laba), `margin ${st.fmtPct(r.marginPct)}`, 'ok')}
        ${kpi('Bahan terbuang', 'trash', st.fmtRpK(r.terbuang), 'batch expired yang dibuang', r.terbuang ? 'danger' : 'ok')}</div></div>
      ${card('Omzet vs biaya belanja per bulan', 'chart', `${legend([['#6E3A1C', 'Omzet'], ['#C8894B', 'Biaya belanja'], ['#4A6FA5', 'Margin kotor % (sumbu kanan)']])}${barChart({ data: ser, series: [{ key: 'omzet', name: 'Omzet', color: '#6E3A1C' }, { key: 'belanja', name: 'Biaya belanja', color: '#C8894B' }], fmt: (v, full) => (full ? st.fmtRp(v) : st.fmtRpK(v)), line: { key: 'margin', name: 'Margin kotor', color: '#4A6FA5' }, height: 290 })}
        <div class="small muted">Biaya belanja dicatat saat nota dibeli (kas keluar), sedangkan HPP dihitung saat roti terjual — keduanya tidak selalu sama per bulan.</div>`, { hint: '12 bulan terakhir' })}
      <div class="grid grid-3">
        ${card('Omzet per produk', 'croissant', top.length ? hbar(top, st.fmtRp) : empty('Belum ada penjualan.'))}
        ${card('Omzet per kanal', 'store', hbar([{ label: 'Pesanan online', value: r.online, sub: st.fmtPct(r.omzet ? r.online / r.omzet * 100 : 0) }, { label: 'Titip jual', value: r.titip, sub: st.fmtPct(r.omzet ? r.titip / r.omzet * 100 : 0) }], st.fmtRp, '#4A6FA5'))}
        ${card('Mitra titip jual', 'truck', mitra.length ? `<div class="table-wrap"><table><thead><tr><th>Mitra</th><th class="num">Terjual</th><th class="num">Retur</th></tr></thead><tbody>${mitra.map((m) => { const rr = m.titip ? m.retur / m.titip * 100 : 0; return `<tr><td><b>${esc(st.pihak(m.id).PihakNama)}</b><span class="sub">${st.fmtRp(m.omzet)}</span></td><td class="num">${st.fmtN(m.terjual)}<span class="sub">dari ${st.fmtN(m.titip)}</span></td><td class="num">${badge(st.fmtPct(rr), rr > 20 ? 'b-red' : rr > 12 ? 'b-orange' : 'b-green')}</td></tr>`; }).join('')}</tbody></table></div>` : empty('Belum ada titip jual.'), { flush: true })}
      </div>`;
    var csv = () => { const rows = [['Produk', 'Pcs terjual', 'Omzet (Rp)'], ...Object.entries(r.perProduk).map(([id, v]) => [st.produk(id).ProdukNama, v.pcs, Math.round(v.omzet)]), [], ['Ringkasan', 'Nilai'], ['Omzet', Math.round(r.omzet)], ['Biaya belanja', Math.round(r.belanja)], ['HPP terjual', Math.round(r.hpp)], ['Laba kotor', Math.round(r.laba)]];
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((x) => x.join(';')).join('\n')], { type: 'text/csv' })); a.download = `laporan-nocca-${per[0]}_${per[1]}.csv`; a.click(); };
  } else {
    const upcoming = D().MsEventMusiman.filter((e) => e.TanggalSelesai >= t).sort((a, b) => a.TanggalMulai.localeCompare(b.TanggalMulai));
    const evs = upcoming.length ? upcoming : D().MsEventMusiman;
    if (!S.evId || !st.byId('MsEventMusiman', S.evId)) S.evId = evs[0]?.EventID;
    if (S.evGrowth == null) S.evGrowth = Math.round(st.pertumbuhanDefault(t));
    const kap = D().meta.settings.kapasitasPerKloter;
    const e = S.evId ? st.estimasiEvent(S.evId, S.evGrowth, kap) : null;
    if (!e) { body = empty('Belum ada event di Data Master.'); } else {
      const harian = st.seriHarianEvent(e.prev); const puncak = Math.max(0, ...e.hariRows.map((x) => x.kloter));
      const totalPcs = e.produkRows.reduce((s, x) => s + x.est, 0);
      body = `<div class="toolbar"><label class="row small"><span class="muted">Event</span><select class="input input-sm" style="width:200px" data-ev data-search aria-label="Event">${options(D().MsEventMusiman.slice().sort((a, b) => b.TanggalMulai.localeCompare(a.TanggalMulai)), S.evId, 'EventID', (x) => x.EventNama)}</select></label>
        <label class="row small"><span class="muted">Pertumbuhan</span><input class="input input-sm num" type="number" step="1" style="width:80px" value="${S.evGrowth}" data-gr aria-label="Pertumbuhan persen">%</label>
        <label class="row small"><span class="muted">Kapasitas / kloter</span><input class="input input-sm num" type="number" min="1" step="10" style="width:90px" value="${kap}" data-kap aria-label="Kapasitas per kloter">pcs</label>
        <span class="small muted">${st.fmtTgl(e.ev.TanggalMulai)} – ${st.fmtTgl(e.ev.TanggalSelesai)} · ${st.diffDays(e.ev.TanggalMulai, t) > 0 ? st.diffDays(e.ev.TanggalMulai, t) + ' hari lagi' : 'sedang/sudah berjalan'}</span></div>
        <div class="alert ${e.pakaiHistori ? 'alert-info' : 'alert-warn'}">${icon('info')}<div>${e.pakaiHistori ? `Dasar estimasi: <b>${esc(e.prev.EventNama)}</b> (${st.fmtTgl(e.prev.TanggalMulai)} – ${st.fmtTgl(e.prev.TanggalSelesai)}) × (1 + ${S.evGrowth}%). Pertumbuhan default = omzet 90 hari terakhir vs periode yang sama tahun lalu.` : '<b>Estimasi tanpa histori</b> — belum ada event sejenis sebelumnya, memakai rata-rata 4 minggu terakhir × pertumbuhan.'}</div></div>
        <div class="kpis-wrap"><div class="kpis">${kpi('Estimasi roti', 'croissant', `${st.fmtN(totalPcs)}<small>pcs</small>`, `${e.produkRows.reduce((s, x) => s + x.resep, 0)} resep`)}
          ${kpi('Bahan perlu dibeli', 'cart', st.fmtRpK(e.totalBiaya), `${e.bahanRows.filter((b) => b.kurang > 0).length} bahan, harga supplier termurah`, 'warn')}
          ${kpi('Puncak kloter / hari', 'flame', puncak || '–', puncak > 2 ? '<span class="neg">melebihi kapasitas 2 kloter</span>' : puncak === 2 ? 'buka 2 kloter' : 'cukup 1 kloter', puncak > 2 ? 'danger' : puncak === 2 ? 'blue' : 'ok')}</div></div>
        ${e.prev && harian.length ? card(`Penjualan harian di sekitar ${e.prev.EventNama}`, 'chart', `${legend([['#6E3A1C', 'Pcs dipesan (tahun lalu)'], ['#C8894B', 'Estimasi ' + e.ev.EventNama], ['rgba(200,137,75,.25)', 'Rentang event']])}
          ${lineChart({ seriesList: [{ name: 'Tahun lalu', color: '#6E3A1C', points: harian.map((h) => ({ x: h.t, y: h.pcs })) }, { name: 'Estimasi', color: '#C8894B', points: harian.map((h) => ({ x: h.t, y: Math.ceil(h.pcs * (1 + S.evGrowth / 100)) })) }], fmt: (v) => st.fmtN(v) + (v ? '' : ''), xLabels: (x) => st.fmtTglS(x), markX: [e.prev.TanggalMulai, e.prev.TanggalSelesai] })}`, { hint: 'H−14 s.d. H+3' }) : ''}
        <div class="grid grid-2">
          ${card('Estimasi per produk', 'croissant', `<div class="table-wrap"><table><thead><tr><th>Produk</th><th class="num">${e.pakaiHistori ? 'Event lalu' : 'Basis'}</th><th class="num">Estimasi pcs</th><th class="num">Resep</th></tr></thead><tbody>${e.produkRows.map((x) => `<tr><td>${esc(st.produk(x.ProdukID).ProdukNama)}</td><td class="num">${st.fmtN(x.lalu)}</td><td class="num"><b>${st.fmtN(x.est)}</b></td><td class="num">${x.resep}</td></tr>`).join('')}</tbody></table></div>`, { flush: true })}
          ${card('Jumlah kloter per hari', 'flame', e.hariRows.length ? `<div class="table-wrap"><table><thead><tr><th>Hari event</th><th class="num">Pcs lalu</th><th class="num">Estimasi</th><th class="num">Kloter</th></tr></thead><tbody>${e.hariRows.map((x) => `<tr><td>H${x.offset >= 0 ? '+' : ''}${x.offset} <span class="sub">${st.fmtTgl(st.addDays(e.ev.TanggalMulai, x.offset), { weekday: 'short', day: 'numeric', month: 'short' })}</span></td><td class="num">${x.lalu}</td><td class="num"><b>${x.est}</b></td><td class="num">${x.kloter > 2 ? badge(x.kloter + ' — lebih kapasitas', 'b-red') : kloterBadge(Math.max(1, x.kloter)).replace(/K(\d)/, '$1 kloter')}</td></tr>`).join('')}</tbody></table></div>` : empty('Butuh histori event sebelumnya.'), { flush: true, hint: `kapasitas ${kap} pcs/kloter` })}
        </div>
        ${card('Estimasi kebutuhan bahan (gram)', 'scale', `<div class="table-wrap"><table><thead><tr><th>Bahan mentah</th><th class="num">Estimasi kebutuhan</th><th class="num">Stok sekarang</th><th class="num">Perlu dibeli</th><th>Supplier termurah</th><th class="num">Estimasi biaya</th></tr></thead><tbody>
          ${e.bahanRows.map((b) => `<tr><td>${esc(st.bahan(b.BahanID).BahanNama)}</td><td class="num"><b>${st.fmtG(b.gram)}</b></td><td class="num">${st.fmtG(b.stok)}</td><td class="num">${b.kurang > 0 ? `<b>${st.fmtG(b.kurang)}</b>` : badge('cukup', 'b-green')}</td><td>${b.best ? esc(st.supplier(b.best.SupplierID).SupplierNama) + `<span class="sub">${st.fmtRpG(b.best.harga)}/g</span>` : '–'}</td><td class="num">${st.fmtRp(b.biaya)}</td></tr>`).join('')}
          <tr><td colspan="5"><b>Total estimasi belanja</b></td><td class="num"><b>${st.fmtRp(e.totalBiaya)}</b></td></tr></tbody></table></div>`, { flush: true, hint: 'isian sudah diturunkan ke bahan mentahnya' })}`;
    }
  }
  return {
    title: 'Laporan & Analitik Hari Raya', sub: 'Omzet vs biaya belanja, dan estimasi bahan & kloter menjelang hari raya',
    body: `<div class="tabs" role="tablist">${tabs.map(([k, ic, l]) => `<button role="tab" aria-selected="${S.lapTab === k}" class="${S.lapTab === k ? 'on' : ''}" data-tab="${k}">${icon(ic, 16)}${l}</button>`).join('')}</div>${body}`,
    mount(root) {
      $$('[data-tab]', root).forEach((b) => b.onclick = () => { S.lapTab = b.dataset.tab; rerender(); });
      $$('[data-per]', root).forEach((b) => b.onclick = () => { S.lapPeriode = b.dataset.per; rerender(); });
      $('[data-csv]', root)?.addEventListener('click', () => csv());
      const ev = $('[data-ev]', root); if (ev) ev.onchange = () => { S.evId = ev.value; rerender(); };
      const gr = $('[data-gr]', root); if (gr) gr.onchange = () => { S.evGrowth = Number(gr.value) || 0; rerender(); };
      const kp = $('[data-kap]', root); if (kp) kp.onchange = () => st.setSetting('kapasitasPerKloter', Math.max(1, Number(kp.value) || 1));
      bindTips(root);
    },
  };
}

// ============================== MODE DAPUR ==============================
export function dapur(isOwner) {
  const t = T(); const rk = st.rekapProduksi(t); const kb = st.kebutuhanBahan(rk);
  const isianHariIni = kb.isian;
  const body = `
    <div class="k-banner">${icon('eye', 18)} Mode baca saja — harga, supplier, omzet, dan data pelanggan disembunyikan. Diperbarui otomatis tiap 60 detik.</div>
    ${[1, 2].map((k) => { const g = rk.filter((x) => x.kloter === k); if (!g.length) return ''; return `<section><h2>${kloterBadge(k)} Kloter ${k} <span class="muted" style="font-size:16px;font-weight:500">${g.reduce((s, x) => s + x.target, 0)} pcs</span></h2>
      <div class="k-grid">${g.map((x) => `<button class="k-card ${x.sudah ? 'done' : ''}" data-resep="${x.ProdukID}|${x.jumlahResep}"><div class="row"><span class="k-name">${esc(st.produk(x.ProdukID).ProdukNama)}</span><span class="right">${x.sudah ? badge('Sudah dibuat', 'b-green') : badge('Belum', 'b-gray')}</span></div>
        <div class="k-big">${x.target} pcs</div><div class="k-meta">${x.jumlahResep} resep × ${x.resep?.HasilPerResepPcs} pcs · ketuk untuk takaran</div></button>`).join('')}</div></section>`; }).join('') || '<div class="k-banner">Tidak ada roti yang dijadwalkan hari ini.</div>'}
    <section><h2>${icon('flame', 22)} Isian hari ini</h2>${isianHariIni.length ? `<div class="k-grid">${isianHariIni.map((x) => { const k = st.komposisiIsian(x.BahanID); const masak = Math.ceil(x.masak / 100) * 100;
      return `<div class="k-card" style="cursor:default"><div class="row"><span class="k-name">${esc(st.bahan(x.BahanID).BahanNama)}</span><span class="right">${x.masak > 0 ? badge('Perlu dimasak', 'b-orange') : badge('Stok cukup', 'b-green')}</span></div>
        <div class="k-big">${x.masak > 0 ? st.fmtG(masak) : st.fmtG(x.butuh)}</div><div class="k-meta">${x.masak > 0 ? `butuh ${st.fmtG(x.butuh)}, stok ${st.fmtG(x.stok)}` : 'dipakai hari ini'}</div>
        ${x.masak > 0 ? `<table class="k-table" style="margin-top:10px"><tbody>${k.map((r) => `<tr><td>${esc(st.bahan(r.BahanMentahID).BahanNama)}</td><td class="num">${st.fmtN(Math.round(masak * r.TakaranBahanGram / r.HasilIsianGram))} g</td></tr>`).join('')}</tbody></table>` : ''}</div>`; }).join('')}</div>` : '<div class="k-banner">Tidak ada isian untuk hari ini.</div>'}</section>`;
  return {
    kitchen: true, body, isOwner,
    mount(root) { $$('[data-resep]', root).forEach((b) => b.onclick = () => { const [p, jr] = b.dataset.resep.split('|'); takaranModal(p, Number(jr)); }); },
  };
}
function takaranModal(produkId, jr) {
  const p = st.produk(produkId); const r = st.resepAktif(produkId);
  modal({ title: `Takaran ${p.ProdukNama}`, wide: true, cancelLabel: 'Tutup', body: `<div class="kitchen"><div class="k-banner" style="margin-bottom:14px">1 resep = <b>${r.HasilPerResepPcs} pcs</b> · hari ini <b>${jr} resep</b></div>
    <table class="k-table"><thead><tr><th>Bahan</th><th class="num">Per resep</th><th class="num">Total ${jr} resep</th></tr></thead><tbody>
    ${st.detailResep(r.ResepID).map((d) => `<tr><td>${esc(st.bahan(d.BahanID).BahanNama)}</td><td class="num" style="font-size:20px;color:var(--muted)">${st.fmtN(d.QtyPerResepGram)} g</td><td class="num">${st.fmtN(d.QtyPerResepGram * jr)} g</td></tr>`).join('')}</tbody></table>
    ${r.Catatan ? `<div class="k-banner" style="margin-top:14px;color:var(--text)"><b>Catatan:</b> ${esc(r.Catatan)}</div>` : ''}</div>` });
}

// ============================== DATA MASTER ==============================
const MASTER = {
  MsUser: { label: 'User', icon: 'lock', cols: [['UserID', 'ID'], ['UserNama', 'Nama'], ['Username', 'Username'], ['UserRole', 'Role', (v) => badge(v === 'owner' ? 'Owner' : 'Staf Dapur', v === 'owner' ? 'b-brown' : 'b-caramel')]],
    fields: [['UserNama', 'Nama', 'text', true], ['Username', 'Username', 'text', true], ['UserRole', 'Role', [['owner', 'Owner'], ['staf', 'Staf Dapur']]]] },
  MsSupplier: { label: 'Supplier', icon: 'store', cols: [['SupplierID', 'ID'], ['SupplierNama', 'Nama'], ['SupplierKontak', 'Kontak', (v) => waHtml(v)], ['SupplierAlamat', 'Alamat'], ['Catatan', 'Catatan']],
    fields: [['SupplierNama', 'Nama supplier', 'text', true], ['SupplierKontak', 'Kontak', 'text'], ['SupplierAlamat', 'Alamat', 'text'], ['Catatan', 'Catatan', 'text']] },
  MsBahanBaku: { label: 'Bahan baku & isian', icon: 'package', cols: [['BahanID', 'ID'], ['BahanNama', 'Nama'], ['TipeBahan', 'Tipe', (v) => badge(v, v === 'isian' ? 'b-caramel' : 'b-gray')], ['StokMinimum', 'Stok min (g)', (v) => st.fmtN(v)], ['MasaSimpanHari', 'Masa simpan', (v) => (v ? v + ' hari' : '–')], ['GramPerPcs', 'g / pcs', (v) => v || '–']],
    fields: [['BahanNama', 'Nama bahan', 'text', true], ['TipeBahan', 'Tipe', [['mentah', 'Bahan mentah'], ['isian', 'Isian (dimasak sendiri)']]], ['StokMinimum', 'Stok minimum (gram)', 'number'], ['MasaSimpanHari', 'Masa simpan default (hari)', 'number'], ['GramPerPcs', 'Berat per pcs (g) — untuk input pcs', 'number'], ['BeratJenis', 'Berat jenis (g/ml) — untuk input liter/ml', 'number']] },
  MsProduk: { label: 'Produk', icon: 'croissant', cols: [['ProdukID', 'ID'], ['ProdukNama', 'Nama'], ['HargaJual', 'Harga jual', (v) => st.fmtRp(v)], ['MasaSimpanHari', 'Masa simpan', (v) => v + ' hari'], ['IsActive', 'Status', (v) => (v ? badge('Aktif', 'b-green') : badge('Nonaktif', 'b-gray'))]],
    fields: [['ProdukNama', 'Nama produk', 'text', true], ['HargaJual', 'Harga jual (Rp)', 'number', true], ['MasaSimpanHari', 'Masa simpan (hari)', 'number'], ['IsActive', 'Status', [['true', 'Aktif'], ['false', 'Nonaktif']]]] },
  MsPelangganMitra: { label: 'Pelanggan & mitra', icon: 'truck', cols: [['PihakID', 'ID'], ['PihakNama', 'Nama'], ['TipePihak', 'Tipe', (v) => (v === 'mitra_titip_jual' ? badge('Mitra titip jual', 'b-brown') : badge('Pelanggan online', 'b-blue'))], ['NoWa', 'No. WA', (v) => waHtml(v)], ['Alamat', 'Alamat']],
    fields: [['PihakNama', 'Nama', 'text', true], ['TipePihak', 'Tipe', [['pelanggan_online', 'Pelanggan online'], ['mitra_titip_jual', 'Mitra titip jual']]], ['NoWa', 'No. WhatsApp', 'text'], ['Alamat', 'Alamat', 'text']] },
  MsEventMusiman: { label: 'Event hari raya', icon: 'calendar', cols: [['EventID', 'ID'], ['EventNama', 'Event'], ['TanggalMulai', 'Mulai', (v) => st.fmtTgl(v)], ['TanggalSelesai', 'Selesai', (v) => st.fmtTgl(v)], ['Catatan', 'Catatan']],
    fields: [['EventNama', 'Nama event (mis. Natal 2027)', 'text', true], ['TanggalMulai', 'Tanggal mulai', 'date', true], ['TanggalSelesai', 'Tanggal selesai', 'date', true], ['Catatan', 'Catatan', 'text']] },
};
const PK = { MsUser: 'UserID', MsSupplier: 'SupplierID', MsBahanBaku: 'BahanID', MsProduk: 'ProdukID', MsPelangganMitra: 'PihakID', MsEventMusiman: 'EventID' };
export function master() {
  const m = MASTER[S.masterTab]; const rows = D()[S.masterTab];
  return {
    title: 'Data Master', sub: 'User, supplier, bahan baku & isian, produk, pelanggan/mitra, event hari raya',
    body: `<div class="master-page"><div class="tabs master-tabs" role="tablist">${Object.entries(MASTER).map(([k, v]) => `<button role="tab" aria-selected="${S.masterTab === k}" class="${S.masterTab === k ? 'on' : ''}" data-tab="${k}">${icon(v.icon, 16)}${v.label}</button>`).join('')}</div>
      ${card(m.label, m.icon, `<div class="table-wrap"><table><thead><tr>${m.cols.map((c) => `<th>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>
        ${rows.map((r) => `<tr>${m.cols.map(([k, , f]) => `<td class="${k.endsWith('ID') ? 'mono' : ''}">${f ? f(r[k]) : esc(r[k] ?? '–')}</td>`).join('')}<td><div class="row" style="flex-wrap:nowrap"><button class="btn btn-sm" data-edit="${r[PK[S.masterTab]]}">${icon('edit', 15)}Ubah</button>${S.masterTab === 'MsUser' ? '' : `<button class="btn btn-sm btn-danger" data-del="${r[PK[S.masterTab]]}" aria-label="Hapus ${esc(r[PK[S.masterTab]])}">${icon('trash', 15)}Hapus</button>`}</div></td></tr>`).join('')}</tbody></table></div>`,
        { flush: true, hint: `${rows.length} data · tabel ${S.masterTab}`, actions: `<button class="btn btn-sm btn-primary" data-add>${icon('plus', 16)}Tambah</button>` })}
      ${S.masterTab === 'MsProduk' ? '<div class="small muted">Resep dan takaran produk diatur di menu Katalog Roti & Resep.</div>' : ''}</div>`,
    mount(root) {
      $$('[data-tab]', root).forEach((b) => b.onclick = () => { S.masterTab = b.dataset.tab; rerender(); });
      // tinggi topbar & baris tab → posisi sticky baris tab dan header tabel saat scroll
      const ukur = () => { const tb = document.querySelector('.topbar'); const tabs = $('.master-tabs', root);
        document.documentElement.style.setProperty('--tb-h', (tb?.offsetHeight || 0) + 'px'); document.documentElement.style.setProperty('--tabs-h', (tabs?.offsetHeight || 0) + 'px');
        const w = $('.table-wrap', root); if (w) { w.classList.remove('lebar'); if ($('table', w).scrollWidth > w.clientWidth + 1) w.classList.add('lebar'); } };
      ukur(); requestAnimationFrame(ukur);
      $('[data-add]', root).onclick = () => masterModal(S.masterTab);
      $$('[data-edit]', root).forEach((b) => b.onclick = () => masterModal(S.masterTab, b.dataset.edit));
      $$('[data-del]', root).forEach((b) => b.onclick = () => hapusMasterModal(S.masterTab, b.dataset.del));
    },
  };
}
function hapusMasterModal(table, id) {
  const m = MASTER[table]; const row = st.byId(table, id); const alasan = st.cekHapusMaster(table, id);
  const nama = row[m.cols[1][0]];
  if (alasan) { modal({ title: `Hapus ${m.label.toLowerCase()} ${id}`, cancelLabel: 'Tutup', body: `<div class="alert alert-warn">${icon('alert')}<div><b>${esc(nama)}</b> — ${esc(alasan)}</div></div>` }); return; }
  modal({ title: `Hapus ${m.label.toLowerCase()} ${id}`, danger: true, submitLabel: 'Hapus permanen',
    body: `<p>Hapus <b>${esc(nama)}</b> (<span class="mono">${id}</span>) dari tabel <span class="mono">${table}</span>? Data ini tidak bisa dikembalikan.</p>
      ${table === 'MsProduk' ? '<p class="small muted">Resep produk ini ikut terhapus.</p>' : ''}${table === 'MsEventMusiman' ? '<p class="small muted">Pesanan yang memakai event ini tetap ada; kolom event-nya dikosongkan.</p>' : ''}`,
    onSubmit: () => { st.hapusMaster(table, id); toast(`${nama} dihapus.`); } });
}
export function masterModal(table, id) {
  const m = MASTER[table]; const row = id ? st.byId(table, id) : {};
  modal({ title: `${id ? 'Ubah' : 'Tambah'} ${m.label.toLowerCase()}${id ? ' ' + id : ''}`, body: `<div class="form-grid">${m.fields.map(([k, l, type, req]) => field(l + (req ? ' *' : ''), Array.isArray(type)
      ? `<select class="input" name="${k}">${type.map(([v, t]) => `<option value="${v}" ${String(row[k]) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`
      : `<input class="input ${type === 'number' ? 'num' : ''}" type="${type}" name="${k}" value="${type === 'password' ? '' : esc(row[k] ?? '')}" ${req ? 'required' : ''} ${type === 'number' ? 'min="0" step="any"' : ''}>`)).join('')}</div>`,
  onSubmit(f) {
    const v = formData(f); const out = { ...(id ? { [PK[table]]: id } : {}) };
    for (const [k, l, type, req] of m.fields) {
      if (req && !String(v[k] ?? '').trim()) throw new Error(`${l} wajib diisi.`);
      out[k] = type === 'number' ? (v[k] === '' ? null : Number(v[k])) : k === 'IsActive' ? v[k] === 'true' : v[k];
    }
    if (table === 'MsUser') {
      if (D().MsUser.some((u) => u.Username === out.Username && u.UserID !== id)) throw new Error('Username sudah dipakai.');
      if (!id) throw new Error('Akun login baru dibuat di dashboard Supabase (Authentication -> Add user, email <username>@nocca.test), lalu tambahkan barisnya di tabel MsUser dengan AuthUserID akun itu.');
      if (!id) { const d = new Date(); out.CreatedAt = st.iso(d) + ' ' + d.toTimeString().slice(0, 8); }
    }
    if (table === 'MsEventMusiman' && out.TanggalSelesai < out.TanggalMulai) throw new Error('Tanggal selesai harus ≥ tanggal mulai (chk_event_rentang_tanggal).');
    if (table === 'MsBahanBaku') { if (D().MsBahanBaku.some((b) => b.BahanNama.toLowerCase() === out.BahanNama.toLowerCase() && b.BahanID !== id)) throw new Error('Nama bahan sudah ada.'); out.SatuanDasar = 'gram'; out.StokMinimum ??= 0; out.BeratJenis ??= 1; }
    if (table === 'MsProduk') { if (D().MsProduk.some((b) => b.ProdukNama.toLowerCase() === out.ProdukNama.toLowerCase() && b.ProdukID !== id)) throw new Error('Nama produk sudah ada.'); out.MasaSimpanHari ||= 3; if (!id) out.IsActive = out.IsActive ?? true; }
    st.simpanMaster(table, out);
    if (table === 'MsProduk' && !id) { const p = D().MsProduk[D().MsProduk.length - 1]; st.db.ResepProduk.push({ ResepID: st.nextId('ResepProduk'), ProdukID: p.ProdukID, HasilPerResepPcs: 20, IsAktif: true, Catatan: '' }); st.persist(); toast(`Produk ${p.ProdukID} dibuat — lengkapi resepnya di Katalog.`); }
    else toast('Data tersimpan.');
  } });
}

// rerender diinjeksi oleh app.js
export let rerender = () => {};
export const setRerender = (fn) => (rerender = fn);
