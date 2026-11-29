# Setting Supabase untuk Fazt WebApp

Fazt hanya memakai **database Postgres** dari Supabase. Login, foto, dan API dikerjakan oleh aplikasi sendiri, jadi Supabase Auth dan Supabase Storage tidak perlu diaktifkan. Nama menu di dashboard Supabase bisa sedikit berbeda dari panduan ini karena tampilannya sering diperbarui.

## 1. Buat project

| Isian | Pilihan |
| --- | --- |
| Region | **Southeast Asia (Singapore)**, region terdekat ke Indonesia |
| Database password | Acak dan panjang, simpan di password manager. Hindari karakter `@ : / ? #` supaya URL koneksi tidak perlu di-encode |
| Plan | Free cukup untuk mencoba. Untuk produksi, pakai plan berbayar: project Free otomatis di-*pause* kalau lama tidak dipakai, dan backup harian hanya ada di plan berbayar |

## 2. Ambil connection string

Klik **Connect** di bagian atas dashboard. Pilih tab **ORMs → Prisma** (atau **Connection String**), lalu isi env di Coolify:

| Env | Pakai | Contoh bentuk |
| --- | --- | --- |
| `DATABASE_URL` | **Transaction pooler**, port **6543**, tambahkan `?pgbouncer=true&connection_limit=1` | `postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` | **Session pooler**, port **5432** (untuk migrasi) | `postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres` |

Kenapa `DIRECT_URL` pakai session pooler, bukan "Direct connection" (`db.<ref>.supabase.co`)? Alamat direct Supabase umumnya hanya IPv6, dan banyak VPS untuk Coolify hanya punya IPv4. Session pooler bisa diakses lewat IPv4 dan mendukung migrasi.

## 3. Keamanan: tutup Data API (penting)

Supabase otomatis membuka semua tabel di schema `public` lewat REST API (PostgREST), dan siapa pun yang memegang *anon key* bisa memakainya. Fazt tidak memakai API itu.

- **Sudah otomatis:** setiap container start, aplikasi mengaktifkan **Row Level Security (RLS) tanpa policy** di semua tabel. Akibatnya anon key tidak bisa membaca atau menulis apa pun. Aplikasi tetap bisa akses karena terhubung sebagai pemilik tabel.
- **Disarankan tambahan:** buka **Project Settings → Data API**, lalu matikan Data API, atau hapus `public` dari *Exposed schemas*.
- Cek di **Advisors → Security Advisor**. Peringatan "RLS disabled" seharusnya tidak muncul.

## 4. Migrasi dan seed

Tidak perlu dijalankan manual. Setiap container start di Coolify menjalankan:
1. `prisma migrate deploy` (pakai `DIRECT_URL`)
2. Aktifkan RLS di semua tabel
3. Seed: kota Manado, pricelist, role bawaan, akun Owner dari `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Aman diulang, data yang sudah ada tidak ditimpa.

Kalau ingin menjalankan dari komputer: isi `.env` dengan dua URL di atas, lalu jalankan `npx prisma migrate deploy && npm run db:seed`.

## 5. Backup dan pemantauan

- Plan berbayar: backup harian otomatis (**Database → Backups**). Point-in-time recovery adalah add-on terpisah.
- Plan Free: buat backup manual berkala dengan `pg_dump "$DIRECT_URL" > fazt-$(date +%F).sql`.
- Pantau ukuran database di **Reports**. Foto tidak disimpan di database, jadi ukurannya tetap kecil.

## Opsi: Supabase Storage sebagai S3

Supabase Storage punya endpoint yang kompatibel dengan S3, jadi bisa dipakai sebagai `STORAGE_DRIVER=s3`. Endpoint dan access key ada di **Storage → Settings → S3 Connection**. Isi `S3_FORCE_PATH_STYLE=true`. Bandingkan dulu kuota dan biaya egress-nya dengan penyedia S3 lain, karena klien sering mendownload ZIP berukuran besar.
