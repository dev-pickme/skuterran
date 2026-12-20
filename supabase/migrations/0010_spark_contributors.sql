-- Contributor is a self-service opt-in in Settings, disabled by default.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_contributor BOOLEAN NOT NULL DEFAULT false;

-- Replace the previous insert policy: UI checks alone must not grant writes.
DROP POLICY IF EXISTS "Users can insert scooter parking" ON public.scooter_parking;
DROP POLICY IF EXISTS "Contributors can insert scooter parking" ON public.scooter_parking;
CREATE POLICY "Contributors can insert scooter parking"
  ON public.scooter_parking FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_contributor = true
    )
  );

DROP POLICY IF EXISTS "Authenticated upload parking photos" ON storage.objects;
DROP POLICY IF EXISTS "Contributors upload parking photos" ON storage.objects;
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

-- Allow cleanup of the user's uploaded photos if saving a spot fails.
DROP POLICY IF EXISTS "Users delete their parking photos" ON storage.objects;
CREATE POLICY "Users delete their parking photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'parking-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
