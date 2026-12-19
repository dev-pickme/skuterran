-- ============================================================================
-- SKUTERRAN — Global Riders, Follow System & Friend Profiles
-- Run this in Supabase SQL Editor.
-- ============================================================================

-- 1. USER FOLLOWS TABLE
CREATE TABLE IF NOT EXISTS public.user_follows (
  follower_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT user_follows_no_self_follow CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_user_follows_following
  ON public.user_follows (following_id);

ALTER TABLE public.user_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view follows" ON public.user_follows;
CREATE POLICY "Authenticated users can view follows"
  ON public.user_follows FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users can follow others" ON public.user_follows;
CREATE POLICY "Users can follow others"
  ON public.user_follows FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = follower_id);

DROP POLICY IF EXISTS "Users can unfollow others" ON public.user_follows;
CREATE POLICY "Users can unfollow others"
  ON public.user_follows FOR DELETE
  TO authenticated
  USING (auth.uid() = follower_id);

GRANT SELECT, INSERT, DELETE ON public.user_follows TO authenticated;

-- 2. SEARCH RIDERS RPC
CREATE OR REPLACE FUNCTION public.search_riders(search_query TEXT DEFAULT '')
RETURNS TABLE (
  id UUID,
  username TEXT,
  full_name TEXT,
  avatar_url TEXT,
  scooter_id TEXT,
  followers_count BIGINT,
  following_count BIGINT,
  total_trips BIGINT,
  total_distance_m DOUBLE PRECISION,
  is_following BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    COALESCE(NULLIF(TRIM(p.username), ''), 'Rider') AS username,
    p.full_name,
    p.avatar_url,
    p.scooter_id,
    (SELECT COUNT(*) FROM public.user_follows f WHERE f.following_id = p.id)::BIGINT AS followers_count,
    (SELECT COUNT(*) FROM public.user_follows f WHERE f.follower_id = p.id)::BIGINT AS following_count,
    (SELECT COUNT(*) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed')::BIGINT AS total_trips,
    (SELECT COALESCE(SUM(t.total_distance_m), 0) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed')::DOUBLE PRECISION AS total_distance_m,
    EXISTS (
      SELECT 1 FROM public.user_follows f
      WHERE f.follower_id = auth.uid() AND f.following_id = p.id
    ) AS is_following
  FROM public.profiles p
  WHERE p.id <> COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::UUID)
    AND (
      NULLIF(TRIM(search_query), '') IS NULL
      OR COALESCE(p.username, '') ILIKE '%' || TRIM(search_query) || '%'
      OR COALESCE(p.full_name, '') ILIKE '%' || TRIM(search_query) || '%'
    )
  ORDER BY followers_count DESC, total_distance_m DESC, p.created_at ASC
  LIMIT 40;
$$;

REVOKE ALL ON FUNCTION public.search_riders(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_riders(TEXT) TO authenticated;

-- 3. GET RIDER PROFILE RPC
CREATE OR REPLACE FUNCTION public.get_rider_profile(target_user_id UUID)
RETURNS TABLE (
  id UUID,
  username TEXT,
  full_name TEXT,
  avatar_url TEXT,
  scooter_id TEXT,
  created_at TIMESTAMPTZ,
  followers_count BIGINT,
  following_count BIGINT,
  total_trips BIGINT,
  total_distance_m DOUBLE PRECISION,
  total_duration_seconds BIGINT,
  is_following BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    COALESCE(NULLIF(TRIM(p.username), ''), 'Rider') AS username,
    p.full_name,
    p.avatar_url,
    p.scooter_id,
    p.created_at,
    (SELECT COUNT(*) FROM public.user_follows f WHERE f.following_id = p.id)::BIGINT AS followers_count,
    (SELECT COUNT(*) FROM public.user_follows f WHERE f.follower_id = p.id)::BIGINT AS following_count,
    (SELECT COUNT(*) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed')::BIGINT AS total_trips,
    (SELECT COALESCE(SUM(t.total_distance_m), 0) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed')::DOUBLE PRECISION AS total_distance_m,
    (SELECT COALESCE(SUM(t.total_duration_seconds), 0) FROM public.trips t WHERE t.user_id = p.id AND t.status = 'completed')::BIGINT AS total_duration_seconds,
    EXISTS (
      SELECT 1 FROM public.user_follows f
      WHERE f.follower_id = auth.uid() AND f.following_id = p.id
    ) AS is_following
  FROM public.profiles p
  WHERE p.id = target_user_id
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_rider_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rider_profile(UUID) TO authenticated;

-- 4. GET RIDER RECENT TRIPS RPC (Track Record)
CREATE OR REPLACE FUNCTION public.get_rider_trips(target_user_id UUID)
RETURNS TABLE (
  id UUID,
  trip_type TEXT,
  destination_name TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  total_distance_m DOUBLE PRECISION,
  total_duration_seconds INTEGER,
  average_speed_kmh DOUBLE PRECISION,
  max_speed_kmh DOUBLE PRECISION
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.trip_type,
    t.destination_name,
    t.start_time,
    t.end_time,
    t.total_distance_m,
    t.total_duration_seconds,
    t.average_speed_kmh,
    t.max_speed_kmh
  FROM public.trips t
  WHERE t.user_id = target_user_id
    AND t.status = 'completed'
  ORDER BY t.start_time DESC
  LIMIT 20;
$$;

REVOKE ALL ON FUNCTION public.get_rider_trips(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rider_trips(UUID) TO authenticated;

-- 5. GET RIDER FOLLOWERS / FOLLOWING LIST RPC
CREATE OR REPLACE FUNCTION public.get_rider_follows(
  target_user_id UUID,
  kind TEXT DEFAULT 'followers'
)
RETURNS TABLE (
  id UUID,
  username TEXT,
  full_name TEXT,
  avatar_url TEXT,
  is_following BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    COALESCE(NULLIF(TRIM(p.username), ''), 'Rider') AS username,
    p.full_name,
    p.avatar_url,
    EXISTS (
      SELECT 1 FROM public.user_follows me
      WHERE me.follower_id = auth.uid() AND me.following_id = p.id
    ) AS is_following
  FROM public.user_follows f
  JOIN public.profiles p
    ON p.id = CASE
      WHEN kind = 'following' THEN f.following_id
      ELSE f.follower_id
    END
  WHERE (kind = 'following' AND f.follower_id = target_user_id)
     OR (kind <> 'following' AND f.following_id = target_user_id)
  ORDER BY f.created_at DESC
  LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.get_rider_follows(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rider_follows(UUID, TEXT) TO authenticated;

-- 6. GET MY FOLLOW COUNTS RPC
CREATE OR REPLACE FUNCTION public.get_my_follow_counts()
RETURNS TABLE (
  followers_count BIGINT,
  following_count BIGINT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT COUNT(*) FROM public.user_follows WHERE following_id = auth.uid())::BIGINT AS followers_count,
    (SELECT COUNT(*) FROM public.user_follows WHERE follower_id = auth.uid())::BIGINT AS following_count;
$$;

REVOKE ALL ON FUNCTION public.get_my_follow_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_follow_counts() TO authenticated;
