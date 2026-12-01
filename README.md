# Fazt WebApp

Aplikasi booking dan galeri klien Fazt Photo. Ini **Tahap 1 (MVP)** dari blueprint, dan database-nya sudah multi-kota dan multi-role sejak awal.

## Yang sudah jalan

| Bagian | Fitur |
| --- | --- |
| Situs publik | Landing page (hero folder kaca, cara kerja, **portfolio dari galeri klien yang mengizinkan**, layanan & harga mulai), pricelist per kota, form booking |
| Akun klien | Booking langsung membuat akun (email + password min. 8). `/masuk`, `/daftar`, `/akun`: sesi mendatang + QR, **setiap sesi jadi folder galeri** (glass folder), izin portfolio per sesi, ganti password |
| Booking | Harga dibekukan, pajak inklusif/eksklusif per kota, DP %, cek bentrok jadwal + jeda perjalanan, invoice klien |
| Check-in QR | QR di HP klien berganti tiap 60 detik. **Fotografer scan dari aplikasi** (`/fotografer/scan`, kamera HP) atau kamera HP biasa. Timer di kedua HP; saat habis: tambah waktu (cek bentrok) atau selesai. SLA 24 jam mulai saat selesai |
| Galeri klien | Love, pilih (kuota paket), komentar, download satu / ZIP semua / favorit / pilihan, share ke Instagram via menu share HP |
| Portal fotografer | `/fotografer`: jadwal sendiri, sesi perlu upload (SLA), ambil sesi yang belum ada fotografernya, scan QR, layar sesi (timer, akhiri, upload) |
| Panel tim | Kerangka dashboard dari registry *demostack-dashboard* (sidebar + topbar, mode gelap, pencarian ⌘K, notifikasi SLA). Dashboard KPI, booking, penugasan fotografer, pembayaran, upload, approve & terbit, pilih foto portfolio (★) |
| Pengaturan | Layanan, paket, add-on (termasuk tambah waktu), harga & pajak per kota, kota, user & role custom per kota |
| Kupon | Kupon % atau potongan Rp, bernama, batas waktu/kuota/kota/minimal transaksi, dihitung sebelum pajak. Klien dengan tanggal lahir otomatis dapat kupon ulang tahun 10% (7 hari sebelum s/d 30 hari sesudah, sekali pakai) |
| Kalender | Owner: kalender semua sesi + atur hari/jam libur kota (booking di rentang itu ditolak). Fotografer: kalender sesi sendiri + blok jam tidak tersedia (tidak bisa ditugaskan) |
| Portfolio | Upload manual oleh tim + foto dari galeri yang klien izinkan (★ pilihan tim, atau otomatis 3 foto pertama bila belum ada ★). Halaman `/portfolio` dengan filter layanan |
| Akun klien+ | Tanggal lahir (sekali isi), foto profil, daftar kupon |
| Hapus data | Khusus Owner (izin *Hapus data* / *Hapus pembayaran*): hapus pembayaran salah input, galeri, booking, user, kota tanpa booking. Semua tercatat di audit log |
| Notifikasi | Semua error & sukses tampil sebagai popup (jadwal penuh, hari libur, kupon ditolak, dll.); isian form tidak hilang saat error |
| Promo / launch deal | Menu **Promo**: judul, label, isi, gambar, kupon, tombol, periode (WITA), target kota. Tampil di `/promo`, landing, halaman kota, dan sebagai popup (sekali per pengunjung). Promo semua kota → popup di beranda; promo kota tertentu → popup di halaman kota itu |
| FAQ | Menu **FAQ**: tambah, ubah, urutkan, sembunyikan. Tampil di `/faq` dan 6 teratas di landing |
| Upload | Uploader bergaya *file-upload-1* (registry watermelon): tarik & lepas, progress per file nyata, ulangi yang gagal |
| Cek storage | Dashboard Owner memperingatkan bila file foto terbaru hilang dari storage (mis. redeploy tanpa Persistent Storage) |
| Kota & GPS | Titik GPS kota (GPS perangkat, cari nama kota, atau tempel link Google Maps). Klien bisa tekan **Kota terdekat**. Setiap kota punya halaman sendiri + deskripsi + portfolio kota itu (`/portfolio?kota=`) |
| Booking klien | **Tambah ke kalender** (.ics dengan pengingat 1 jam, atau Google Calendar), **Reschedule** 1x dengan alasan (wajib dikonfirmasi tim, dicek bentrok/libur ulang saat disetujui), **Cancel** (DP non-refundable, wajib centang persetujuan) |
| Bukti bayar | Klien upload bukti transfer (nominal, bank & nama rekening pengirim, foto/PDF). Tim cek → **Konfirmasi paid** (otomatis jadi pembayaran DP/pelunasan & booking terkonfirmasi) atau tolak dengan alasan. Notifikasi di lonceng, dashboard, dan filter "Perlu dicek". Siap ditambah QRIS/payment gateway |
| Portal fotografer+ | Menu **Booking** (tab mendatang/perlu upload/terbit, filter kota, cari), **file mentah** (upload RAW/ZIP s/d 2 GB tanpa membebani memori, atau link Google Drive + catatan untuk editor), **Profil** (data pribadi, alat, style, karakter, rekening, foto) yang terlihat Owner di menu Tim |
| Booking & Galeri | Tab per kota dengan jumlah booking, badge "Bukti bayar baru" / "Minta reschedule" |
| Review klien | Setelah sesi, klien kirim review sebagai **kartu pos** (bintang + pesan) yang dilipat jadi pesawat kertas dan terbang ke globe, mendarat di GPS kota Fazt-nya. Bisa diedit. Muncul di halaman booking & tombol di galeri. Menu **Review klien**: rata-rata, distribusi bintang, rating per fotografer, pilih yang tampil di website (hanya jika klien izinkan), balas. Review ≤3★ yang belum dibalas masuk notifikasi. Testimoni tampil di landing & halaman kota (nama disingkat) |
| Akun klien (tab) | Sesi · Galeri · Kupon · Ajak teman · Profil (tab tersimpan di URL, mis. `/akun?tab=kupon`) |
| Loyalti | Kupon terima kasih setelah review (default 10%, 180 hari). **Ajak teman**: kode unik per klien + link `/?ref=KODE` (otomatis terisi di form booking); teman diskon di booking pertama, pengajak dapat kupon kredit setelah DP teman masuk. Semua angka diatur di menu **Kupon → Program loyalti** |
| Keuangan | Menu **Keuangan**: uang masuk, refund, komisi, estimasi laba kotor, sisa tagihan, diskon, per kota & metode, ekspor CSV. Komisi fotografer (default % atau Rp/sesi, bisa per orang) dari nilai sesi tanpa pajak, dihitung saat galeri terbit. Fotografer: menu **Pendapatan** → ajukan pencairan ke rekening di profil; admin tandai sudah ditransfer (no. referensi) atau bayar langsung |
| PWA | Bisa dipasang di layar utama (Android/iPhone): manifest, ikon, service worker, halaman offline, ajakan "Pasang" di akun klien & portal fotografer. Data pribadi tidak disimpan di cache |
| Email & OTP | Notifikasi email ke klien (booking + DP, pembayaran, bukti ditolak, reschedule, galeri terbit, batal, kredit referral) via SMTP; menu **Email** (status, kirim tes, pilih notifikasi, log). **Lupa password** dengan kode OTP untuk klien & tim. Lihat `docs/EMAIL.md` |
| Auto-tone | Menu **Preset warna**. **Cara 1 (disarankan): kalibrasi dari pasangan foto**: upload 3–5 pasang foto "sebelum" (export Lightroom tanpa preset, atau JPG kamera) dan "sesudah" (hasil preset Fazt); sistem melatih 3D LUT 33³ dan memberi skor kemiripan jujur (uji silang leave-one-out). Menangkap WB, profile, HSL, dan sebagian besar Highlights/Shadows. Pasangan bisa ditambah/dihapus lalu dilatih ulang. **Cara 2: HALD/.cube** untuk preset sederhana; ada pemeriksaan otomatis (file JPG, putih jadi ungu, highlight terpotong). Saat upload galeri pilih "Auto-tone: preset" (±3 detik/foto 24 MP), kekuatan %, preset per layanan + default |
| SEO & AI agent | sitemap.xml, robots.txt (crawler AI diizinkan, area pribadi ditutup), judul/deskripsi/canonical per halaman, gambar share 1200×630 otomatis, JSON-LD (Organization, ProfessionalService per kota dengan geo & harga, FAQPage, Breadcrumb), `/llms.txt`, `/llms-full.txt`, `/api/public/catalog`, link booking prefill `?paket=&tanggal=&jam=` |
| Marketing | Menu **Marketing**: Meta Pixel, GA4, Google Ads, TikTok Pixel (setelah persetujuan cookie), event PageView/ViewContent/InitiateCheckout/Contact/Lead, **Purchase dari server** saat DP masuk (Meta Conversions API & GA4), atribusi UTM/fbclid/gclid per booking, pembuat link kampanye, laporan sumber booking & konversi. Lihat `docs/MARKETING.md` |
| Jadwal & slot jam | Form booking menampilkan **pilihan jam** per tanggal (jam penuh dicoret). Kapasitas = fotografer yang melayani kota itu & bebas (tidak diblok, tidak ada sesi lain + **jeda antar sesi**); jam hanya tertutup bila semua fotografer tidak bisa. Booking otomatis ditugaskan ke fotografer bebas dengan beban paling sedikit (bisa diganti admin). Per kota: jam buka/tutup, interval slot (15–120 mnt), jeda antar sesi. Fotografer mengatur **area kota** & "menerima sesi" di Profil (admin juga di Tim). Kota tanpa fotografer terdaftar = 1 sesi sekaligus. API `/api/public/slots` untuk AI agent |
| Add-on berjumlah | Add-on bisa dipilih beberapa kali (mis. tambahan orang × 3) dengan maks. & satuan per add-on; harga dikali jumlah |
| Keamanan | Password min. 8 untuk semua akun, bcrypt, sesi JWT httpOnly terpisah untuk tim dan klien, izin per aksi & per kota, RLS di semua tabel, audit log |

**Belum (tahap berikutnya):** penugasan otomatis yang adil (rotasi), auto-tone di server, payment gateway, notifikasi WA otomatis, toko cetak.

## Struktur UI

- **Tailwind CSS v4 + shadcn/ui** (`components.json`, style `radix-nova`). Komponen shadcn di `src/components/ui/`. Folder ini penting: CLI shadcn menaruh komponen di sana, dan semua import memakai `@/components/ui/...`.
- `src/components/ui/glass-folder-cards.tsx`: komponen Glass Folder (dipakai di akun klien & hero landing).
- `src/components/watermelon/demostack-dashboard/`: hasil `npx shadcn@latest add https://registry.watermelon.sh/r/demostack-dashboard.json` (sumber asli). Versi Fazt-nya di `src/components/admin/admin-shell.tsx`.
- Font: Montserrat (judul memakai bobot ExtraBold). Warna brand: biru logo `#0200A9`.

### Aturan check-in
- QR berlaku 60 detik (ditandatangani HMAC dengan `SESSION_SECRET`), dibuka 2 jam sebelum jadwal sampai 6 jam setelah jadwal selesai.
- Hanya akun dengan izin *Upload & atur foto galeri* di kota itu yang bisa check-in.
- Waktu sesi dihitung penuh sejak check-in. Tambah waktu menyambung dari akhir sesi.
- Harga tambah waktu: add-on **Extra 30 menit** di menu Harga & Pajak (kosong = opsi tidak muncul). Bisa menambah add-on tambah waktu lain (mis. 60 menit) di Layanan & Paket.

## Stack

Next.js 15 (App Router, React 19) · Tailwind v4 + shadcn/ui · PostgreSQL via Prisma (Supabase) · storage foto lokal atau S3-compatible · sharp untuk thumbnail/web.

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
Menghasilkan akun **Owner** (`owner@demo.fazt.photo`), **Fotografer** (`fotografer@demo.fazt.photo`), dan **Klien** (`klien@demo.fazt.photo`, 2 folder galeri + 2 sesi) dengan password yang sama.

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
4. Bertemu klien → fotografer buka **Scan QR** di portal fotografer, arahkan ke QR di HP klien → **Mulai sesi**. Waktu habis → klien memilih tambah waktu atau selesai (atau fotografer **Akhiri sesi**). Jam SLA 24 jam mulai. Cadangan bila HP klien mati: tombol *Sesi selesai tanpa QR (manual)* di detail booking.
5. Export JPG dari Lightroom (preset Fazt style) → **Upload**.
6. **Approve & terbitkan galeri** → **WA link galeri** ke klien.
7. Pelunasan → **Catat pembayaran** → **Tandai selesai**.

## Tes

```bash
npm test                          # logika harga, pajak, DP, kupon, ulang tahun, kalender, jadwal, SLA, izin
BASE_URL=http://localhost:3000 node e2e/flow.js      # alur utama di browser (Playwright), jangan ke produksi
BASE_URL=http://localhost:3000 node e2e/features.js  # kupon, kalender, portfolio, hapus data, dll.
BASE_URL=http://localhost:3000 node e2e/v3.js        # GPS kota, kalender, bukti bayar, reschedule, cancel, portal fotografer
BASE_URL=http://localhost:3000 node e2e/review.js    # review kartu pos → globe, moderasi, testimoni
BASE_URL=http://localhost:3000 node e2e/loyalty.js   # tab akun, kupon review, referral, keuangan & pencairan
EMAIL_TRANSPORT=log (di server uji) lalu:
BASE_URL=http://localhost:3000 node e2e/autotone-email.js  # email, OTP, auto-tone HALD
BASE_URL=http://localhost:3000 node e2e/calibrate.js       # kalibrasi preset dari pasangan foto
BASE_URL=http://localhost:3000 node e2e/slots.js           # pilihan jam, kapasitas fotografer, jeda, area, add-on berjumlah
```
