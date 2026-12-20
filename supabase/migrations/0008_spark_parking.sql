-- ============================================================================
-- SKUTERRAN — Spark (Scooter Parking) Table, RLS & Storage
-- Run this in Supabase SQL Editor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.scooter_parking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT 'Rider',
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  photos TEXT[] NOT NULL CHECK (cardinality(photos) BETWEEN 1 AND 3),
  charger_available BOOLEAN NOT NULL DEFAULT false,
  free_parking BOOLEAN NOT NULL DEFAULT true,
  location_type TEXT NOT NULL DEFAULT 'outdoor' CHECK (location_type IN ('indoor', 'outdoor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scooter_parking_created
  ON public.scooter_parking (created_at DESC);

ALTER TABLE public.scooter_parking ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view scooter parking" ON public.scooter_parking;
CREATE POLICY "Authenticated users can view scooter parking"
  ON public.scooter_parking FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users can insert scooter parking" ON public.scooter_parking;
CREATE POLICY "Users can insert scooter parking"
  ON public.scooter_parking FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own scooter parking" ON public.scooter_parking;
CREATE POLICY "Users can delete their own scooter parking"
  ON public.scooter_parking FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.scooter_parking TO authenticated;

-- Compressed parking photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('parking-photos', 'parking-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read parking photos" ON storage.objects;
CREATE POLICY "Public read parking photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'parking-photos');

DROP POLICY IF EXISTS "Authenticated upload parking photos" ON storage.objects;
CREATE POLICY "Authenticated upload parking photos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'parking-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
