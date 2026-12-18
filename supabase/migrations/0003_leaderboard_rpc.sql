-- ============================================================================
-- SKUTERRAN — Monthly Leaderboard RPC (Privacy-safe aggregation)
-- Run this in Supabase SQL Editor.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_monthly_leaderboard(
  p_start TIMESTAMPTZ,
  p_end TIMESTAMPTZ
)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  username TEXT,
  avatar_url TEXT,
  total_distance_m DOUBLE PRECISION,
  total_trips BIGINT,
  total_duration_seconds BIGINT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY COALESCE(SUM(t.total_distance_m), 0) DESC, COUNT(t.id) DESC, p.created_at ASC
    ) AS rank,
    t.user_id,
    COALESCE(NULLIF(TRIM(p.username), ''), 'Rider') AS username,
    p.avatar_url,
    COALESCE(SUM(t.total_distance_m), 0)::DOUBLE PRECISION AS total_distance_m,
    COUNT(t.id)::BIGINT AS total_trips,
    COALESCE(SUM(t.total_duration_seconds), 0)::BIGINT AS total_duration_seconds
  FROM public.trips t
  LEFT JOIN public.profiles p ON p.id = t.user_id
  WHERE t.status = 'completed'
    AND t.start_time >= p_start
    AND t.start_time < p_end
  GROUP BY t.user_id, p.username, p.avatar_url, p.created_at
  HAVING COALESCE(SUM(t.total_distance_m), 0) > 0 OR COUNT(t.id) > 0
  ORDER BY rank ASC
  LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.get_monthly_leaderboard(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_monthly_leaderboard(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
