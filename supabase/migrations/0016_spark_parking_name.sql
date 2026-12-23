-- Give every parking spot a clear, user-facing location name.
ALTER TABLE public.scooter_parking
  ADD COLUMN IF NOT EXISTS name text;

UPDATE public.scooter_parking
SET name = COALESCE(
  NULLIF(BTRIM(name), ''),
  NULLIF(BTRIM(SPLIT_PART(address, ',', 1)), ''),
  'Parking Spot'
)
WHERE name IS NULL OR BTRIM(name) = '';

ALTER TABLE public.scooter_parking
  ALTER COLUMN name SET NOT NULL;

-- Parking owners and the designated admin may edit the display name and address.
REVOKE UPDATE ON public.scooter_parking FROM authenticated;
GRANT UPDATE (name, address) ON public.scooter_parking TO authenticated;

NOTIFY pgrst, 'reload schema';
