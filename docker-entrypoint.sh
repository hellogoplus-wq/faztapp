#!/bin/sh
set -e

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
