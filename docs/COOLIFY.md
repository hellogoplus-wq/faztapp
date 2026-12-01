# Deploy Fazt WebApp di Coolify

## 1. Buat resource

1. Coolify → **Projects → + New → Application**.
2. Sumber: GitHub repo `hellogoplus-wq/faztapp`, branch `main`.
3. **Build Pack: Dockerfile.** Dockerfile ada di root repo.
4. **Ports Exposes: `3000`.**
5. **Domain:** misalnya `https://app.fazt.photo`. Coolify mengurus HTTPS (Let's Encrypt) secara otomatis.
6. Health check sudah ada di image (`/api/health`). Kalau mau mengisinya di Coolify juga: path `/api/health`, port `3000`.

## 2. Environment variables

| Variabel | Wajib | Isi |
| --- | --- | --- |
| `DATABASE_URL` | ✓ | Transaction pooler Supabase (lihat `docs/SUPABASE.md`) |
| `DIRECT_URL` | ✓ | Session pooler Supabase |
| `SESSION_SECRET` | ✓ | Acak minimal 32 karakter: `openssl rand -base64 48`. **Jangan diganti setelah live:** semua user ter-logout dan QR yang sedang aktif jadi tidak valid |
| `APP_URL` | ✓ | Domain publik, misalnya `https://app.fazt.photo` (dipakai untuk link galeri dan QR) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | ✓ (pertama kali) | Akun Owner pertama. Password minimal 8 karakter. Setelah login, ganti password di **Akun saya**, lalu hapus `ADMIN_PASSWORD` dari env |
| `STORAGE_DRIVER` | ✓ | `s3` untuk produksi. `local` hanya kalau memakai volume (lihat poin 3) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | jika `s3` | Dari penyedia S3. Bucket **privat**. Cloudflare R2: lihat `docs/R2.md` (termasuk migrasi foto lama) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | – (disarankan) | Email notifikasi klien & OTP lupa password. Lihat `docs/EMAIL.md` |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | – | Verifikasi Search Console / Bing (lihat `docs/MARKETING.md`) |
| `META_CAPI_TOKEN`, `GA4_API_SECRET` | – (untuk iklan) | Konversi dari server (Purchase saat DP masuk). Pixel ID & GA4 ID diisi di Panel → Marketing |
| `RUN_SEED` | – | Default `true`. Isi `false` kalau tidak ingin seed setiap start |
| `DEMO_DATA` / `DEMO_PASSWORD` | – | `DEMO_DATA=true` membuat akun dan data demo setiap start. **Hanya untuk staging** |

Centang **Is Secret** untuk password, secret, dan key. **Jangan** centang *Build Variable* untuk env di atas; semuanya dipakai saat container berjalan.

Jika env wajib kosong, log deploy menampilkan `[fazt] ERROR: environment variable belum diisi di Coolify: ...`. Jika `DIRECT_URL` kosong, container memakai `DATABASE_URL` dan menampilkan peringatan. Untuk Supabase, tetap isi `DIRECT_URL` (Session pooler, port 5432) karena migrasi lewat pooler transaksi (port 6543) bisa gagal.

## 3. Storage lokal (jika belum ada S3)

> ⚠️ **Wajib.** Dengan `STORAGE_DRIVER=local` tanpa Persistent Storage, **semua foto hilang setiap redeploy** (galeri & portfolio tampil kosong/rusak). Dashboard Owner menampilkan peringatan merah bila ini terjadi.

Kalau sementara memakai `STORAGE_DRIVER=local`, tambahkan **Persistent Storage** di Coolify:
- Destination path: `/app/storage`

Tanpa volume ini, **semua foto hilang setiap kali redeploy.**

## 4. Deploy dan cek

1. Klik **Deploy**. Di log akan muncul `Menjalankan migrasi database...`, lalu `RLS aktif di semua tabel.`, lalu `Seed selesai.`
2. Buka `https://<domain>/api/health`. Harusnya muncul `{"ok":true}`.
3. Login di `https://<domain>/admin/login`.

## 5. Akun demo (staging)

Jalankan sekali dari **Terminal** container di Coolify:

```bash
DEMO_PASSWORD='password-demo-kamu' npm run db:demo
```

Hasilnya dicetak di layar: akun Owner demo, akun Fotografer demo, dan 3 link klien (QR check-in aktif, galeri sudah terbit, belum DP). Data demo dihapus dengan:

```bash
npm run db:demo:clean
```

## 6. Update aplikasi

Push ke `main`, lalu **Redeploy** (atau aktifkan *Auto Deploy* lewat GitHub App). Migrasi baru jalan otomatis saat container start.

## Spesifikasi server

Minimal 2 vCPU / 2 GB RAM (build Next.js dan pemrosesan foto dengan sharp butuh memori). Untuk upload banyak foto sekaligus, 4 GB lebih nyaman.
