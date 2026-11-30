# Nocca Bakery — Sistem Manajemen Produksi

Final project LAB Database Technology. Website untuk mengelola produksi bakery UMKM Nocca Bakery: pesanan online dan titip jual, produksi per kloter dengan pemotongan stok FEFO, pencatatan belanja bahan, perhitungan HPP, dan estimasi kebutuhan menjelang hari raya.

**Website:** https://nocca-bakery.vercel.app — bisa dibuka di laptop maupun HP.

| Role | Username | Password | Akses |
| --- | --- | --- | --- |
| Owner | `owner` | `owner123` | Semua menu |
| Staf Dapur | `dapur` | `dapur123` | Mode Dapur saja (tanpa harga, supplier, dan omzet) |

## Teknologi

| Bagian | Yang dipakai |
| --- | --- |
| Database | PostgreSQL (Supabase) |
| Login | Supabase Auth |
| Website | HTML, CSS, JavaScript |
| Hosting | Vercel, deploy otomatis dari repo ini |

## Cara menjalankan

### 1. Online

Buka https://nocca-bakery.vercel.app lalu login dengan salah satu akun di atas.

### 2. Di komputer sendiri

Butuh Python 3 (sudah tersedia di macOS dan Linux; untuk Windows unduh di python.org).

```bash
git clone https://github.com/Christoo01/Nocca-Bakery.git
cd Nocca-Bakery
python3 -m http.server 5173
```

Buka http://localhost:5173 di browser. Website harus dibuka lewat server lokal seperti di atas, bukan dengan klik dua kali `index.html`.

Versi lokal tetap memakai database Supabase yang sama dengan versi online.

### 3. Dengan database Supabase sendiri

1. Buat proyek baru di https://supabase.com.
2. Buka **SQL Editor**, tempel seluruh isi `database/nocca_bakery.sql`, lalu klik **Run**.
3. Buka **Project Settings → API Keys**, salin **Project URL** dan **Publishable key** ke `js/config.js`.
4. Jalankan seperti langkah 2.

File `database/nocca_bakery.sql` juga bisa dijalankan di PostgreSQL biasa (pgAdmin atau psql) pada database kosong.

## Database

Terdiri dari **15 tabel inti** (sesuai ERD) dan **1 tabel konfigurasi**.

| Kelompok | Tabel |
| --- | --- |
| Akses & supplier | MsUser, MsSupplier |
| Bahan & belanja | MsBahanBaku, ResepIsian, PembelianBahan, BatchBahan, MutasiStokBahan |
| Produk & resep | MsProduk, ResepProduk, ResepProdukDetail |
| Pesanan | MsEventMusiman, MsPelangganMitra, PesananHeader, PesananDetail |
| Produksi | ProduksiBatch |
| Konfigurasi | app_settings — satu baris pengaturan aplikasi (kapasitas kloter, batas peringatan expired), tidak berelasi dengan tabel lain |

Alur data: Data Master → Belanja Bahan → Pesanan Masuk → Masak Isian → Produksi Kloter → Kirim / Titip Jual → Analitik Hari Raya.

Isi file `database/nocca_bakery.sql`:

- pembuatan tabel, primary key, foreign key, constraint, dan index;
- Row Level Security: owner bisa membaca dan mengubah semua tabel, staf hanya mendapat data Mode Dapur lewat fungsi `dapur_data`;
- fungsi `apply_changes` untuk menyimpan setiap perubahan dari website dalam satu transaksi;
- akun demo dan data contoh selama 12 bulan.

## Fitur

| Menu | Fungsi |
| --- | --- |
| Dashboard Harian | Jadwal pesanan hari ini per kloter, bahan yang perlu dibeli, peringatan expired, omzet bulan ini |
| Pesanan & Titip Jual | Tambah, ubah, dan hapus pesanan; status Dipesan → Diproduksi → Dikirim → Selesai; catat jumlah terjual dan retur titip jual |
| Produksi & Isian | Rekap jumlah resep dari pesanan, masak isian, eksekusi produksi per kloter dengan pemotongan stok FEFO |
| Belanja, Stok & Supplier | Nota belanja dengan foto, konversi kg/liter/pcs ke gram, stok per batch beserta tanggal expired, perbandingan harga antar supplier |
| Katalog Roti & Resep | Takaran resep roti dan isian, HPP dan margin yang mengikuti harga bahan terbaru |
| Laporan & Analitik | Omzet vs biaya belanja, produk terlaris, retur per mitra, estimasi bahan dan jumlah kloter menjelang hari raya |
| Mode Dapur | Daftar roti, isian, dan takaran hari ini untuk staf dapur |
| Data Master | Kelola user, supplier, bahan, produk, pelanggan/mitra, dan event hari raya |

## CRUD

| Operasi | Contoh di website |
| --- | --- |
| Create | Pesanan baru, catat belanja, masak isian, eksekusi kloter, tambah data master |
| Read | Dashboard, daftar pesanan, stok per batch, laporan, Mode Dapur |
| Update | Ubah pesanan, ubah status, catat terjual/retur, penyesuaian stok, ubah resep dan harga, ubah data master |
| Delete | Hapus pesanan berstatus Dipesan, hapus data master yang belum dipakai transaksi, hapus bahan dari resep |

## Struktur folder

```text
index.html                  halaman utama
css/styles.css              tampilan untuk laptop dan HP
js/config.js                alamat dan key Supabase
js/store.js                 koneksi ke database, logika FEFO, HPP, konversi satuan, laporan
js/pages.js                 halaman tiap menu
js/app.js                   login, navigasi, pembatasan akses owner/staf
js/ui.js, js/icons.js       komponen tampilan dan ikon
img/                        logo Nocca Bakery
database/nocca_bakery.sql   query database lengkap
```

## Deploy

Repo ini terhubung ke Vercel. Setiap push ke branch `main` otomatis memperbarui https://nocca-bakery.vercel.app.
