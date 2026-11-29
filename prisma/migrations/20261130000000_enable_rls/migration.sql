-- Supabase membuka schema "public" lewat Data API (PostgREST) dengan anon key.
-- Aktifkan RLS tanpa policy di semua tabel agar data TIDAK bisa dibaca/ditulis lewat API itu.
-- Aplikasi tetap bisa akses karena terhubung sebagai pemilik tabel (RLS tidak berlaku untuk pemilik).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
