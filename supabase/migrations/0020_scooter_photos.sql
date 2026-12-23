INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('scooter-photos', 'scooter-photos', true, 5242880, ARRAY['image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read scooter photos" ON storage.objects;
CREATE POLICY "Public read scooter photos" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'scooter-photos');

DROP POLICY IF EXISTS "Admin upload scooter photos" ON storage.objects;
CREATE POLICY "Admin upload scooter photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'scooter-photos'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );

DROP POLICY IF EXISTS "Admin update scooter photos" ON storage.objects;
CREATE POLICY "Admin update scooter photos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'scooter-photos'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  )
  WITH CHECK (
    bucket_id = 'scooter-photos'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );

DROP POLICY IF EXISTS "Admin delete scooter photos" ON storage.objects;
CREATE POLICY "Admin delete scooter photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'scooter-photos'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );
