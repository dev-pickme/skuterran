-- Idempotent retries after a lost response or interrupted connection.
ALTER TABLE public.trip_locations
  ADD COLUMN IF NOT EXISTS client_point_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS trip_locations_client_point_id_key
  ON public.trip_locations(client_point_id);
