#!/bin/sh
set -e

# 0. Cek env wajib, beri pesan jelas (bukan error Prisma yang panjang).
missing=""
for v in DATABASE_URL SESSION_SECRET APP_URL; do
  eval "val=\${$v:-}"
  [ -z "$val" ] && missing="$missing $v"
done
if [ -n "$missing" ]; then
  echo "[fazt] ERROR: environment variable belum diisi di Coolify:$missing"
  echo "[fazt] Lihat docs/COOLIFY.md bagian 'Environment variables'."
  exit 1
fi
if [ ${#SESSION_SECRET} -lt 32 ]; then
  echo "[fazt] ERROR: SESSION_SECRET minimal 32 karakter (buat dengan: openssl rand -base64 48)."
  exit 1
fi
if [ -z "${DIRECT_URL:-}" ]; then
  export DIRECT_URL="$DATABASE_URL"
  echo "[fazt] PERINGATAN: DIRECT_URL kosong, memakai DATABASE_URL untuk migrasi."
  case "$DATABASE_URL" in
    *pgbouncer=true*|*:6543/*) echo "[fazt] PERINGATAN: DATABASE_URL adalah pooler transaksi Supabase (6543). Migrasi bisa gagal. Isi DIRECT_URL dengan Session pooler (port 5432).";;
  esac
fi

# 1. Migrasi database (pakai DIRECT_URL, bukan pooler).
echo "[fazt] Menjalankan migrasi database..."
npx prisma migrate deploy

# 2. RLS di semua tabel (aman diulang; menutup akses Data API Supabase untuk tabel baru).
npx prisma db execute --schema prisma/schema.prisma --file prisma/rls.sql >/dev/null && echo "[fazt] RLS aktif di semua tabel."

# 3. Seed data awal (idempoten: kota Manado, pricelist, role, akun Owner dari ADMIN_EMAIL/ADMIN_PASSWORD).
if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "[fazt] Seed data awal..."
  npx tsx prisma/seed.ts
fi

# 4. Data demo opsional (DEMO_DATA=true). Hapus dengan: npm run db:demo:clean
if [ "${DEMO_DATA:-false}" = "true" ]; then
  npx tsx --conditions=react-server prisma/demo.ts
fi

exec "$@"
