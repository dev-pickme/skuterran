-- The Global list uses each rider's last completed trip endpoint as their last known location.
-- Only the distance is returned to clients. Trip coordinates remain private.
DROP FUNCTION IF EXISTS public.search_riders(TEXT);
CREATE FUNCTION public.search_riders(search_query TEXT DEFAULT '', viewer_lat DOUBLE PRECISION DEFAULT NULL, viewer_lon DOUBLE PRECISION DEFAULT NULL)
RETURNS TABLE (
  id UUID, username TEXT, full_name TEXT, avatar_url TEXT, scooter_id TEXT,
  followers_count BIGINT, following_count BIGINT, total_trips BIGINT,
  total_distance_m DOUBLE PRECISION, is_following BOOLEAN,
  monthly_distance_m DOUBLE PRECISION, proximity_m DOUBLE PRECISION
)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, COALESCE(NULLIF(TRIM(p.username), ''), 'Rider'), p.full_name, p.avatar_url, p.scooter_id,
    (SELECT COUNT(*) FROM public.user_follows f WHERE f.following_id = p.id),
    (SELECT COUNT(*) FROM public.user_follows f WHERE f.follower_id = p.id),
    (SELECT COUNT(*) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed'),
    (SELECT COALESCE(SUM(t.total_distance_m), 0) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed'),
    EXISTS (SELECT 1 FROM public.user_follows f WHERE f.follower_id = auth.uid() AND f.following_id = p.id),
    (SELECT COALESCE(SUM(t.total_distance_m), 0) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed' AND t.start_time >= date_trunc('month', CURRENT_TIMESTAMP)),
    CASE WHEN viewer_lat BETWEEN -90 AND 90 AND viewer_lon BETWEEN -180 AND 180 AND recent.end_latitude BETWEEN -90 AND 90 AND recent.end_longitude BETWEEN -180 AND 180
      THEN 6371000 * 2 * asin(least(1, sqrt(
        power(sin(radians(recent.end_latitude - viewer_lat) / 2), 2) +
        cos(radians(viewer_lat)) * cos(radians(recent.end_latitude)) * power(sin(radians(recent.end_longitude - viewer_lon) / 2), 2)
      ))) ELSE NULL END AS proximity_m
  FROM public.profiles p
  LEFT JOIN LATERAL (
    SELECT t.end_latitude, t.end_longitude FROM public.trips t
    WHERE t.user_id = p.id AND t.status = 'completed' AND t.end_latitude IS NOT NULL AND t.end_longitude IS NOT NULL
    ORDER BY t.end_time DESC NULLS LAST LIMIT 1
  ) recent ON true
  WHERE auth.uid() IS NOT NULL AND p.id <> auth.uid()
    AND (NULLIF(TRIM(search_query), '') IS NULL OR COALESCE(p.username, '') ILIKE '%' || TRIM(search_query) || '%' OR COALESCE(p.full_name, '') ILIKE '%' || TRIM(search_query) || '%')
  ORDER BY proximity_m ASC NULLS LAST, p.created_at ASC
  LIMIT 40;
$$;
REVOKE ALL ON FUNCTION public.search_riders(TEXT, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_riders(TEXT, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'trips'
    ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.trips;
  END IF;
END $$;
