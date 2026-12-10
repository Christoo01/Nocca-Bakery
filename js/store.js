// Nocca Bakery — lapisan data.
// Struktur tabel & nama kolom mengikuti "UMKM Bakery.sql" (15 tabel) di Supabase (PostgreSQL).
// Setiap aksi mengubah data di memori, lalu save() mengirim selisihnya ke RPC apply_changes
// sebagai SATU transaksi database (dengan cek konkurensi optimistis). Gagal → data dimuat ulang dari server.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, EMAIL_DOMAIN } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
export const TABLES = ['MsUser', 'MsSupplier', 'MsBahanBaku', 'ResepIsian', 'PembelianBahan', 'BatchBahan', 'MsProduk',
  'ResepProduk', 'ResepProdukDetail', 'ProduksiBatch', 'MutasiStokBahan', 'MsEventMusiman', 'MsPelangganMitra',
  'PesananHeader', 'PesananDetail'];
const PREFIX = { MsUser: ['UserID', 'US'], MsSupplier: ['SupplierID', 'SP'], MsBahanBaku: ['BahanID', 'BH'], ResepIsian: ['ResepIsianID', 'RI'],
  PembelianBahan: ['PembelianID', 'PB'], BatchBahan: ['BatchBahanID', 'BB'], MsProduk: ['ProdukID', 'PR'], ResepProduk: ['ResepID', 'RP'],
  ResepProdukDetail: ['ResepDetailID', 'RD'], ProduksiBatch: ['BatchProdukID', 'BP'], MutasiStokBahan: ['MutasiID', 'MT'],
  MsEventMusiman: ['EventID', 'EV'], MsPelangganMitra: ['PihakID', 'PM'], PesananHeader: ['PesananID', 'PS'], PesananDetail: ['PesananDetailID', 'PD'] };

// ---------- util tanggal & angka ----------
export const iso = (d) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
export const todayStr = () => iso(new Date());
export const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000);
const r2 = (x) => Math.round(x * 100) / 100;
const r4 = (x) => Math.round(x * 10000) / 10000;
const nowTs = () => { const d = new Date(); return iso(d) + ' ' + d.toTimeString().slice(0, 8); }; // waktu lokal (WIB)

export function hashPassword(s) { // prototipe; produksi memakai bcrypt/argon2 di server
  let h = 0x811c9dc5;
  for (const c of 'nocca$' + s) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'fnv1a$' + h.toString(16).padStart(8, '0');
}

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- state & sinkronisasi Supabase ----------
export let db = null;
export let currentUser = null; // baris MsUser milik user yang login
const listeners = new Set();
const syncListeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const onSync = (fn) => syncListeners.add(fn);
export const sync = { pending: 0, error: null };
const emitSync = () => syncListeners.forEach((f) => f(sync));
const DEFAULT_SETTINGS = { kapasitasPerKloter: 120, ambangExpiredHari: 2, hargaAcuan: 'rata', marginWarn: 30, marginDanger: 15 };

// nama kolom PostgreSQL = lowercase (tidak dikutip) → kembalikan ke PascalCase seperti di skema
const COLS = ['UserID', 'UserNama', 'Username', 'PasswordHash', 'UserRole', 'CreatedAt', 'AuthUserID', 'SupplierID', 'SupplierNama', 'SupplierKontak',
  'SupplierAlamat', 'Catatan', 'BahanID', 'BahanNama', 'TipeBahan', 'SatuanDasar', 'StokMinimum', 'MasaSimpanHari', 'GramPerPcs', 'BeratJenis',
  'ResepIsianID', 'IsianID', 'BahanMentahID', 'TakaranBahanGram', 'HasilIsianGram', 'PembelianID', 'TanggalBeli', 'TotalBiaya', 'FotoNotaUrl',
  'BatchBahanID', 'Sumber', 'QtyAwalGram', 'QtySisaGram', 'HargaPerGram', 'TanggalMasuk', 'TanggalExpired', 'StatusBatch', 'ProdukID', 'ProdukNama',
  'HargaJual', 'IsActive', 'ResepID', 'HasilPerResepPcs', 'IsAktif', 'ResepDetailID', 'QtyPerResepGram', 'BatchProdukID', 'TanggalProduksi',
  'NomorKloter', 'JumlahResepDibuat', 'QtyLayakJual', 'QtyGagal', 'EstimasiHppPerUnit', 'MutasiID', 'JenisMutasi', 'QtyGram', 'TanggalOperasional',
  'EventID', 'EventNama', 'TanggalMulai', 'TanggalSelesai', 'PihakID', 'PihakNama', 'TipePihak', 'NoWa', 'Alamat', 'PesananID', 'JenisKanal',
  'TanggalPesan', 'TanggalKirimAmbil', 'StatusPesanan', 'TotalHarga', 'CatatanStatus', 'PesananDetailID', 'QtyPesanAtauTitip', 'QtyTerjual',
  'QtyReturSisa', 'HargaSatuanSaatItu', 'Subtotal', 'RencanaKloter', 'LokasiPengiriman'];
const NAME = Object.fromEntries(COLS.map((c) => [c.toLowerCase(), c]));
const fromDb = (r) => { const o = {}; for (const [k, v] of Object.entries(r)) o[NAME[k] || k] = (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) ? v.slice(0, 19).replace('T', ' ') : v; return o; };
const toDb = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase(), v === undefined ? null : v]));

let snap = {}; let snapMeta = '';
const metaJson = () => JSON.stringify({ settings: db.meta.settings, cadangan: db.meta.cadangan || {} });
function snapshot() {
  for (const t of TABLES) snap[t] = new Map(db[t].map((r) => [r[PREFIX[t][0]], JSON.stringify(r)]));
  snapMeta = metaJson();
}
function diff() {
  const ins = [], upd = [], delPerTable = [];
  for (const t of TABLES) {
    const pk = PREFIX[t][0]; const seen = new Set(); const dels = [];
    for (const r of db[t]) {
      const id = r[pk]; seen.add(id); const old = snap[t]?.get(id);
      if (!old) { ins.push({ t: t.toLowerCase(), pk: pk.toLowerCase(), op: 'insert', row: toDb(r) }); continue; }
      const now = JSON.stringify(r); if (now === old) continue;
      const o = JSON.parse(old); const row = { [pk]: id }; const before = {};
      for (const k of new Set([...Object.keys(r), ...Object.keys(o)])) {
        if (k === pk || JSON.stringify(r[k]) === JSON.stringify(o[k])) continue;
        row[k] = r[k] ?? null; before[k] = o[k] ?? null;
      }
      upd.push({ t: t.toLowerCase(), pk: pk.toLowerCase(), op: 'update', row: toDb(row), before: toDb(before) });
    }
    for (const [id, old] of snap[t] || []) if (!seen.has(id)) dels.push({ t: t.toLowerCase(), pk: pk.toLowerCase(), op: 'delete', row: toDb({ [pk]: id }) });
    delPerTable.push(dels);
  }
  const meta = metaJson();
  if (meta !== snapMeta) upd.push({ t: 'app_settings', pk: 'id', op: 'update', row: { id: 1, ...JSON.parse(meta) } });
  return [...ins, ...upd, ...delPerTable.reverse().flat()];
}

// Mode offline: HANYA untuk pengembangan di localhost (?offline atau ?offline=dapur).
// Memakai data contoh di memori browser, tidak membaca/menulis Supabase sama sekali.
export let offline = false;
export function initOffline(role = 'owner') {
  offline = true;
  db = buildSeed(todayStr()); snapshot();
  currentUser = db.MsUser.find((u) => u.UserRole === (role === 'dapur' ? 'staf' : 'owner'));
  return currentUser;
}

let chain = Promise.resolve();
function save() {
  const changes = diff();
  snapshot();
  listeners.forEach((f) => f());
  if (!changes.length || offline) return;
  sync.pending++; sync.error = null; emitSync();
  chain = chain
    .then(async () => { const { error } = await sb.rpc('apply_changes', { changes }); if (error) throw error; })
    .catch(async (e) => { sync.error = e.message || String(e); emitSync(); await loadAll(); listeners.forEach((f) => f()); })
    .finally(() => { sync.pending--; emitSync(); });
}
export const flush = () => chain;

async function selectAll(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select('*').order(PREFIX_BY_LOWER[table]).range(from, from + 999);
    if (error) throw error;
    rows.push(...data); if (data.length < 1000) break;
  }
  return rows;
}
const PREFIX_BY_LOWER = Object.fromEntries(Object.entries(PREFIX).map(([t, [pk]]) => [t.toLowerCase(), pk.toLowerCase()]));

export async function loadAll() {
  const res = await Promise.all(TABLES.map((t) => selectAll(t.toLowerCase())));
  const { data: s } = await sb.from('app_settings').select('*').eq('id', 1).maybeSingle();
  const next = { meta: { settings: { ...DEFAULT_SETTINGS, ...(s?.settings || {}) }, cadangan: s?.cadangan || {} } };
  TABLES.forEach((t, i) => (next[t] = res[i].map(fromDb)));
  db = next; snapshot();
  return db;
}
export async function loadDapur(tgl = todayStr()) {
  const { data, error } = await sb.rpc('dapur_data', { tgl });
  if (error) throw error;
  const next = { meta: { settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) }, cadangan: { [tgl]: data.cadangan || {} } } };
  TABLES.forEach((t) => (next[t] = (data[t.toLowerCase()] || []).map(fromDb)));
  db = next; snapshot();
  return db;
}

// sesi: kembalikan baris MsUser milik user login, atau null
export async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { currentUser = null; return null; }
  const { data: me, error } = await sb.from('msuser').select('*').eq('authuserid', session.user.id).maybeSingle();
  if (error || !me) { currentUser = null; return { orphan: true }; }
  currentUser = fromDb(me);
  if (currentUser.UserRole === 'owner') {
    await loadAll();
    if (!db.MsProduk.length) { await resetDemo(); } // database baru: isi data contoh sekali
    jobHarian();
  } else await loadDapur();
  return currentUser;
}
export async function login(usernameOrEmail, password) {
  const email = usernameOrEmail.includes('@') ? usernameOrEmail : `${usernameOrEmail}@${EMAIL_DOMAIN}`;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.status === 400 ? 'Username atau password salah.' : error.message);
  return init();
}
export async function logout() { await flush(); await sb.auth.signOut(); currentUser = null; db = null; }

export async function resetDemo() {
  const seed = buildSeed(todayStr());
  const data = { settings: seed.meta.settings };
  for (const t of TABLES) if (t !== 'MsUser') data[t.toLowerCase()] = seed[t].map(toDb);
  await flush();
  const { error } = await sb.rpc('reset_demo', { data });
  if (error) throw error;
  await loadAll(); listeners.forEach((f) => f());
}

// foto nota → Supabase Storage (bucket privat "nota"); FotoNotaUrl menyimpan path-nya
export async function uploadNota(blob) {
  const path = `${todayStr().slice(0, 7)}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from('nota').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error('Upload foto nota gagal: ' + error.message);
  return path;
}
const signedCache = new Map();
export async function notaUrls(paths) {
  const need = [...new Set(paths)].filter((p) => p && !p.startsWith('data:') && !signedCache.has(p));
  if (need.length) {
    const { data } = await sb.storage.from('nota').createSignedUrls(need, 3600);
    (data || []).forEach((d) => d.signedUrl && signedCache.set(d.path, d.signedUrl));
  }
  return Object.fromEntries(paths.map((p) => [p, p?.startsWith('data:') ? p : signedCache.get(p)]));
}

export function nextId(table) {
  const [col, pre] = PREFIX[table];
  const max = db[table].reduce((m, r) => Math.max(m, parseInt(r[col].slice(2), 10) || 0), 0);
  const n = max + 1;
  return pre + String(n).padStart(3, '0'); // skema menerima 3–9 digit
}
const insert = (table, row) => { row[PREFIX[table][0]] = row[PREFIX[table][0]] || nextId(table); db[table].push(row); return row; };

// ---------- lookup ----------
export const byId = (table, id) => db[table].find((r) => r[PREFIX[table][0]] === id);
export const bahan = (id) => byId('MsBahanBaku', id);
export const produk = (id) => byId('MsProduk', id);
export const supplier = (id) => byId('MsSupplier', id);
export const pihak = (id) => byId('MsPelangganMitra', id);
export const resepAktif = (produkId) => db.ResepProduk.find((r) => r.ProdukID === produkId && r.IsAktif);
export const detailResep = (resepId) => db.ResepProdukDetail.filter((d) => d.ResepID === resepId);
export const komposisiIsian = (isianId) => db.ResepIsian.filter((r) => r.IsianID === isianId);
export const detailPesanan = (pid) => db.PesananDetail.filter((d) => d.PesananID === pid);

// ---------- stok & harga ----------
export function batchTersedia(bahanId, onDate = todayStr()) {
  return db.BatchBahan
    .filter((b) => b.BahanID === bahanId && b.StatusBatch === 'tersedia' && b.QtySisaGram > 0 && b.TanggalExpired >= onDate)
    .sort((a, b) => a.TanggalExpired.localeCompare(b.TanggalExpired) || a.TanggalMasuk.localeCompare(b.TanggalMasuk) || a.BatchBahanID.localeCompare(b.BatchBahanID));
}
export const stokTersedia = (bahanId, onDate) => r2(batchTersedia(bahanId, onDate).reduce((s, b) => s + b.QtySisaGram, 0));

export function hargaPerGram(bahanId, depth = 0) {
  const mode = db.meta.settings.hargaAcuan;
  const av = batchTersedia(bahanId);
  if (mode === 'rata' && av.length) {
    const g = av.reduce((s, b) => s + b.QtySisaGram, 0);
    return av.reduce((s, b) => s + b.QtySisaGram * b.HargaPerGram, 0) / g;
  }
  const all = db.BatchBahan.filter((b) => b.BahanID === bahanId).sort((a, b) => b.TanggalMasuk.localeCompare(a.TanggalMasuk));
  if (all.length) return all[0].HargaPerGram;
  const b = bahan(bahanId);
  if (b && b.TipeBahan === 'isian' && depth < 3) return hargaIsianDariResep(bahanId, depth + 1);
  return 0;
}
export function hargaIsianDariResep(isianId, depth = 0) {
  const k = komposisiIsian(isianId);
  if (!k.length) return 0;
  const hasil = k[0].HasilIsianGram;
  return k.reduce((s, r) => s + r.TakaranBahanGram * hargaPerGram(r.BahanMentahID, depth), 0) / hasil;
}

export function statusStok(b) {
  const s = stokTersedia(b.BahanID);
  if (s <= 0) return { label: 'Habis', cls: 'b-red' };
  if (s < b.StokMinimum) return { label: 'Menipis', cls: 'b-orange' };
  return { label: 'Aman', cls: 'b-green' };
}

// ---------- konversi ----------
export const SATUAN = ['kg', 'gram', 'liter', 'ml', 'pcs'];
export function keGram(bahanRow, qty, satuan) {
  const q = Number(qty) || 0;
  switch (satuan) {
    case 'kg': return q * 1000;
    case 'gram': return q;
    case 'liter': return q * 1000 * (bahanRow?.BeratJenis || 1);
    case 'ml': return q * (bahanRow?.BeratJenis || 1);
    case 'pcs': return q * (bahanRow?.GramPerPcs || 0);
    default: return q;
  }
}

// ---------- HPP ----------
export function hppResep(resepId, override = {}) {
  const r = byId('ResepProduk', resepId);
  const lines = detailResep(resepId).map((d) => {
    const harga = override[d.BahanID] ?? hargaPerGram(d.BahanID);
    return { BahanID: d.BahanID, nama: bahan(d.BahanID).BahanNama, tipe: bahan(d.BahanID).TipeBahan, gram: d.QtyPerResepGram, harga, biaya: d.QtyPerResepGram * harga };
  });
  const perResep = lines.reduce((s, l) => s + l.biaya, 0);
  lines.forEach((l) => (l.porsi = perResep ? l.biaya / perResep : 0));
  return { lines, perResep, perPcs: r ? perResep / r.HasilPerResepPcs : 0 };
}
export function hppProduk(produkId, override) { const r = resepAktif(produkId); return r ? hppResep(r.ResepID, override) : { lines: [], perResep: 0, perPcs: 0 }; }
export function margin(produkId) {
  const p = produk(produkId); const h = hppProduk(produkId).perPcs;
  return { hpp: h, rp: p.HargaJual - h, pct: p.HargaJual ? (p.HargaJual - h) / p.HargaJual * 100 : 0 };
}

// ---------- FEFO ----------
export function rencanaFefo(bahanId, gram, onDate = todayStr()) {
  let sisa = r2(gram); const ambil = [];
  for (const b of batchTersedia(bahanId, onDate)) {
    if (sisa <= 0) break;
    const t = Math.min(b.QtySisaGram, sisa);
    ambil.push({ batch: b, gram: r2(t), biaya: t * b.HargaPerGram });
    sisa = r2(sisa - t);
  }
  return { ambil, kurang: sisa > 0 ? sisa : 0 };
}
function terapkanFefo(rencana, jenis, { tanggal, batchProdukId = null, catatan = '' }) {
  for (const a of rencana.ambil) {
    const b = byId('BatchBahan', a.batch.BatchBahanID);
    b.QtySisaGram = r2(b.QtySisaGram - a.gram);
    if (b.QtySisaGram <= 0) { b.QtySisaGram = 0; b.StatusBatch = 'habis'; }
    insert('MutasiStokBahan', { BatchBahanID: b.BatchBahanID, BatchProdukID: batchProdukId, JenisMutasi: jenis, QtyGram: -a.gram, TanggalOperasional: tanggal, Catatan: catatan, CreatedAt: nowTs() });
  }
}

// ---------- rekap kebutuhan produksi ----------
export function itemsTanggal(tanggal) {
  return db.PesananDetail.map((d) => ({ d, h: byId('PesananHeader', d.PesananID) }))
    .filter(({ h }) => h && h.TanggalKirimAmbil === tanggal);
}
export function rekapProduksi(tanggal) {
  const groups = {};
  for (const { d, h } of itemsTanggal(tanggal)) {
    const k = d.RencanaKloter || 1; const key = d.ProdukID + '|' + k;
    const g = (groups[key] ||= { ProdukID: d.ProdukID, kloter: k, pcs: 0, pcsTerkait: 0, items: [], pesanan: new Set() });
    g.pcs += d.QtyPesanAtauTitip; g.items.push(d); g.pesanan.add(h.PesananID);
    if (d.BatchProdukID) g.pcsTerkait += d.QtyPesanAtauTitip;
  }
  return Object.values(groups).map((g) => {
    const r = resepAktif(g.ProdukID);
    const batches = db.ProduksiBatch.filter((b) => b.TanggalProduksi === tanggal && b.NomorKloter === g.kloter && b.ProdukID === g.ProdukID);
    const cad = (db.meta.cadangan?.[tanggal]?.[g.ProdukID + '|' + g.kloter]) || 0;
    const target = g.pcs + cad;
    return { ...g, pesanan: [...g.pesanan], resep: r, cadangan: cad, target, jumlahResep: r ? Math.ceil(target / r.HasilPerResepPcs) : 0,
      produksi: batches, sudah: batches.length > 0, qtyDibuat: batches.reduce((s, b) => s + b.QtyLayakJual, 0) };
  }).sort((a, b) => a.kloter - b.kloter || produk(a.ProdukID).ProdukNama.localeCompare(produk(b.ProdukID).ProdukNama));
}
export function setCadangan(tanggal, produkId, kloter, pcs) {
  db.meta.cadangan ||= {}; db.meta.cadangan[tanggal] ||= {};
  db.meta.cadangan[tanggal][produkId + '|' + kloter] = Math.max(0, Number(pcs) || 0); save();
}

// kebutuhan gram per bahan (belum diproduksi), isian dipisah & diturunkan ke bahan mentah
export function kebutuhanBahan(rekapList) {
  const langsung = {};
  for (const g of rekapList.filter((x) => !x.sudah && x.resep)) {
    for (const d of detailResep(g.resep.ResepID)) langsung[d.BahanID] = (langsung[d.BahanID] || 0) + d.QtyPerResepGram * g.jumlahResep;
  }
  const isian = []; const mentah = {};
  for (const [id, gram] of Object.entries(langsung)) {
    if (bahan(id).TipeBahan === 'isian') {
      const stok = stokTersedia(id); const masak = Math.max(0, gram - stok);
      isian.push({ BahanID: id, butuh: gram, stok, masak });
      const k = komposisiIsian(id);
      for (const r of k) mentah[r.BahanMentahID] = (mentah[r.BahanMentahID] || 0) + masak * r.TakaranBahanGram / r.HasilIsianGram;
    } else mentah[id] = (mentah[id] || 0) + gram;
  }
  const mentahList = Object.entries(mentah).map(([id, gram]) => { const stok = stokTersedia(id); return { BahanID: id, butuh: r2(gram), stok, kurang: r2(Math.max(0, gram - stok)) }; });
  return { isian, mentah: mentahList.sort((a, b) => b.kurang - a.kurang || bahan(a.BahanID).BahanNama.localeCompare(bahan(b.BahanID).BahanNama)) };
}

export function daftarBelanja(today = todayStr()) {
  const need = {};
  for (const t of [today, addDays(today, 1)]) {
    for (const m of kebutuhanBahan(rekapProduksi(t)).mentah) need[m.BahanID] = (need[m.BahanID] || 0) + m.butuh;
  }
  return db.MsBahanBaku.filter((b) => b.TipeBahan === 'mentah').map((b) => {
    const butuh = r2(need[b.BahanID] || 0); const stok = stokTersedia(b.BahanID);
    const kurangPesanan = Math.max(0, butuh - stok); const kurangMin = Math.max(0, b.StokMinimum - (stok - butuh));
    const kurang = r2(Math.max(kurangPesanan, kurangMin));
    const best = hargaTermurah(b.BahanID);
    return { b, butuh, stok, kurang, alasan: kurangPesanan > 0 ? 'pesanan' : 'minimum', best, estimasi: best ? kurang * best.harga : 0 };
  }).filter((x) => x.kurang > 0).sort((a, b) => (a.alasan === 'pesanan' ? -1 : 1) - (b.alasan === 'pesanan' ? -1 : 1) || b.estimasi - a.estimasi);
}

// ---------- supplier ----------
export function hargaSupplier(bahanId, today = todayStr()) {
  const rows = {};
  for (const b of db.BatchBahan.filter((x) => x.BahanID === bahanId && x.Sumber === 'pembelian' && x.PembelianID)) {
    const pb = byId('PembelianBahan', b.PembelianID); if (!pb) continue;
    const s = (rows[pb.SupplierID] ||= { SupplierID: pb.SupplierID, list: [] });
    s.list.push({ tanggal: pb.TanggalBeli, harga: b.HargaPerGram });
  }
  return Object.values(rows).map((s) => {
    s.list.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    const last = s.list[s.list.length - 1];
    const d90 = s.list.filter((x) => diffDays(today, x.tanggal) <= 90);
    return { ...s, terakhir: last.harga, tanggalTerakhir: last.tanggal, rata90: d90.length ? d90.reduce((a, x) => a + x.harga, 0) / d90.length : null, min: Math.min(...s.list.map((x) => x.harga)) };
  }).sort((a, b) => a.terakhir - b.terakhir);
}
export function hargaTermurah(bahanId) { const h = hargaSupplier(bahanId)[0]; return h ? { SupplierID: h.SupplierID, harga: h.terakhir } : null; }

// ---------- transaksi: belanja ----------
export function catatBelanja({ SupplierID, TanggalBeli, Catatan, FotoNotaUrl, lines }, userId) {
  if (!SupplierID) throw new Error('Pilih supplier.');
  const valid = lines.filter((l) => l.BahanID && Number(l.qty) > 0);
  if (!valid.length) throw new Error('Isi minimal satu baris bahan.');
  for (const l of valid) {
    const g = keGram(bahan(l.BahanID), l.qty, l.satuan);
    if (!(g > 0)) throw new Error(`Konversi ${bahan(l.BahanID).BahanNama} ke gram belum bisa — isi berat per pcs di Data Master.`);
    if (!(Number(l.hargaTotal) >= 0)) throw new Error('Harga baris tidak valid.');
    if (!l.TanggalExpired || l.TanggalExpired < TanggalBeli) throw new Error(`Tanggal expired ${bahan(l.BahanID).BahanNama} harus ≥ tanggal beli.`);
  }
  const total = valid.reduce((s, l) => s + Number(l.hargaTotal), 0);
  const pb = insert('PembelianBahan', { SupplierID, UserID: userId, TanggalBeli, TotalBiaya: r2(total), FotoNotaUrl: FotoNotaUrl || null, Catatan: Catatan || '', CreatedAt: nowTs() });
  for (const l of valid) {
    const g = r2(keGram(bahan(l.BahanID), l.qty, l.satuan));
    const bb = insert('BatchBahan', { BahanID: l.BahanID, PembelianID: pb.PembelianID, Sumber: 'pembelian', QtyAwalGram: g, QtySisaGram: g,
      HargaPerGram: r4(Number(l.hargaTotal) / g), TanggalMasuk: TanggalBeli, TanggalExpired: l.TanggalExpired, StatusBatch: 'tersedia' });
    insert('MutasiStokBahan', { BatchBahanID: bb.BatchBahanID, BatchProdukID: null, JenisMutasi: 'masuk_beli', QtyGram: g, TanggalOperasional: TanggalBeli, Catatan: `Nota ${pb.PembelianID}`, CreatedAt: nowTs() });
  }
  save(); return pb;
}

export function penyesuaian(batchId, sisaBaru, alasan, tanggal = todayStr()) {
  const b = byId('BatchBahan', batchId); const baru = r2(Number(sisaBaru));
  if (!(baru >= 0) || baru > b.QtyAwalGram) throw new Error(`Sisa harus 0–${b.QtyAwalGram} g.`);
  if (!alasan?.trim()) throw new Error('Alasan penyesuaian wajib diisi.');
  const delta = r2(baru - b.QtySisaGram); if (delta === 0) throw new Error('Tidak ada perubahan.');
  b.QtySisaGram = baru;
  if (baru === 0 && b.StatusBatch === 'tersedia') b.StatusBatch = 'habis';
  if (baru > 0 && b.StatusBatch === 'habis') b.StatusBatch = 'tersedia';
  insert('MutasiStokBahan', { BatchBahanID: batchId, BatchProdukID: null, JenisMutasi: 'penyesuaian', QtyGram: delta, TanggalOperasional: tanggal, Catatan: alasan, CreatedAt: nowTs() });
  save();
}

// ---------- transaksi: masak isian ----------
export function rencanaIsian(isianId, gramHasil, tanggal = todayStr()) {
  return komposisiIsian(isianId).map((r) => {
    const gram = r2(gramHasil * r.TakaranBahanGram / r.HasilIsianGram);
    return { BahanID: r.BahanMentahID, gram, ...rencanaFefo(r.BahanMentahID, gram, tanggal) };
  });
}
export function masakIsian(isianId, gramHasil, tanggal, userId) {
  gramHasil = r2(Number(gramHasil));
  if (!(gramHasil > 0)) throw new Error('Jumlah isian harus > 0 g.');
  const plan = rencanaIsian(isianId, gramHasil, tanggal);
  const kurang = plan.filter((p) => p.kurang > 0);
  if (kurang.length) throw new Error('Stok kurang: ' + kurang.map((p) => `${bahan(p.BahanID).BahanNama} ${fmtG(p.kurang)}`).join(', '));
  const biaya = plan.reduce((s, p) => s + p.ambil.reduce((a, x) => a + x.biaya, 0), 0);
  const isi = bahan(isianId);
  const bb = insert('BatchBahan', { BahanID: isianId, PembelianID: null, Sumber: 'produksi_isian', QtyAwalGram: gramHasil, QtySisaGram: gramHasil,
    HargaPerGram: r4(biaya / gramHasil), TanggalMasuk: tanggal, TanggalExpired: addDays(tanggal, isi.MasaSimpanHari || 3), StatusBatch: 'tersedia' });
  for (const p of plan) terapkanFefo(p, 'keluar_isian', { tanggal, catatan: `Masak ${isi.BahanNama} → ${bb.BatchBahanID}` });
  insert('MutasiStokBahan', { BatchBahanID: bb.BatchBahanID, BatchProdukID: null, JenisMutasi: 'masuk_isian', QtyGram: gramHasil, TanggalOperasional: tanggal, Catatan: `Hasil masak oleh ${userId}`, CreatedAt: nowTs() });
  save(); return bb;
}

// ---------- transaksi: eksekusi kloter ----------
export function rencanaProduksi(produkId, jumlahResep, tanggal = todayStr()) {
  const r = resepAktif(produkId);
  return detailResep(r.ResepID).map((d) => { const gram = r2(d.QtyPerResepGram * jumlahResep); return { BahanID: d.BahanID, gram, ...rencanaFefo(d.BahanID, gram, tanggal) }; });
}
export function eksekusiProduksi({ tanggal, kloter, produkId, jumlahResep, qtyLayak, qtyGagal }, userId) {
  jumlahResep = Number(jumlahResep); qtyLayak = Number(qtyLayak); qtyGagal = Number(qtyGagal) || 0;
  if (!(jumlahResep > 0)) throw new Error('Jumlah resep harus > 0.');
  if (!(qtyLayak >= 0) || !Number.isInteger(qtyLayak) || !Number.isInteger(qtyGagal) || qtyGagal < 0) throw new Error('Qty layak jual / gagal harus bilangan bulat ≥ 0.');
  if (qtyLayak === 0) throw new Error('Qty layak jual 0 — HPP per unit tidak bisa dihitung.');
  const r = resepAktif(produkId); const p = produk(produkId);
  const plan = rencanaProduksi(produkId, jumlahResep, tanggal);
  const kurang = plan.filter((x) => x.kurang > 0);
  if (kurang.length) throw new Error('Stok kurang: ' + kurang.map((x) => `${bahan(x.BahanID).BahanNama} ${fmtG(x.kurang)}`).join(', ') + '. Masak isian / catat belanja dulu.');
  const biaya = plan.reduce((s, x) => s + x.ambil.reduce((a, y) => a + y.biaya, 0), 0);
  const bp = insert('ProduksiBatch', { ProdukID: produkId, ResepID: r.ResepID, UserID: userId, TanggalProduksi: tanggal, NomorKloter: Number(kloter),
    JumlahResepDibuat: jumlahResep, QtyLayakJual: qtyLayak, QtyGagal: qtyGagal, TanggalExpired: addDays(tanggal, p.MasaSimpanHari), EstimasiHppPerUnit: r2(biaya / qtyLayak), CreatedAt: nowTs() });
  for (const x of plan) terapkanFefo(x, 'keluar_produksi', { tanggal, batchProdukId: bp.BatchProdukID, catatan: `${p.ProdukNama} K${kloter}` });
  // tautkan item pesanan & majukan status
  const touched = new Set();
  for (const { d } of itemsTanggal(tanggal)) {
    if (d.ProdukID === produkId && (d.RencanaKloter || 1) === Number(kloter) && !d.BatchProdukID) { d.BatchProdukID = bp.BatchProdukID; touched.add(d.PesananID); }
  }
  for (const pid of touched) {
    const h = byId('PesananHeader', pid);
    if (h.StatusPesanan === 'dipesan' && detailPesanan(pid).every((d) => d.BatchProdukID)) h.StatusPesanan = 'diproduksi';
  }
  save(); return bp;
}

// ---------- pesanan ----------
export const STATUS = ['dipesan', 'diproduksi', 'dikirim', 'selesai'];
export const STATUS_LABEL = { dipesan: 'Dipesan', diproduksi: 'Diproduksi', dikirim: 'Dikirim', selesai: 'Selesai' };
export const STATUS_CLS = { dipesan: 'b-gray', diproduksi: 'b-caramel', dikirim: 'b-blue', selesai: 'b-green' };
export function eventUntuk(tanggal) { return db.MsEventMusiman.find((e) => tanggal >= addDays(e.TanggalMulai, 0) && tanggal <= e.TanggalSelesai); }

export function buatPesanan({ PihakID, JenisKanal, TanggalPesan, TanggalKirimAmbil, EventID, LokasiPengiriman, lines }, userId) {
  if (!PihakID) throw new Error('Pilih pelanggan / mitra.');
  if (!TanggalKirimAmbil || TanggalKirimAmbil < TanggalPesan) throw new Error('Tanggal kirim/ambil harus ≥ tanggal pesan.');
  const valid = lines.filter((l) => l.ProdukID && Number(l.qty) > 0);
  if (!valid.length) throw new Error('Tambahkan minimal satu produk.');
  const h = insert('PesananHeader', { PihakID, EventID: EventID || null, UserID: userId, JenisKanal, TanggalPesan, TanggalKirimAmbil, StatusPesanan: 'dipesan', TotalHarga: 0, CreatedAt: nowTs(), LokasiPengiriman: LokasiPengiriman?.trim() || null });
  for (const l of valid) {
    const harga = Number(l.harga); const qty = parseInt(l.qty, 10);
    insert('PesananDetail', { PesananID: h.PesananID, ProdukID: l.ProdukID, BatchProdukID: null, QtyPesanAtauTitip: qty, QtyTerjual: JenisKanal === 'pesanan_online' ? qty : 0,
      QtyReturSisa: 0, HargaSatuanSaatItu: harga, Subtotal: JenisKanal === 'pesanan_online' ? r2(qty * harga) : 0, RencanaKloter: Number(l.kloter) || 1 });
  }
  hitungTotal(h.PesananID); save(); return h;
}
// Ubah pesanan (Update): hanya untuk pesanan Dipesan yang belum diproduksi.
// Header diperbarui; item lama diganti item baru dalam satu transaksi.
export function bisaDiubah(pid) {
  const h = byId('PesananHeader', pid);
  return !!h && h.StatusPesanan === 'dipesan' && detailPesanan(pid).every((d) => !d.BatchProdukID);
}
export function ubahPesanan(pid, { PihakID, JenisKanal, TanggalPesan, TanggalKirimAmbil, EventID, LokasiPengiriman, lines }) {
  if (!bisaDiubah(pid)) throw new Error('Hanya pesanan berstatus Dipesan yang belum diproduksi yang bisa diubah.');
  if (!PihakID) throw new Error('Pilih pelanggan / mitra.');
  if (!TanggalKirimAmbil || TanggalKirimAmbil < TanggalPesan) throw new Error('Tanggal kirim/ambil harus ≥ tanggal pesan.');
  const valid = lines.filter((l) => l.ProdukID && Number(l.qty) > 0);
  if (!valid.length) throw new Error('Pesanan minimal berisi satu produk.');
  const h = byId('PesananHeader', pid);
  Object.assign(h, { PihakID, JenisKanal, TanggalPesan, TanggalKirimAmbil, EventID: EventID || null, LokasiPengiriman: LokasiPengiriman?.trim() || null });
  db.PesananDetail = db.PesananDetail.filter((d) => d.PesananID !== pid);
  for (const l of valid) {
    const harga = Number(l.harga); const qty = parseInt(l.qty, 10);
    insert('PesananDetail', { PesananID: pid, ProdukID: l.ProdukID, BatchProdukID: null, QtyPesanAtauTitip: qty, QtyTerjual: JenisKanal === 'pesanan_online' ? qty : 0,
      QtyReturSisa: 0, HargaSatuanSaatItu: harga, Subtotal: JenisKanal === 'pesanan_online' ? r2(qty * harga) : 0, RencanaKloter: Number(l.kloter) || 1 });
  }
  hitungTotal(pid); save(); return h;
}

// Nomor WhatsApp Indonesia → link wa.me (08xx → 628xx)
export function waLink(no) {
  let d = String(no || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return d.length >= 10 ? 'https://wa.me/' + d : null;
}

export function hitungTotal(pid) {
  const h = byId('PesananHeader', pid);
  h.TotalHarga = r2(detailPesanan(pid).reduce((s, d) => s + d.Subtotal, 0));
}
export function nilaiPesanan(pid) { // nilai pesanan (untuk titip jual: potensi = qty titip × harga)
  return detailPesanan(pid).reduce((s, d) => s + d.QtyPesanAtauTitip * d.HargaSatuanSaatItu, 0);
}
export function majukanStatus(pid) {
  const h = byId('PesananHeader', pid); const i = STATUS.indexOf(h.StatusPesanan);
  const next = STATUS[i + 1]; if (!next) throw new Error('Pesanan sudah selesai.');
  if (next === 'diproduksi' && !detailPesanan(pid).every((d) => d.BatchProdukID)) throw new Error('Belum semua item diproduksi. Jalankan eksekusi kloter di menu Produksi.');
  if (next === 'selesai' && h.JenisKanal === 'titip_jual' && detailPesanan(pid).some((d) => d.QtyTerjual + d.QtyReturSisa === 0)) throw new Error('Isi jumlah terjual & retur titip jual dulu.');
  h.StatusPesanan = next; save();
}
export function mundurStatus(pid, alasan) {
  const h = byId('PesananHeader', pid); const i = STATUS.indexOf(h.StatusPesanan);
  if (i <= 0) throw new Error('Status sudah paling awal.');
  if (!alasan?.trim()) throw new Error('Alasan wajib diisi.');
  h.StatusPesanan = STATUS[i - 1]; h.CatatanStatus = alasan; save();
}
export function catatTerjualRetur(detailId, terjual, retur) {
  const d = byId('PesananDetail', detailId); terjual = parseInt(terjual, 10) || 0; retur = parseInt(retur, 10) || 0;
  if (terjual < 0 || retur < 0) throw new Error('Qty tidak boleh negatif.');
  if (terjual + retur > d.QtyPesanAtauTitip) throw new Error(`Terjual + retur melebihi qty titip (${d.QtyPesanAtauTitip}).`);
  d.QtyTerjual = terjual; d.QtyReturSisa = retur; d.Subtotal = r2(terjual * d.HargaSatuanSaatItu);
  hitungTotal(d.PesananID); save();
}
// Hapus retur titip jual: qty retur semua item dikembalikan ke 0 (qty terjual & omzet tetap).
export function hapusRetur(pid) {
  const det = detailPesanan(pid).filter((d) => d.QtyReturSisa > 0);
  if (!det.length) throw new Error('Pesanan ini belum punya catatan retur.');
  const h = byId('PesananHeader', pid);
  if (h.StatusPesanan === 'selesai' && detailPesanan(pid).some((d) => d.QtyTerjual === 0 && d.QtyReturSisa > 0)) throw new Error('Pesanan sudah Selesai dan ada item yang hanya berisi retur. Mundurkan status ke Dikirim dulu sebelum menghapus retur.');
  for (const d of det) d.QtyReturSisa = 0;
  save(); return det.length;
}

// Link Google Maps dari alamat bebas atau link maps yang ditempel
export function mapsLink(lokasi) {
  const v = String(lokasi || '').trim(); if (!v) return null;
  return /^https?:\/\//i.test(v) ? v : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v);
}

// Sisa pcs produksi = qty layak jual batch − pcs pesanan yang memakai batch itu
export function sisaBatch(b) {
  return b.QtyLayakJual - db.PesananDetail.filter((d) => d.BatchProdukID === b.BatchProdukID).reduce((s, d) => s + d.QtyPesanAtauTitip, 0);
}
// Sisa dari hari produksi terakhir sebelum `tanggal` untuk satu produk (semua kloter hari itu)
export function sisaSebelumnya(produkId, tanggal) {
  const lalu = db.ProduksiBatch.filter((b) => b.ProdukID === produkId && b.TanggalProduksi < tanggal);
  if (!lalu.length) return null;
  const tgl = lalu.reduce((m, b) => (b.TanggalProduksi > m ? b.TanggalProduksi : m), '');
  const batches = lalu.filter((b) => b.TanggalProduksi === tgl);
  return { tanggal: tgl, batches, sisa: batches.reduce((s, b) => s + sisaBatch(b), 0), expired: batches.reduce((m, b) => (b.TanggalExpired > m ? b.TanggalExpired : m), '') };
}

// ---------- titip jual yang mendekati expired ----------
export function titipMendekatiExpired(today = todayStr(), hari = 1) {
  const out = [];
  for (const h of db.PesananHeader.filter((x) => x.JenisKanal === 'titip_jual' && x.StatusPesanan === 'dikirim')) {
    for (const d of detailPesanan(h.PesananID)) {
      const bp = d.BatchProdukID && byId('ProduksiBatch', d.BatchProdukID); if (!bp) continue;
      const sisaHari = diffDays(bp.TanggalExpired, today);
      if (sisaHari <= hari) out.push({ h, d, bp, sisaHari });
    }
  }
  return out.sort((a, b) => a.sisaHari - b.sisaHari);
}
export function bahanMendekatiExpired(today = todayStr()) {
  const amb = db.meta.settings.ambangExpiredHari;
  return db.BatchBahan.filter((b) => b.QtySisaGram > 0 && (b.StatusBatch === 'expired' || (b.StatusBatch === 'tersedia' && diffDays(b.TanggalExpired, today) <= amb)))
    .map((b) => ({ b, sisaHari: diffDays(b.TanggalExpired, today) })).sort((a, b) => a.sisaHari - b.sisaHari);
}

// ---------- job harian ----------
export function jobHarian(today = todayStr()) {
  let changed = false;
  for (const b of db.BatchBahan) {
    if (b.StatusBatch === 'tersedia' && b.QtySisaGram <= 0) { b.StatusBatch = 'habis'; changed = true; }
    else if (b.StatusBatch === 'tersedia' && b.TanggalExpired < today) { b.StatusBatch = 'expired'; changed = true; }
  }
  if (changed) save();
}
export function buangExpired(batchId, today = todayStr()) {
  const b = byId('BatchBahan', batchId); const g = b.QtySisaGram;
  b.QtySisaGram = 0; if (b.StatusBatch === 'tersedia') b.StatusBatch = 'expired';
  insert('MutasiStokBahan', { BatchBahanID: batchId, BatchProdukID: null, JenisMutasi: 'penyesuaian', QtyGram: -g, TanggalOperasional: today, Catatan: 'Dibuang: expired', CreatedAt: nowTs() });
  save(); return g * b.HargaPerGram;
}

// ---------- laporan ----------
export function omzetDetail(d, h) { return h.JenisKanal === 'pesanan_online' ? d.Subtotal : d.QtyTerjual * d.HargaSatuanSaatItu; }
const terhitung = (h) => h.StatusPesanan === 'dikirim' || h.StatusPesanan === 'selesai';
export function ringkasan(dari, sampai) {
  let omzet = 0, hpp = 0, online = 0, titip = 0; const perProduk = {}; const perMitra = {};
  for (const h of db.PesananHeader.filter((x) => terhitung(x) && x.TanggalKirimAmbil >= dari && x.TanggalKirimAmbil <= sampai)) {
    for (const d of detailPesanan(h.PesananID)) {
      const o = omzetDetail(d, h); omzet += o;
      if (h.JenisKanal === 'pesanan_online') online += o; else titip += o;
      const terjual = h.JenisKanal === 'pesanan_online' ? d.QtyPesanAtauTitip : d.QtyTerjual;
      const bp = d.BatchProdukID && byId('ProduksiBatch', d.BatchProdukID);
      hpp += terjual * (bp ? bp.EstimasiHppPerUnit : hppProduk(d.ProdukID).perPcs);
      const pp = (perProduk[d.ProdukID] ||= { pcs: 0, omzet: 0 }); pp.pcs += terjual; pp.omzet += o;
      if (h.JenisKanal === 'titip_jual') { const m = (perMitra[h.PihakID] ||= { titip: 0, terjual: 0, retur: 0, omzet: 0 }); m.titip += d.QtyPesanAtauTitip; m.terjual += d.QtyTerjual; m.retur += d.QtyReturSisa; m.omzet += o; }
    }
  }
  const belanja = db.PembelianBahan.filter((p) => p.TanggalBeli >= dari && p.TanggalBeli <= sampai).reduce((s, p) => s + p.TotalBiaya, 0);
  const terbuang = db.MutasiStokBahan.filter((m) => m.JenisMutasi === 'penyesuaian' && m.QtyGram < 0 && /expired/i.test(m.Catatan) && m.TanggalOperasional >= dari && m.TanggalOperasional <= sampai)
    .reduce((s, m) => s + (-m.QtyGram) * byId('BatchBahan', m.BatchBahanID).HargaPerGram, 0);
  return { omzet, hpp, laba: omzet - hpp, marginPct: omzet ? (omzet - hpp) / omzet * 100 : 0, belanja, online, titip, terbuang, perProduk, perMitra };
}
export function seriBulanan(bulan = 12, today = todayStr()) {
  const out = []; const d = new Date(today + 'T00:00:00'); d.setDate(1);
  for (let i = bulan - 1; i >= 0; i--) {
    const s = new Date(d.getFullYear(), d.getMonth() - i, 1); const e = new Date(s.getFullYear(), s.getMonth() + 1, 0);
    const r = ringkasan(iso(s), iso(e));
    out.push({ label: s.toLocaleDateString('id-ID', { month: 'short' }) + (s.getMonth() === 0 || i === bulan - 1 ? ' ' + String(s.getFullYear()).slice(2) : ''), omzet: r.omzet, belanja: r.belanja, margin: r.marginPct });
  }
  return out;
}

export function eventSebelumnya(ev) {
  const base = ev.EventNama.replace(/\s*\d{4}\s*$/, '').trim().toLowerCase();
  return db.MsEventMusiman.filter((e) => e.EventID !== ev.EventID && e.TanggalMulai < ev.TanggalMulai && e.EventNama.replace(/\s*\d{4}\s*$/, '').trim().toLowerCase() === base)
    .sort((a, b) => b.TanggalMulai.localeCompare(a.TanggalMulai))[0];
}
// pertumbuhan omzet 90 hari terakhir vs periode sama tahun lalu — hanya hari biasa,
// supaya lonjakan event (mis. Natal tahun lalu) tidak menekan angka pertumbuhan.
function omzetHariBiasa(dari, sampai) {
  let s = 0;
  for (const h of db.PesananHeader.filter((x) => terhitung(x) && x.TanggalKirimAmbil >= dari && x.TanggalKirimAmbil <= sampai && !eventUntuk(x.TanggalKirimAmbil)))
    for (const d of detailPesanan(h.PesananID)) s += omzetDetail(d, h);
  return s;
}
export function pertumbuhanDefault(today = todayStr()) {
  const now = omzetHariBiasa(addDays(today, -90), addDays(today, -1));
  const ly = omzetHariBiasa(addDays(today, -365), addDays(today, -276));
  return ly > 0 ? (now - ly) / ly * 100 : 10;
}
export function estimasiEvent(eventId, growthPct, kapasitas) {
  const ev = byId('MsEventMusiman', eventId); const prev = eventSebelumnya(ev); const g = 1 + growthPct / 100;
  const perProduk = {}; const perHari = {}; let pakaiHistori = !!prev;
  if (prev) {
    for (const h of db.PesananHeader.filter((x) => x.TanggalKirimAmbil >= prev.TanggalMulai && x.TanggalKirimAmbil <= prev.TanggalSelesai)) {
      for (const d of detailPesanan(h.PesananID)) {
        perProduk[d.ProdukID] = (perProduk[d.ProdukID] || 0) + d.QtyPesanAtauTitip;
        perHari[h.TanggalKirimAmbil] = (perHari[h.TanggalKirimAmbil] || 0) + d.QtyPesanAtauTitip;
      }
    }
  }
  const hariEvent = diffDays(ev.TanggalSelesai, ev.TanggalMulai) + 1;
  if (!prev || !Object.keys(perProduk).length) { // tanpa histori: rata-rata 4 minggu terakhir
    pakaiHistori = false; const t = todayStr();
    for (const h of db.PesananHeader.filter((x) => x.TanggalKirimAmbil >= addDays(t, -28) && x.TanggalKirimAmbil < t))
      for (const d of detailPesanan(h.PesananID)) perProduk[d.ProdukID] = (perProduk[d.ProdukID] || 0) + d.QtyPesanAtauTitip * hariEvent / 28;
  }
  const produkRows = Object.entries(perProduk).map(([id, pcs]) => { const r = resepAktif(id); const est = Math.ceil(pcs * g); return { ProdukID: id, lalu: Math.round(pcs), est, resep: r ? Math.ceil(est / r.HasilPerResepPcs) : 0 }; })
    .sort((a, b) => b.est - a.est);
  const langsung = {};
  for (const p of produkRows) { const r = resepAktif(p.ProdukID); if (!r) continue; for (const d of detailResep(r.ResepID)) langsung[d.BahanID] = (langsung[d.BahanID] || 0) + d.QtyPerResepGram * p.resep; }
  const mentah = {};
  for (const [id, gram] of Object.entries(langsung)) {
    if (bahan(id).TipeBahan === 'isian') { for (const r of komposisiIsian(id)) mentah[r.BahanMentahID] = (mentah[r.BahanMentahID] || 0) + gram * r.TakaranBahanGram / r.HasilIsianGram; }
    else mentah[id] = (mentah[id] || 0) + gram;
  }
  const bahanRows = Object.entries(mentah).map(([id, gram]) => { const stok = stokTersedia(id); const kurang = Math.max(0, gram - stok); const best = hargaTermurah(id);
    return { BahanID: id, gram: r2(gram), stok, kurang: r2(kurang), best, biaya: kurang * (best ? best.harga : hargaPerGram(id)) }; }).sort((a, b) => b.gram - a.gram);
  const hariRows = prev ? Object.entries(perHari).sort().map(([t, pcs]) => { const est = Math.ceil(pcs * g); return { tanggalLalu: t, offset: diffDays(t, prev.TanggalMulai), lalu: pcs, est, kloter: Math.ceil(est / kapasitas) }; }) : [];
  return { ev, prev, pakaiHistori, produkRows, bahanRows, hariRows, totalBiaya: bahanRows.reduce((s, b) => s + b.biaya, 0) };
}
export function seriHarianEvent(prev) { // H-14 s.d. H+3 di sekitar event sebelumnya
  if (!prev) return [];
  const out = [];
  for (let i = -14; i <= diffDays(prev.TanggalSelesai, prev.TanggalMulai) + 3; i++) {
    const t = addDays(prev.TanggalMulai, i);
    let pcs = 0; for (const h of db.PesananHeader.filter((x) => x.TanggalKirimAmbil === t)) for (const d of detailPesanan(h.PesananID)) pcs += d.QtyPesanAtauTitip;
    out.push({ t, label: new Date(t + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), pcs, inEvent: t >= prev.TanggalMulai && t <= prev.TanggalSelesai });
  }
  return out;
}

// ---------- master data ----------
export function simpanMaster(table, row) {
  const col = PREFIX[table][0];
  if (row[col] && byId(table, row[col])) Object.assign(byId(table, row[col]), row);
  else insert(table, row);
  save();
}
export function simpanResep(resepId, { HasilPerResepPcs, Catatan, lines }, buatVersiBaru) {
  let r = byId('ResepProduk', resepId);
  const dipakai = db.ProduksiBatch.some((b) => b.ResepID === resepId);
  if (buatVersiBaru || dipakai) { r.IsAktif = false; r = insert('ResepProduk', { ProdukID: r.ProdukID, HasilPerResepPcs, IsAktif: true, Catatan }); }
  else { r.HasilPerResepPcs = HasilPerResepPcs; r.Catatan = Catatan; db.ResepProdukDetail = db.ResepProdukDetail.filter((d) => d.ResepID !== r.ResepID); }
  for (const l of lines.filter((x) => x.BahanID && Number(x.gram) > 0)) insert('ResepProdukDetail', { ResepID: r.ResepID, BahanID: l.BahanID, QtyPerResepGram: r2(Number(l.gram)) });
  save(); return { resep: r, versiBaru: buatVersiBaru || dipakai };
}
export function simpanResepIsian(isianId, hasil, lines) {
  db.ResepIsian = db.ResepIsian.filter((r) => r.IsianID !== isianId);
  for (const l of lines.filter((x) => x.BahanID && Number(x.gram) > 0)) insert('ResepIsian', { IsianID: isianId, BahanMentahID: l.BahanID, TakaranBahanGram: r2(Number(l.gram)), HasilIsianGram: r2(Number(hasil)) });
  save();
}
// ---------- hapus (Delete pada CRUD) ----------
export function hapusPesanan(pid) {
  const h = byId('PesananHeader', pid); if (!h) throw new Error('Pesanan tidak ditemukan.');
  if (h.StatusPesanan !== 'dipesan' || detailPesanan(pid).some((d) => d.BatchProdukID))
    throw new Error('Hanya pesanan berstatus Dipesan yang belum diproduksi yang bisa dihapus.');
  db.PesananDetail = db.PesananDetail.filter((d) => d.PesananID !== pid);
  db.PesananHeader = db.PesananHeader.filter((x) => x.PesananID !== pid);
  save();
}
// relasi yang membuat data master tidak boleh dihapus (sama dengan ON DELETE RESTRICT di skema)
const REFS = {
  MsSupplier: [['PembelianBahan', 'SupplierID', 'nota belanja']],
  MsBahanBaku: [['BatchBahan', 'BahanID', 'batch stok'], ['ResepProdukDetail', 'BahanID', 'resep roti'], ['ResepIsian', 'IsianID', 'resep isian'], ['ResepIsian', 'BahanMentahID', 'resep isian']],
  MsProduk: [['ProduksiBatch', 'ProdukID', 'batch produksi'], ['PesananDetail', 'ProdukID', 'pesanan']],
  MsPelangganMitra: [['PesananHeader', 'PihakID', 'pesanan']],
  MsEventMusiman: [],
};
export function cekHapusMaster(table, id) {
  if (table === 'MsUser') return 'Akun user dihapus dari dashboard Supabase (Authentication → Users) karena terhubung ke login.';
  const col = PREFIX[table][0];
  for (const [t, c, label] of REFS[table] || []) {
    const n = db[t].filter((r) => r[c] === id).length;
    if (n) return `Tidak bisa dihapus: masih dipakai di ${n} ${label}.`;
  }
  return byId(table, id) ? null : 'Data tidak ditemukan.';
}
export function hapusMaster(table, id) {
  const alasan = cekHapusMaster(table, id); if (alasan) throw new Error(alasan);
  const col = PREFIX[table][0];
  if (table === 'MsProduk') { // resep milik produk ikut terhapus (belum pernah diproduksi/dipesan)
    const reseps = db.ResepProduk.filter((r) => r.ProdukID === id).map((r) => r.ResepID);
    db.ResepProdukDetail = db.ResepProdukDetail.filter((d) => !reseps.includes(d.ResepID));
    db.ResepProduk = db.ResepProduk.filter((r) => r.ProdukID !== id);
  }
  if (table === 'MsEventMusiman') db.PesananHeader.forEach((h) => { if (h.EventID === id) h.EventID = null; }); // ON DELETE SET NULL
  db[table] = db[table].filter((r) => r[col] !== id);
  save();
}

export function setSetting(k, v) { db.meta.settings[k] = v; save(); }
export function persist() { save(); }

// ---------- format ----------
const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtRp = (x) => 'Rp' + nf0.format(Math.round(x || 0));
export const fmtRpK = (x) => Math.abs(x) >= 1e6 ? 'Rp' + nf1.format(x / 1e6) + ' jt' : Math.abs(x) >= 1e3 ? 'Rp' + nf0.format(x / 1e3) + ' rb' : fmtRp(x);
export const fmtRpG = (x) => 'Rp' + nf2.format(x || 0);
export const fmtN = (x) => nf0.format(x || 0);
export const fmtG = (g) => (Math.abs(g) >= 10000 ? nf1.format(g / 1000) + ' kg' : nf0.format(Math.round(g || 0)) + ' g');
export const fmtPct = (x) => nf1.format(x || 0) + '%';
export const fmtTgl = (s, opt = { day: 'numeric', month: 'short', year: 'numeric' }) => s ? new Date(s + 'T00:00:00').toLocaleDateString('id-ID', opt) : '–';
// tanggal ringkas; tahun ditampilkan bila bukan tahun berjalan
export const fmtTglS = (s) => s ? fmtTgl(s, s.slice(0, 4) === todayStr().slice(0, 4) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' }) : '–';
export const fmtHari =(s) => new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// =====================================================================
// SEED — data contoh yang konsisten dengan skema, relatif terhadap hari ini
// =====================================================================
export function buildSeed(today) {
  const rand = rng(20261127);
  const D = { meta: { version: 1, seededFor: today, settings: { kapasitasPerKloter: 120, ambangExpiredHari: 2, hargaAcuan: 'rata', marginWarn: 30, marginDanger: 15 }, cadangan: {} } };
  TABLES.forEach((t) => (D[t] = []));
  const prev = db; db = D; // supaya insert/nextId bekerja
  const ts = (d) => d + ' 08:00:00';

  insert('MsUser', { UserNama: 'Nadia Christina', Username: 'owner', PasswordHash: hashPassword('owner123'), UserRole: 'owner', CreatedAt: ts(addDays(today, -400)) });
  insert('MsUser', { UserNama: 'Sari Wulandari', Username: 'dapur', PasswordHash: hashPassword('dapur123'), UserRole: 'staf', CreatedAt: ts(addDays(today, -380)) });
  insert('MsUser', { UserNama: 'Andi Pratama', Username: 'andi', PasswordHash: hashPassword('dapur123'), UserRole: 'staf', CreatedAt: ts(addDays(today, -120)) });

  insert('MsSupplier', { SupplierNama: 'Toko Bahan Kue Sumber Rejeki', SupplierKontak: '0812-3456-7781', SupplierAlamat: 'Jl. Pemuda No. 21', Catatan: 'Langganan utama, bisa antar' });
  insert('MsSupplier', { SupplierNama: 'Grosir Makmur Jaya', SupplierKontak: '0813-2200-1945', SupplierAlamat: 'Ruko Pasar Induk Blok B-7', Catatan: 'Murah untuk tepung & keju, minimal beli 5 kg' });
  insert('MsSupplier', { SupplierNama: 'Pasar Baru – Kios Ibu Ani', SupplierKontak: '0857-1100-3321', SupplierAlamat: 'Pasar Baru Los C-12', Catatan: 'Telur & kacang segar, bayar tunai' });

  const B = [
    ['Tepung Terigu Protein Tinggi', 'mentah', 5000, 180, 13, {}],
    ['Gula Pasir', 'mentah', 2000, 365, 17, {}],
    ['Ragi Instan', 'mentah', 100, 120, 90, {}],
    ['Telur Ayam', 'mentah', 1500, 14, 30, { GramPerPcs: 60 }],
    ['Mentega (Butter Blend)', 'mentah', 1000, 60, 80, {}],
    ['Susu Bubuk Full Cream', 'mentah', 500, 180, 110, {}],
    ['Garam', 'mentah', 200, 720, 8, {}],
    ['Cokelat Compound', 'mentah', 1000, 180, 70, {}],
    ['Kacang Merah', 'mentah', 1000, 180, 35, {}],
    ['Keju Cheddar', 'mentah', 800, 30, 130, {}],
    ['Isian Cokelat', 'isian', 0, 5, 0, {}],
    ['Isian Kacang Merah', 'isian', 0, 5, 0, {}],
  ];
  const base = {};
  B.forEach(([nama, tipe, min, exp, harga, ext]) => { const r = insert('MsBahanBaku', { BahanNama: nama, TipeBahan: tipe, SatuanDasar: 'gram', StokMinimum: min, MasaSimpanHari: exp, BeratJenis: 1, GramPerPcs: null, ...ext }); base[r.BahanID] = harga; });
  const ID = Object.fromEntries(D.MsBahanBaku.map((b) => [b.BahanNama.split(' ')[0] + (b.TipeBahan === 'isian' ? b.BahanNama.split(' ')[1] : ''), b.BahanID]));
  // ID.Tepung, ID.Gula, ID.Ragi, ID.Telur, ID.Mentega, ID.Susu, ID.Garam, ID.Cokelat, ID.Kacang, ID.Keju, ID.IsianCokelat, ID.IsianKacang

  [[ID.Cokelat, 600], [ID.Gula, 150], [ID.Mentega, 150], [ID.Susu, 100]].forEach(([b, g]) => insert('ResepIsian', { IsianID: ID.IsianCokelat, BahanMentahID: b, TakaranBahanGram: g, HasilIsianGram: 1000 }));
  [[ID.Kacang, 600], [ID.Gula, 350], [ID.Mentega, 50]].forEach(([b, g]) => insert('ResepIsian', { IsianID: ID.IsianKacang, BahanMentahID: b, TakaranBahanGram: g, HasilIsianGram: 1000 }));

  const P = [
    ['Roti Cokelat', 6000, 20, [[ID.IsianCokelat, 400]], 'Isi 20 g/pcs. Panggang 180°C 15 menit.'],
    ['Roti Kacang Merah', 6000, 20, [[ID.IsianKacang, 400]], 'Isi 20 g/pcs. Olesi kuning telur sebelum panggang.'],
    ['Roti Keju', 7000, 20, [[ID.Keju, 300]], 'Taburi keju parut 15 g/pcs.'],
    ['Roti Sobek Susu', 25000, 6, [], 'Loyang 20×20, 9 sobekan. Susu bubuk dinaikkan.'],
    ['Roti Tawar', 18000, 3, [], 'Loyang 22 cm. Tanpa telur.'],
  ];
  const dough = (name) => name === 'Roti Tawar'
    ? [[ID.Tepung, 1000], [ID.Gula, 60], [ID.Ragi, 11], [ID.Mentega, 60], [ID.Susu, 40], [ID.Garam, 15]]
    : [[ID.Tepung, 1000], [ID.Gula, 150], [ID.Ragi, 11], [ID.Telur, 100], [ID.Mentega, 100], [ID.Susu, name === 'Roti Sobek Susu' ? 100 : 40], [ID.Garam, 10]];
  P.forEach(([nama, harga, hasil, extra, cat]) => {
    const p = insert('MsProduk', { ProdukNama: nama, HargaJual: harga, MasaSimpanHari: 3, IsActive: true });
    const r = insert('ResepProduk', { ProdukID: p.ProdukID, HasilPerResepPcs: hasil, IsAktif: true, Catatan: cat });
    [...dough(nama), ...extra].forEach(([b, g]) => insert('ResepProdukDetail', { ResepID: r.ResepID, BahanID: b, QtyPerResepGram: g }));
  });
  const PR = Object.fromEntries(D.MsProduk.map((p) => [p.ProdukNama, p.ProdukID]));

  [['Ibu Rina Hartati', 'pelanggan_online', '0812-7788-1200', 'Perum Griya Asri B2/5'], ['Pak Budi Santoso', 'pelanggan_online', '0811-2345-9876', 'Jl. Melati 14'],
    ['Ibu Dewi Lestari', 'pelanggan_online', '0819-4455-6612', 'Jl. Kenanga 3'], ['Warung Bu Sri', 'mitra_titip_jual', '0852-3311-7788', 'Jl. Raya Timur 88'],
    ['Kantin SMA Harapan', 'mitra_titip_jual', '0858-9900-1122', 'SMA Harapan, Jl. Pendidikan 1'], ['Kopi Senja', 'mitra_titip_jual', '0821-6677-0099', 'Jl. Diponegoro 45']]
    .forEach(([n, t, w, a]) => insert('MsPelangganMitra', { PihakNama: n, TipePihak: t, NoWa: w, Alamat: a }));
  const PM = Object.fromEntries(D.MsPelangganMitra.map((p) => [p.PihakNama.split(' ').slice(-1)[0], p.PihakID])); // Hartati, Santoso, Lestari, Sri, Harapan, Senja

  [['Natal 2025', '2025-12-18', '2025-12-25', 'Pesanan hampers & parsel'], ['Idul Fitri 2026', '2026-03-13', '2026-03-21', 'Lebaran 20–21 Mar 2026'],
    ['Paskah 2026', '2026-03-30', '2026-04-05', 'Paskah 5 Apr 2026'], ['Natal 2026', '2026-12-18', '2026-12-25', 'Target: buka 2 kloter mulai 18 Des']]
    .forEach(([n, a, b, c]) => insert('MsEventMusiman', { EventNama: n, TanggalMulai: a, TanggalSelesai: b, Catatan: c }));

  // ---- pembelian 12 bulan: mingguan 12 minggu terakhir, dua-mingguan sebelumnya ----
  const factor = { SP001: {}, SP002: { [ID.Tepung]: .94, [ID.Gula]: .97, [ID.Mentega]: 1.05, [ID.Keju]: .95, _: 1.02 }, SP003: { [ID.Telur]: .9, [ID.Kacang]: .91, _: 1.06 } };
  const days = []; for (let d = 1; d <= 84; d += 7) days.push(d); for (let d = 98; d <= 364; d += 14) days.push(d);
  days.reverse().forEach((ago, i) => {
    const tgl = addDays(today, -ago); const sp = ['SP001', 'SP002', 'SP003'][i % 3]; const big = ago > 84 ? 2 : 1;
    const lines = [[ID.Tepung, 10000], [ID.Gula, 3000], [ID.Telur, 3000], [ID.Mentega, 2500], [ID.Susu, 1500]];
    if (i % 2 === 0 || big === 2) lines.push([ID.Ragi, 500], [ID.Cokelat, 3000], [ID.Keju, 2000]);
    if (i % 2 === 1 || big === 2) lines.push([ID.Kacang, 3000], [ID.Garam, 1000]);
    const infl = 1 + 0.09 * (1 - ago / 365);
    let total = 0; const rows = [];
    for (const [b, g0] of lines) {
      const g = g0 * big; const f = factor[sp][b] ?? factor[sp]._ ?? 1;
      const hpg = r4(base[b] * f * infl * (0.97 + rand() * 0.06));
      const harga = Math.round(g * hpg / 100) * 100; total += harga; rows.push({ b, g, harga });
    }
    const pb = insert('PembelianBahan', { SupplierID: sp, UserID: 'US001', TanggalBeli: tgl, TotalBiaya: total, FotoNotaUrl: null, Catatan: '', CreatedAt: ts(tgl) });
    for (const { b, g, harga } of rows) {
      const exp = addDays(tgl, bahan(b).MasaSimpanHari);
      const frac = ago <= 2 ? 1 : ago <= 8 ? 0.55 : ago <= 15 ? 0.18 : 0;
      const sisa = r2(Math.round(g * frac));
      const bb = insert('BatchBahan', { BahanID: b, PembelianID: pb.PembelianID, Sumber: 'pembelian', QtyAwalGram: g, QtySisaGram: sisa, HargaPerGram: r4(harga / g), TanggalMasuk: tgl, TanggalExpired: exp, StatusBatch: sisa > 0 ? 'tersedia' : 'habis' });
      insert('MutasiStokBahan', { BatchBahanID: bb.BatchBahanID, BatchProdukID: null, JenisMutasi: 'masuk_beli', QtyGram: g, TanggalOperasional: tgl, Catatan: `Nota ${pb.PembelianID}`, CreatedAt: ts(tgl) });
      if (sisa < g) insert('MutasiStokBahan', { BatchBahanID: bb.BatchBahanID, BatchProdukID: null, JenisMutasi: 'keluar_produksi', QtyGram: -r2(g - sisa), TanggalOperasional: addDays(tgl, Math.min(ago - 1, 6)), Catatan: 'Pemakaian produksi (rekap data historis)', CreatedAt: ts(tgl) });
    }
  });
  // mentega dibuat menipis agar daftar belanja muncul
  let mSisa = 650; for (const b of D.BatchBahan.filter((x) => x.BahanID === ID.Mentega && x.QtySisaGram > 0).sort((a, b) => b.TanggalMasuk.localeCompare(a.TanggalMasuk))) {
    const keep = Math.min(b.QtySisaGram, mSisa); const cut = r2(b.QtySisaGram - keep); mSisa -= keep;
    if (cut > 0) { b.QtySisaGram = keep; if (keep === 0) b.StatusBatch = 'habis'; insert('MutasiStokBahan', { BatchBahanID: b.BatchBahanID, BatchProdukID: null, JenisMutasi: 'keluar_produksi', QtyGram: -cut, TanggalOperasional: addDays(today, -1), Catatan: 'Pemakaian produksi (rekap data historis)', CreatedAt: ts(addDays(today, -1)) }); }
  }
  // isian kacang merah sisa masakan 2 hari lalu
  const ik = insert('BatchBahan', { BahanID: ID.IsianKacang, PembelianID: null, Sumber: 'produksi_isian', QtyAwalGram: 1200, QtySisaGram: 300, HargaPerGram: r4(hargaIsianDariResep(ID.IsianKacang)), TanggalMasuk: addDays(today, -2), TanggalExpired: addDays(today, 3), StatusBatch: 'tersedia' });
  insert('MutasiStokBahan', { BatchBahanID: ik.BatchBahanID, BatchProdukID: null, JenisMutasi: 'masuk_isian', QtyGram: 1200, TanggalOperasional: addDays(today, -2), Catatan: 'Hasil masak', CreatedAt: ts(addDays(today, -2)) });
  insert('MutasiStokBahan', { BatchBahanID: ik.BatchBahanID, BatchProdukID: null, JenisMutasi: 'keluar_produksi', QtyGram: -900, TanggalOperasional: addDays(today, -2), Catatan: 'Roti Kacang Merah K1', CreatedAt: ts(addDays(today, -2)) });

  // ---- histori pesanan 12 bulan ----
  const harga = Object.fromEntries(D.MsProduk.map((p) => [p.ProdukID, p.HargaJual]));
  const prodList = Object.values(PR);
  const evs = D.MsEventMusiman;
  const inEv = (t) => evs.some((e) => t >= e.TanggalMulai && t <= e.TanggalSelesai);
  const addOrder = (pihakId, kanal, tPesan, tKirim, items, status = 'selesai', evId = null) => {
    const h = insert('PesananHeader', { PihakID: pihakId, EventID: evId, UserID: 'US001', JenisKanal: kanal, TanggalPesan: tPesan, TanggalKirimAmbil: tKirim, StatusPesanan: status, TotalHarga: 0, CreatedAt: ts(tPesan) });
    for (const it of items) {
      const [pid, qty, kl = 1, terjual = kanal === 'pesanan_online' ? qty : 0, retur = 0, bp = null] = it;
      insert('PesananDetail', { PesananID: h.PesananID, ProdukID: pid, BatchProdukID: bp, QtyPesanAtauTitip: qty, QtyTerjual: terjual, QtyReturSisa: retur, HargaSatuanSaatItu: harga[pid], Subtotal: r2(terjual * harga[pid]), RencanaKloter: kl });
    }
    h.TotalHarga = r2(D.PesananDetail.filter((d) => d.PesananID === h.PesananID).reduce((s, d) => s + d.Subtotal, 0));
    return h;
  };
  const onl = [PM.Hartati, PM.Santoso, PM.Lestari];
  for (let ago = 365; ago >= 4; ago--) {
    const t = addDays(today, -ago); const wd = new Date(t + 'T00:00:00').getDay(); const ev = evs.find((e) => t >= e.TanggalMulai && t <= e.TanggalSelesai);
    const trend = 0.8 + 0.35 * (1 - ago / 365);
    const nOnline = ev ? 2 + (rand() < .5 ? 1 : 0) : rand() < 0.28 * trend ? 1 : 0;
    for (let k = 0; k < nOnline; k++) {
      const n = 1 + (rand() < .45 ? 1 : 0); const items = [];
      const pool = [...prodList].sort(() => rand() - .5).slice(0, n);
      for (const pid of pool) { const big = pid === PR['Roti Sobek Susu'] || pid === PR['Roti Tawar']; items.push([pid, big ? (ev ? 6 : 3) * (1 + Math.floor(rand() * 2)) : 5 * Math.round((ev ? 6 + rand() * 8 : 2 + rand() * 4) * trend)]); }
      addOrder(onl[Math.floor(rand() * 3)], 'pesanan_online', addDays(t, -2), t, items.map((x) => [x[0], Math.max(x[1], 3)]), 'selesai', ev?.EventID || null);
    }
    const mitra = wd === 1 ? [PM.Sri, PM.Harapan] : wd === 4 ? [PM.Senja] : [];
    for (const m of mitra) {
      const sel = m === PM.Senja ? [PR['Roti Cokelat'], PR['Roti Keju']] : m === PM.Harapan ? [PR['Roti Keju'], PR['Roti Kacang Merah']] : [PR['Roti Kacang Merah'], PR['Roti Cokelat']];
      addOrder(m, 'titip_jual', addDays(t, -1), t, sel.map((pid) => { const q = 5 * Math.round(3 * trend + rand() * 2) * (inEv(t) ? 2 : 1); const j = Math.min(q, Math.round(q * (0.78 + rand() * 0.2))); return [pid, q, 1, j, q - j]; }), 'selesai', ev?.EventID || null);
    }
  }
  // ---- produksi & titip yang masih berjalan (3 & 2 hari lalu) ----
  const mkBP = (ago, pid, layak, kloter = 1) => {
    const r = D.ResepProduk.find((x) => x.ProdukID === pid && x.IsAktif); const t = addDays(today, -ago);
    const jr = Math.ceil(layak / r.HasilPerResepPcs);
    return insert('ProduksiBatch', { ProdukID: pid, ResepID: r.ResepID, UserID: 'US001', TanggalProduksi: t, NomorKloter: kloter, JumlahResepDibuat: jr, QtyLayakJual: layak, QtyGagal: 0,
      TanggalExpired: addDays(t, 3), EstimasiHppPerUnit: r2(hppResep(r.ResepID).perPcs), CreatedAt: ts(t) });
  };
  const b3a = mkBP(3, PR['Roti Cokelat'], 20), b3b = mkBP(3, PR['Roti Keju'], 20);
  addOrder(PM.Senja, 'titip_jual', addDays(today, -4), addDays(today, -3), [[PR['Roti Cokelat'], 15, 1, 0, 0, b3a.BatchProdukID], [PR['Roti Keju'], 10, 1, 0, 0, b3b.BatchProdukID]], 'dikirim');
  addOrder(PM.Hartati, 'pesanan_online', addDays(today, -5), addDays(today, -3), [[PR['Roti Cokelat'], 5, 1, 5, 0, b3a.BatchProdukID], [PR['Roti Keju'], 10, 1, 10, 0, b3b.BatchProdukID]], 'selesai');
  const b2a = mkBP(2, PR['Roti Kacang Merah'], 40), b2b = mkBP(2, PR['Roti Cokelat'], 20);
  addOrder(PM.Sri, 'titip_jual', addDays(today, -3), addDays(today, -2), [[PR['Roti Kacang Merah'], 20, 1, 0, 0, b2a.BatchProdukID], [PR['Roti Cokelat'], 20, 1, 0, 0, b2b.BatchProdukID]], 'dikirim');
  addOrder(PM.Lestari, 'pesanan_online', addDays(today, -4), addDays(today, -2), [[PR['Roti Kacang Merah'], 20, 1, 20, 0, b2a.BatchProdukID]], 'selesai');
  const b1 = mkBP(1, PR['Roti Sobek Susu'], 6);
  addOrder(PM.Santoso, 'pesanan_online', addDays(today, -3), addDays(today, -1), [[PR['Roti Sobek Susu'], 6, 1, 6, 0, b1.BatchProdukID]], 'dikirim');
  // ---- pesanan hari ini & besok (belum diproduksi) ----
  const ev0 = (t) => evs.find((e) => t >= e.TanggalMulai && t <= e.TanggalSelesai)?.EventID || null;
  addOrder(PM.Hartati, 'pesanan_online', addDays(today, -2), today, [[PR['Roti Cokelat'], 20, 1, 20], [PR['Roti Keju'], 10, 1, 10]], 'dipesan', ev0(today));
  addOrder(PM.Harapan, 'titip_jual', addDays(today, -1), today, [[PR['Roti Keju'], 20, 1], [PR['Roti Kacang Merah'], 20, 1]], 'dipesan', ev0(today));
  addOrder(PM.Santoso, 'pesanan_online', addDays(today, -1), today, [[PR['Roti Sobek Susu'], 6, 2, 6], [PR['Roti Tawar'], 3, 2, 3]], 'dipesan', ev0(today));
  addOrder(PM.Senja, 'titip_jual', addDays(today, -1), today, [[PR['Roti Cokelat'], 15, 2], [PR['Roti Kacang Merah'], 10, 2]], 'dipesan', ev0(today));
  const tm = addDays(today, 1);
  addOrder(PM.Lestari, 'pesanan_online', today, tm, [[PR['Roti Cokelat'], 40, 1, 40]], 'dipesan', ev0(tm));
  addOrder(PM.Sri, 'titip_jual', today, tm, [[PR['Roti Kacang Merah'], 20, 1], [PR['Roti Cokelat'], 20, 1]], 'dipesan', ev0(tm));

  db = prev;
  return D;
}
