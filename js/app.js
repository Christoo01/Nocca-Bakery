import * as st from './store.js';
import { icon, logo, logoFull } from './icons.js';
import { esc, $, $$, toast, bindTips, modal } from './ui.js';
import * as pg from './pages.js';

const LOCK = 'nocca-login-lock';

const NAV = [
  ['dashboard', 'Dashboard Harian', 'dashboard', pg.dashboard],
  ['pesanan', 'Pesanan & Titip Jual', 'clipboard', pg.pesanan],
  ['produksi', 'Produksi & Isian', 'chef', pg.produksi],
  ['belanja', 'Belanja, Stok & Supplier', 'package', pg.belanja],
  ['katalog', 'Katalog Roti & Resep', 'croissant', pg.katalog],
  ['laporan', 'Laporan & Analitik', 'chart', pg.laporan],
];

const root = document.getElementById('app');
let refreshTimer;
let ready = false;

function loading(msg = 'Memuat data dari database…') {
  root.innerHTML = `<div style="min-height:100vh;display:grid;place-items:center"><div class="stack" style="align-items:center">${logoFull(200)}<div class="muted">${esc(msg)}</div></div></div>`;
}

function render() {
  if (!ready) return;
  clearInterval(refreshTimer);
  const u = st.currentUser;
  const route = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
  if (!u) { if (route !== 'login') { location.hash = '#/login'; return; } return renderLogin(); }
  const isOwner = u.UserRole === 'owner';
  if (route === 'login' || !route) { location.hash = isOwner ? '#/dashboard' : '#/dapur'; return; }
  // otorisasi per role. Data staf memang hanya berisi data Mode Dapur (RPC dapur_data + RLS di database).
  if (!isOwner && route !== 'dapur') { toast('Akses ditolak (403) — akun Staf Dapur hanya bisa membuka Mode Dapur.', 'err'); location.hash = '#/dapur'; return; }
  if (route === 'dapur') return renderKitchen(u, isOwner);
  const nav = NAV.find((n) => n[0] === route) || (route === 'master' ? ['master', 'Data Master', 'database', pg.master] : null);
  if (!nav) { location.hash = '#/dashboard'; return; }
  renderShell(u, nav);
}

function syncBadge() {
  const s = st.sync;
  if (st.offline) return `<span class="badge b-orange" title="Data contoh lokal, tidak tersimpan ke Supabase">${icon('info', 13)}<span class="lbl"> Mode offline</span></span>`;
  if (s.pending) return `<span class="badge b-caramel" title="Mengirim perubahan ke Supabase">${icon('refresh', 13)}<span class="lbl"> Menyimpan…</span></span>`;
  if (s.error) return `<span class="badge b-red" title="${esc(s.error)}">${icon('alert', 13)}<span class="lbl"> Gagal simpan</span></span>`;
  return `<span class="badge b-green" title="Semua perubahan tersimpan di Supabase">${icon('check', 13)}<span class="lbl"> Tersimpan</span></span>`;
}

function renderShell(u, [key, , , fn]) {
  const page = fn();
  const expCount = st.bahanMendekatiExpired().length + st.titipMendekatiExpired().length;
  const psCount = st.db.PesananHeader.filter((h) => h.TanggalKirimAmbil === st.todayStr() && h.StatusPesanan === 'dipesan').length;
  const counts = { dashboard: expCount, pesanan: psCount };
  const scrollY = window.scrollY; const keep = root.dataset.route === key;
  root.dataset.route = key;
  root.innerHTML = `<div class="app">
    <aside class="sidebar" id="sidebar" aria-label="Navigasi utama">
      <div class="brand">${logo(38)}<div><div class="brand-name">Nocca Bakery</div><div class="brand-sub">Manajemen Produksi</div></div></div>
      <nav class="nav">
        <div class="nav-label">Operasional</div>
        ${NAV.map(([k, l, ic]) => `<a href="#/${k}" class="${k === key ? 'active' : ''}" ${k === key ? 'aria-current="page"' : ''}>${icon(ic, 19)}<span>${l}</span>${counts[k] ? `<span class="badge-count" aria-label="${counts[k]} perlu perhatian">${counts[k]}</span>` : ''}</a>`).join('')}
        <div class="nav-label">Dapur & data</div>
        <a href="#/dapur">${icon('utensils', 19)}<span>Mode Dapur</span></a>
        <a href="#/master" class="${key === 'master' ? 'active' : ''}">${icon('database', 19)}<span>Data Master</span></a>
      </nav>
      <div class="user-box"><div class="avatar">${esc(u.UserNama[0])}</div><div class="who"><b>${esc(u.UserNama)}</b><span>Owner</span></div>
        <button class="btn btn-ghost btn-icon" data-logout aria-label="Keluar" title="Keluar">${icon('logout', 18)}</button></div>
    </aside>
    <div class="main">
      <header class="topbar"><button class="btn btn-ghost btn-icon menu-toggle" data-menu aria-label="Buka menu">${icon('menu')}</button>
        <div><h1>${esc(page.title)}</h1><div class="sub">${esc(page.sub || '')}</div></div><span class="spacer"></span>${page.actions || ''}
        <span data-sync aria-live="polite">${syncBadge()}</span>
        <button class="btn btn-ghost btn-icon" data-reset title="Reset ke data contoh" aria-label="Reset ke data contoh">${icon('refresh', 18)}</button></header>
      <main class="content" id="content">${page.body}</main>
    </div><div class="scrim" data-scrim aria-hidden="true"></div></div>`;
  const content = $('#content');
  page.mount?.(content);
  bindTips(content);
  $('[data-logout]').onclick = doLogout;
  // menu HP: sidebar geser masuk + latar gelap; tap latar atau pilih menu untuk menutup
  const setMenu = (open) => { $('#sidebar').classList.toggle('open', open); $('[data-scrim]').classList.toggle('on', open); $('[data-menu]').setAttribute('aria-expanded', open); };
  $('[data-menu]').onclick = () => setMenu(!$('#sidebar').classList.contains('open'));
  $('[data-scrim]').onclick = () => setMenu(false);
  $$('#sidebar a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  $('[data-reset]').onclick = () => modal({
    title: 'Reset ke data contoh', danger: true, submitLabel: 'Hapus & isi ulang',
    body: `<div class="alert alert-danger">${icon('alert')}<div><b>Semua data di database akan dihapus</b> lalu diisi ulang dengan data contoh 12 bulan: pesanan, belanja, stok, produksi, resep, dan data master.</div></div>
      <p class="small muted">Akun login tidak ikut terhapus. Tindakan ini tidak bisa dibatalkan.</p>`,
    onSubmit: async () => {
      loading('Mengisi ulang data contoh…');
      try { await st.resetDemo(); toast('Data contoh dipulihkan.'); } catch (e) { toast(e.message, 'err'); }
      render();
    },
  });
  if (keep) window.scrollTo(0, scrollY); else window.scrollTo(0, 0);
}

function renderKitchen(u, isOwner) {
  const page = pg.dapur(isOwner);
  root.dataset.route = 'dapur';
  root.innerHTML = `<div class="kitchen"><header class="k-top">${logo(40)}<h1>Mode Dapur <span class="k-date">${esc(st.fmtHari(st.todayStr()))}</span></h1>
    ${isOwner ? `<a class="btn" href="#/dashboard" aria-label="Kembali ke dashboard">${icon('dashboard', 18)}<span class="lbl">Kembali ke dashboard</span></a>` : `<span class="k-user">${esc(u.UserNama)}</span>`}
    <button class="btn" data-logout aria-label="Keluar">${icon('logout', 18)}<span class="lbl">Keluar</span></button></header><main class="k-body">${page.body}</main></div>`;
  page.mount($('.k-body'));
  $('[data-logout]').onclick = doLogout;
  refreshTimer = setInterval(async () => {
    if (document.querySelector('.overlay') || st.offline) return;
    try { isOwner ? await st.loadAll() : await st.loadDapur(); render(); } catch (e) { /* coba lagi di siklus berikutnya */ }
  }, 60000);
}

async function doLogout() { loading('Keluar…'); await st.logout(); location.hash = '#/login'; render(); }

function renderLogin(msg = '') {
  root.dataset.route = 'login';
  root.innerHTML = `<div class="login-page">
    <section class="login-art"><div class="login-logo">${logoFull(300)}<div class="login-tag">Sistem Manajemen Produksi</div></div>
      <div><h2>Dari pesanan masuk sampai roti siap kirim, dalam satu alur.</h2><p>Rekap resep otomatis, potong stok FEFO per batch, HPP yang ikut harga bahan terbaru, dan estimasi kebutuhan menjelang hari raya.</p></div>
      <div></div></section>
    <section class="login-form-wrap"><form class="login-form" novalidate>
      <div class="row" style="gap:10px">${logo(44)}<b style="font-size:17px">Nocca Bakery</b></div>
      <div><h1>Masuk</h1><div class="muted">Owner diarahkan ke Dashboard, Staf Dapur ke Mode Dapur.</div></div>
      <div class="field"><label for="u">Username</label><input class="input" id="u" name="u" autocomplete="username" required></div>
      <div class="field"><label for="p">Password</label><input class="input" id="p" name="p" type="password" autocomplete="current-password" required></div>
      <div class="field"><span class="err" id="err" role="alert">${esc(msg)}</span></div>
      <button class="btn btn-primary" style="min-height:44px" type="submit">Masuk</button>
      <div class="demo"><b>Akun demo</b><br>Owner: <span class="mono">owner / owner123</span><br>Staf Dapur: <span class="mono">dapur / dapur123</span>
        <div class="row"><button type="button" class="btn btn-sm" data-demo="owner|owner123">Isi sebagai Owner</button><button type="button" class="btn btn-sm" data-demo="dapur|dapur123">Isi sebagai Staf</button></div></div>
    </form></section></div>`;
  const f = $('.login-form'); const err = $('#err'); const btn = f.querySelector('[type=submit]');
  const lock = JSON.parse(localStorage.getItem(LOCK) || '{}');
  if (lock.until > Date.now()) err.textContent = `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((lock.until - Date.now()) / 60000)} menit.`;
  $$('[data-demo]').forEach((b) => b.onclick = () => { const [u, p] = b.dataset.demo.split('|'); f.u.value = u; f.p.value = p; });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const l = JSON.parse(localStorage.getItem(LOCK) || '{}');
    if (l.until > Date.now()) { err.textContent = `Akun dikunci sementara. Coba lagi dalam ${Math.ceil((l.until - Date.now()) / 60000)} menit.`; return; }
    if (!f.u.value.trim() || !f.p.value) { err.textContent = 'Isi username dan password.'; return; }
    btn.disabled = true; btn.textContent = 'Memeriksa…'; err.textContent = '';
    try {
      const u = await st.login(f.u.value.trim(), f.p.value);
      if (!u || u.orphan) throw new Error('Akun ini belum terdaftar di tabel MsUser. Hubungi owner.');
      localStorage.removeItem(LOCK);
      loading();
      location.hash = u.UserRole === 'owner' ? '#/dashboard' : '#/dapur';
      render();
    } catch (ex) {
      const fails = (l.fails || 0) + 1;
      localStorage.setItem(LOCK, JSON.stringify(fails >= 5 ? { fails: 0, until: Date.now() + 15 * 60000 } : { fails }));
      err.textContent = fails >= 5 ? 'Username atau password salah. Login dikunci 15 menit.' : ex.message;
      btn.disabled = false; btn.textContent = 'Masuk';
    }
  };
  f.u.focus();
}

// sinkronisasi: perbarui lencana tanpa render ulang; jika gagal, data sudah dimuat ulang → render
st.onSync((s) => {
  const el = document.querySelector('[data-sync]'); if (el) el.innerHTML = syncBadge();
  if (s.error && !s.pending) toast('Perubahan gagal disimpan: ' + s.error + ' Data dimuat ulang dari database.', 'err');
});
pg.setRerender(render);
st.onChange(render);
addEventListener('hashchange', render);

(async () => {
  loading();
  // ?offline (owner) atau ?offline=dapur (staf): hanya berlaku di localhost, untuk uji tampilan tanpa login
  const q = new URLSearchParams(location.search);
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  try {
    if (isLocal && q.has('offline')) st.initOffline(q.get('offline'));
    else { const u = await st.init(); if (u?.orphan) await st.logout(); }
  }
  catch (e) { toast('Gagal terhubung ke database: ' + e.message, 'err'); }
  ready = true; render();
})();
