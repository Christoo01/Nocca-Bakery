# Nocca Bakery — Sistem Manajemen Produksi

Web untuk mengelola produksi bakery UMKM: pesanan online dan titip jual, produksi per kloter dengan pemotongan stok FEFO, belanja bahan, HPP, dan analitik hari raya. Database PostgreSQL (Supabase) dengan 15 tabel.

**Website:** https://nocca-bakery.vercel.app

| Role | Username | Password | Akses |
| --- | --- | --- | --- |
| Owner | `owner` | `owner123` | Semua menu |
| Staf Dapur | `dapur` | `dapur123` | Mode Dapur saja (tanpa harga, supplier, omzet) |

## Teknologi

- **Frontend:** HTML, CSS, JavaScript (ES modules), tanpa build step
- **Database:** PostgreSQL di Supabase, dengan Row Level Security dan fungsi RPC
- **Login:** Supabase Auth
- **Hosting:** Vercel

## Menjalankan project

### Cara 1 — online

Buka https://nocca-bakery.vercel.app, lalu login dengan akun di atas.

### Cara 2 — di komputer sendiri (memakai database Supabase yang sama)

Perlu Python 3, yang sudah ada di macOS dan Linux. Di Windows, unduh dari python.org.

```bash
git clone <link-repo-ini>
cd nocca-bakery
python3 -m http.server 5173
```

Buka http://localhost:5173. Halaman harus dibuka lewat server lokal, bukan klik dua kali `index.html`, karena browser memblokir ES modules dari `file://`.

### Cara 3 — dengan database Supabase sendiri

1. Buat proyek baru di https://supabase.com.
2. Buka **SQL Editor**, tempel seluruh isi `database/nocca_bakery.sql`, lalu klik **Run**. File ini membuat 15 tabel, aturan keamanan (RLS), fungsi RPC, akun demo, dan data contoh 12 bulan.
3. Buka **Project Settings → API Keys**. Salin **Project URL** dan **Publishable key** ke `js/config.js`.
4. Jalankan seperti Cara 2.

`database/nocca_bakery.sql` juga bisa dijalankan di PostgreSQL biasa (pgAdmin/psql) pada database kosong. Bagian khusus Supabase (auth, storage) dibuatkan pengganti minimal, tetapi login web tetap memerlukan Supabase.

## Fitur per menu

| Menu | Isi |
| --- | --- |
| Dashboard Harian | Jadwal pesanan hari ini (badge K1/K2), daftar belanja bahan yang kurang, peringatan expired bahan & roti titip jual, omzet |
| Pesanan & Titip Jual | Input pesanan online/konsinyasi, status Dipesan → Diproduksi → Dikirim → Selesai, catat terjual & retur, hapus pesanan |
| Produksi & Isian | Rekap resep otomatis dari pesanan → masak isian → eksekusi per kloter dengan potong stok FEFO |
| Belanja, Stok & Supplier | Nota digital + foto nota, konversi kg/ml/pcs ke gram, stok per batch + expired, perbandingan harga per gram antar supplier |
| Katalog Roti & Resep | Takaran resep roti & isian, kalkulator HPP & margin yang ikut harga bahan terbaru |
| Laporan & Analitik | Omzet vs biaya belanja, estimasi bahan (gram) & jumlah kloter menjelang hari raya dari data historis |
| Mode Dapur | Daftar roti, isian, dan takaran hari ini untuk staf (baca saja) |
| Data Master | User, supplier, bahan & isian, produk, pelanggan/mitra, event hari raya |

## CRUD

| Operasi | Di mana | Tabel |
| --- | --- | --- |
| **Create** | Pesanan baru, Catat belanja, Masak isian, Eksekusi kloter, Tambah di Data Master | PesananHeader, PesananDetail, PembelianBahan, BatchBahan, MutasiStokBahan, ProduksiBatch, tabel Ms* |
| **Read** | Dashboard, daftar pesanan, stok per batch, laporan, Mode Dapur | semua tabel |
| **Update** | Status pesanan, terjual/retur, penyesuaian stok, resep & harga jual, Ubah di Data Master | PesananHeader, PesananDetail, BatchBahan, ResepProduk, ResepProdukDetail, MsProduk, tabel Ms* |
| **Delete** | Hapus pesanan (status Dipesan), Hapus di Data Master (bila belum dipakai transaksi), hapus bahan dari resep | PesananHeader, PesananDetail, tabel Ms*, ResepProdukDetail |

## Database (15 tabel)

MsUser, MsSupplier, MsBahanBaku, ResepIsian, PembelianBahan, BatchBahan, MutasiStokBahan, MsProduk, ResepProduk, ResepProdukDetail, ProduksiBatch, MsEventMusiman, MsPelangganMitra, PesananHeader, PesananDetail.

Alur: Data Master → Belanja Bahan → Pesanan Masuk → Masak Isian → Produksi Kloter → Kirim/Titip Jual → Analitik Hari Raya.

Keamanan:

- **Owner** membaca dan menulis semua tabel.
- **Staf** tidak bisa membaca tabel langsung; Mode Dapur memakai RPC `dapur_data`, yang tidak mengirim harga, supplier, omzet, atau data pelanggan.
- **Setiap aksi** dikirim sebagai satu transaksi lewat RPC `apply_changes`, dengan pengecekan konflik bila data diubah dari dua perangkat.

## Struktur folder

```text
index.html            halaman utama
css/styles.css        tampilan (warna cokelat/karamel/krem, font Plus Jakarta Sans)
js/config.js          URL & publishable key Supabase
js/store.js           data, sinkronisasi Supabase, FEFO, HPP, konversi, laporan, generator data contoh
js/pages.js           7 menu + Data Master
js/app.js             login, routing, cek role
js/ui.js, icons.js    modal, toast, grafik SVG, ikon
database/nocca_bakery.sql   file query lengkap (skema + keamanan + RPC + data contoh)
```

## Deploy ulang ke Vercel

Proyek Vercel `nocca-bakery` menyajikan folder ini apa adanya sebagai situs statis. Cara termudah: hubungkan repo GitHub ini ke proyek Vercel (Settings → Git). Setelah itu setiap push ke `main` otomatis ter-deploy. Atur Build Command kosong dan Output Directory `.`.
