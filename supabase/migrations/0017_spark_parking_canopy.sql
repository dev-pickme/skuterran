-- Record whether an outdoor parking spot has a canopy.
ALTER TABLE public.scooter_parking
  ADD COLUMN IF NOT EXISTS has_canopy boolean NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';
