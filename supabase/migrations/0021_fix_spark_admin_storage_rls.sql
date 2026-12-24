-- Allow both approved Contributors and the Skuterran admin to upload Spark parking photos.
DROP POLICY IF EXISTS "Contributors upload parking photos" ON storage.objects;
CREATE POLICY "Contributors upload parking photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'parking-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_contributor = true
      )
    )
  );
