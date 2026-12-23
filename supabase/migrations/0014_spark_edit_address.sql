-- Only the uploader and the designated admin may edit parking addresses.
ALTER TABLE public.scooter_parking ENABLE ROW LEVEL SECURITY;

REVOKE UPDATE ON public.scooter_parking FROM authenticated;
GRANT UPDATE (address) ON public.scooter_parking TO authenticated;

DROP POLICY IF EXISTS "Owners and admin can update parking address" ON public.scooter_parking;
CREATE POLICY "Owners and admin can update parking address"
  ON public.scooter_parking FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  )
  WITH CHECK (
    auth.uid() = user_id
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );
