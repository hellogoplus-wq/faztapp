# Fazt WebApp

Aplikasi booking dan galeri klien Fazt Photo. Ini **Tahap 1 (MVP)** dari blueprint, dan database-nya sudah multi-kota dan multi-role sejak awal.

## Yang sudah jalan

| Bagian | Fitur |
| --- | --- |
| Situs publik | Beranda, pilih kota, pricelist otomatis sesuai harga kota, form booking |
| Booking | Harga dibekukan saat dipesan, pajak inklusif/eksklusif, DP %, cek bentrok jadwal + jeda perjalanan, halaman status & invoice klien |
| Galeri klien | Link rahasia per sesi, love, pilih (dengan kuota paket), komentar per foto, download satu / ZIP semua / ZIP favorit / ZIP pilihan, share ke Instagram lewat menu share HP |
| Check-in QR | Setelah DP, HP klien menampilkan QR yang berganti tiap 60 detik. Fotografer scan dengan kamera HP → sesi resmi mulai. Timer di HP klien & fotografer; saat habis ada bunyi/getar/notifikasi dan klien memilih **tambah waktu** (ditolak jika bentrok sesi berikutnya) atau **selesai**. Jam mulai/selesai tercatat, SLA 24 jam mulai saat sesi selesai |
| Panel tim | Dashboard (sesi/bulan, % galeri tepat 24 jam, uang masuk, antrian SLA), daftar booking + filter, catat DP/pelunasan/refund, alur status, upload foto (3 paralel, ulang yang gagal), approve & terbit, tombol WA invoice & WA link galeri |
| Pengaturan | Layanan, paket, add-on, harga per kota, pajak per kota, kota baru, user, role custom dengan izin per kota |
| Keamanan | Login bcrypt + sesi JWT httpOnly, izin dicek di server per aksi & per kota, audit log semua perubahan penting |

**Belum (tahap berikutnya):** portal fotografer, penugasan adil, auto-tone di server, payment gateway otomatis, notifikasi WA otomatis, toko cetak. Lihat blueprint.

### Aturan check-in
- QR berlaku 60 detik (ditandatangani HMAC dengan `SESSION_SECRET`), dibuka 2 jam sebelum jadwal sampai 6 jam setelah jadwal selesai.
- Hanya akun dengan izin *Upload & atur foto galeri* di kota itu yang bisa check-in.
- Waktu sesi dihitung penuh sejak check-in. Tambah waktu menyambung dari akhir sesi.
- Harga tambah waktu: add-on **Extra 30 menit** di menu Harga & Pajak (kosong = opsi tidak muncul). Bisa menambah add-on tambah waktu lain (mis. 60 menit) di Layanan & Paket.

## Stack

Next.js 14 (App Router) · PostgreSQL via Prisma (Supabase) · storage foto lokal atau S3-compatible · sharp untuk thumbnail/web.

## Jalankan di komputer (dev)

```bash
npm install
cp .env.example .env    # isi DATABASE_URL, DIRECT_URL, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npx prisma migrate deploy
npm run db:seed         # kota Manado, pricelist, role bawaan, akun Owner
npm run dev
```

Situs: http://localhost:3000 · Panel tim: http://localhost:3000/admin

## Deploy

**Panduan lengkap:** [`docs/COOLIFY.md`](docs/COOLIFY.md) (Docker + Coolify) dan [`docs/SUPABASE.md`](docs/SUPABASE.md) (database). Ringkasan di bawah.

## Akun demo

```bash
DEMO_PASSWORD='password-demo' npm run db:demo     # Owner + Fotografer demo, 3 link klien (QR aktif, galeri terbit, belum DP)
npm run db:demo:clean                             # hapus semua data demo
```
Klien tidak punya akun: mereka masuk lewat link booking `/b/<kode>` dan link galeri `/g/<token>`.

### 1. Database: Supabase
1. Buat project di Supabase.
2. Buka **Project Settings → Database → Connection string**:
   - `DATABASE_URL` = *Transaction pooler* (port 6543), tambahkan `?pgbouncer=true&connection_limit=1`
   - `DIRECT_URL` = *Session/Direct* (port 5432)
3. Dari komputer: `npx prisma migrate deploy && npm run db:seed`

### 2. Storage foto: S3-compatible
Isi di `.env`:
```
STORAGE_DRIVER="s3"
S3_ENDPOINT="https://..."      # endpoint penyedia
S3_REGION="auto"               # atau region penyedia
S3_BUCKET="fazt-photos"
S3_ACCESS_KEY_ID="..."
S3_SECRET_ACCESS_KEY="..."
S3_FORCE_PATH_STYLE="true"     # umumnya true untuk penyedia non-AWS
```
Bucket **tidak perlu publik**. Foto selalu dilayani lewat aplikasi setelah token galeri dicek.

Saat memilih penyedia, perhatikan **biaya egress (download)**. Klien mendownload ZIP berukuran besar, jadi biaya egress sering lebih menentukan daripada biaya penyimpanan.

### 3. Hosting aplikasi
Butuh **server Node.js yang berjalan terus** (VPS, Railway, Render, Fly.io, dsb.):

```bash
npm ci && npm run build && npm start
```

Vercel dan hosting serverless sejenis **tidak disarankan** untuk aplikasi ini. Batas ukuran request-nya kecil, sementara satu JPG hasil Lightroom sering lebih dari 10 MB. Upload ZIP besar juga butuh waktu proses panjang.

Wajib di produksi: `SESSION_SECRET` acak (`openssl rand -base64 48`), `APP_URL` = domain asli, HTTPS.

## Alur kerja harian

1. Klien booking di `/kota/manado` → dapat halaman status + instruksi DP.
2. Tim: **Booking & Galeri → klik booking → WA invoice**.
3. DP masuk → **Catat pembayaran** → status otomatis *Terkonfirmasi*. Halaman booking klien kini menampilkan QR check-in (aktif 2 jam sebelum jadwal).
4. Bertemu klien → fotografer scan QR di HP klien dengan kamera HP → **Mulai sesi**. Waktu habis → klien memilih tambah waktu atau selesai (atau fotografer **Akhiri sesi**). Jam SLA 24 jam mulai. Cadangan bila HP klien mati: tombol *Sesi selesai tanpa QR (manual)* di detail booking.
5. Export JPG dari Lightroom (preset Fazt style) → **Upload**.
6. **Approve & terbitkan galeri** → **WA link galeri** ke klien.
7. Pelunasan → **Catat pembayaran** → **Tandai selesai**.

## Tes

```bash
npm test                          # logika harga, pajak, DP, jadwal, SLA, izin
BASE_URL=http://localhost:3000 node e2e/flow.js   # alur lengkap di browser (Playwright), jangan ke produksi
```
