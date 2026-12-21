-- Admin controls for the designated Skuterran account.
-- Policies use the signed Supabase JWT email, never client-provided profile data.

CREATE POLICY "Skuterran admin can delete trips"
  ON public.trips FOR DELETE TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com');

CREATE POLICY "Skuterran admin can delete trip locations"
  ON public.trip_locations FOR DELETE TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com');

CREATE POLICY "Skuterran admin can add scooter parking"
  ON public.scooter_parking FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );

CREATE POLICY "Skuterran admin can delete scooter parking"
  ON public.scooter_parking FOR DELETE TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com');

CREATE POLICY "Skuterran admin can upload parking photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'parking-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );

CREATE POLICY "Skuterran admin can delete parking photos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'parking-photos'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );
