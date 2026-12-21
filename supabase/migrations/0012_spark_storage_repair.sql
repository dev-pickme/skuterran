-- Repair Spark photo storage and its upload access in one repeatable migration.
-- Keep this migration safe to re-run from the Supabase SQL editor.

-- Contributor access is also checked by the Storage RLS policy below. Make
-- sure the column exists even when this repair is applied by itself.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_contributor BOOLEAN NOT NULL DEFAULT false;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT (id, is_contributor) ON public.profiles TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'parking-photos',
  'parking-photos',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read parking photos" ON storage.objects;
CREATE POLICY "Public read parking photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'parking-photos');

DROP POLICY IF EXISTS "Contributors upload parking photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload parking photos" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own parking photos" ON storage.objects;
CREATE POLICY "Contributors upload parking photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'parking-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_contributor = true
    )
  );

DROP POLICY IF EXISTS "Users delete their parking photos" ON storage.objects;
CREATE POLICY "Users delete their parking photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'parking-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
