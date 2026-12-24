-- ============================================================================
-- SKUTERRAN — Sync User Avatars Across Profiles, OAuth Metadata & Explore RPCs
-- Run this in Supabase SQL Editor.
-- ============================================================================

-- 1. Backfill profiles.avatar_url and full_name from auth.users OAuth metadata
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT;

UPDATE public.profiles AS p
SET
  avatar_url = COALESCE(
    NULLIF(TRIM(p.avatar_url), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
  ),
  full_name = COALESCE(
    NULLIF(TRIM(p.full_name), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'name'), '')
  )
FROM auth.users AS u
WHERE u.id = p.id
  AND (
    (NULLIF(TRIM(p.avatar_url), '') IS NULL AND COALESCE(
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) IS NOT NULL)
    OR
    (NULLIF(TRIM(p.full_name), '') IS NULL AND COALESCE(
      NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'name'), '')
    ) IS NOT NULL)
  );

-- 2. Backfill Explore tables so existing posts/stories/comments reflect latest profiles
UPDATE public.explore_posts AS ep
SET
  avatar_url = p.avatar_url,
  username = COALESCE(NULLIF(TRIM(p.username), ''), ep.username)
FROM public.profiles AS p
WHERE p.id = ep.user_id
  AND (ep.avatar_url IS DISTINCT FROM p.avatar_url OR ep.username IS DISTINCT FROM COALESCE(NULLIF(TRIM(p.username), ''), ep.username));

UPDATE public.explore_stories AS es
SET
  avatar_url = p.avatar_url,
  username = COALESCE(NULLIF(TRIM(p.username), ''), es.username)
FROM public.profiles AS p
WHERE p.id = es.user_id
  AND (es.avatar_url IS DISTINCT FROM p.avatar_url OR es.username IS DISTINCT FROM COALESCE(NULLIF(TRIM(p.username), ''), es.username));

UPDATE public.explore_post_comments AS epc
SET
  avatar_url = p.avatar_url,
  username = COALESCE(NULLIF(TRIM(p.username), ''), epc.username)
FROM public.profiles AS p
WHERE p.id = epc.user_id
  AND (epc.avatar_url IS DISTINCT FROM p.avatar_url OR epc.username IS DISTINCT FROM COALESCE(NULLIF(TRIM(p.username), ''), epc.username));

UPDATE public.explore_story_comments AS esc
SET
  avatar_url = p.avatar_url,
  username = COALESCE(NULLIF(TRIM(p.username), ''), esc.username)
FROM public.profiles AS p
WHERE p.id = esc.user_id
  AND (esc.avatar_url IS DISTINCT FROM p.avatar_url OR esc.username IS DISTINCT FROM COALESCE(NULLIF(TRIM(p.username), ''), esc.username));

-- 3. Persist avatar_url & full_name on new Google / Email user signups
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), ''),
      split_part(NEW.email, '@', 1)
    ),
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), '')
    ),
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'picture'), '')
    )
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(
      NULLIF(TRIM(public.profiles.full_name), ''),
      NULLIF(TRIM(EXCLUDED.full_name), '')
    ),
    avatar_url = COALESCE(
      NULLIF(TRIM(public.profiles.avatar_url), ''),
      NULLIF(TRIM(EXCLUDED.avatar_url), '')
    );

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Keep Explore tables synced automatically when profiles.avatar_url or username changes
CREATE OR REPLACE FUNCTION public.sync_profile_social_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF (NEW.avatar_url IS DISTINCT FROM OLD.avatar_url) OR (NEW.username IS DISTINCT FROM OLD.username) THEN
    UPDATE public.explore_posts
    SET avatar_url = NEW.avatar_url,
        username = COALESCE(NULLIF(TRIM(NEW.username), ''), username)
    WHERE user_id = NEW.id;

    UPDATE public.explore_stories
    SET avatar_url = NEW.avatar_url,
        username = COALESCE(NULLIF(TRIM(NEW.username), ''), username)
    WHERE user_id = NEW.id;

    UPDATE public.explore_post_comments
    SET avatar_url = NEW.avatar_url,
        username = COALESCE(NULLIF(TRIM(NEW.username), ''), username)
    WHERE user_id = NEW.id;

    UPDATE public.explore_story_comments
    SET avatar_url = NEW.avatar_url,
        username = COALESCE(NULLIF(TRIM(NEW.username), ''), username)
    WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_profile_social_fields ON public.profiles;
CREATE TRIGGER trg_sync_profile_social_fields
  AFTER UPDATE OF avatar_url, username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_social_fields();

-- 5. Safe public profile lookup RPC (bypasses strict owner-only profiles RLS for social avatars)
DROP FUNCTION IF EXISTS public.get_public_profiles(UUID[]);
CREATE FUNCTION public.get_public_profiles(p_user_ids UUID[])
RETURNS TABLE (
  id UUID,
  username TEXT,
  full_name TEXT,
  avatar_url TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    COALESCE(NULLIF(TRIM(p.username), ''), 'Rider') AS username,
    p.full_name,
    COALESCE(
      NULLIF(TRIM(p.avatar_url), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) AS avatar_url
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE p.id = ANY(p_user_ids);
$$;

REVOKE ALL ON FUNCTION public.get_public_profiles(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_profiles(UUID[]) TO authenticated;

-- 6. Upgrade existing RPCs with OAuth metadata fallback for avatar_url
DROP FUNCTION IF EXISTS public.get_pending_contributor_requests();
CREATE FUNCTION public.get_pending_contributor_requests()
RETURNS TABLE (id uuid, username text, email text, avatar_url text, joined_at timestamptz, contributor_requested_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR lower(coalesce(auth.jwt() ->> 'email', '')) <> 'ghffrnyrms@gmail.com' THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT
    p.id,
    p.username,
    u.email::text,
    COALESCE(
      NULLIF(TRIM(p.avatar_url), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) AS avatar_url,
    p.created_at,
    p.contributor_requested_at
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE p.contributor_status = 'pending'
  ORDER BY p.contributor_requested_at ASC NULLS LAST;
END;
$$;
REVOKE ALL ON FUNCTION public.get_pending_contributor_requests() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_pending_contributor_requests() TO authenticated;

DROP FUNCTION IF EXISTS public.search_riders(TEXT);
DROP FUNCTION IF EXISTS public.search_riders(TEXT, DOUBLE PRECISION, DOUBLE PRECISION);
CREATE FUNCTION public.search_riders(search_query TEXT DEFAULT '', viewer_lat DOUBLE PRECISION DEFAULT NULL, viewer_lon DOUBLE PRECISION DEFAULT NULL)
RETURNS TABLE (
  id UUID, username TEXT, full_name TEXT, avatar_url TEXT, scooter_id TEXT,
  followers_count BIGINT, following_count BIGINT, total_trips BIGINT,
  total_distance_m DOUBLE PRECISION, is_following BOOLEAN,
  monthly_distance_m DOUBLE PRECISION, proximity_m DOUBLE PRECISION
)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, COALESCE(NULLIF(TRIM(p.username), ''), 'Rider'), p.full_name,
    COALESCE(
      NULLIF(TRIM(p.avatar_url), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) AS avatar_url,
    p.scooter_id,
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
  LEFT JOIN auth.users u ON u.id = p.id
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

DROP FUNCTION IF EXISTS public.get_rider_profile(UUID);
CREATE FUNCTION public.get_rider_profile(target_user_id UUID)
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
    COALESCE(
      NULLIF(TRIM(p.avatar_url), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) AS avatar_url,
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
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE p.id = target_user_id
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_rider_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rider_profile(UUID) TO authenticated;

DROP FUNCTION IF EXISTS public.get_story_viewers(UUID);
CREATE FUNCTION public.get_story_viewers(p_story_id UUID)
RETURNS TABLE (
  viewer_id UUID,
  username TEXT,
  avatar_url TEXT,
  viewed_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.viewer_id,
    COALESCE(NULLIF(TRIM(pr.username), ''), 'Rider') AS username,
    COALESCE(
      NULLIF(TRIM(pr.avatar_url), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) AS avatar_url,
    v.viewed_at
  FROM public.explore_story_views v
  JOIN public.explore_stories s ON s.id = v.story_id
  LEFT JOIN public.profiles pr ON pr.id = v.viewer_id
  LEFT JOIN auth.users u ON u.id = v.viewer_id
  WHERE v.story_id = p_story_id
    AND s.user_id = auth.uid()
    AND v.viewer_id <> auth.uid()
  ORDER BY v.viewed_at DESC
  LIMIT 100;
$$;
REVOKE ALL ON FUNCTION public.get_story_viewers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_story_viewers(UUID) TO authenticated;

DROP FUNCTION IF EXISTS public.get_explore_notifications();
CREATE FUNCTION public.get_explore_notifications()
RETURNS TABLE (
  activity_id TEXT,
  activity_type TEXT,
  actor_id UUID,
  actor_username TEXT,
  actor_avatar_url TEXT,
  target_id UUID,
  target_image_url TEXT,
  comment_body TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM (
    SELECT
      'pl-' || l.post_id::text || '-' || l.user_id::text AS activity_id,
      'post_like'::text AS activity_type,
      l.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), 'Rider') AS actor_username,
      COALESCE(
        NULLIF(TRIM(pr.avatar_url), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
      ) AS actor_avatar_url,
      p.id AS target_id,
      p.image_url AS target_image_url,
      NULL::text AS comment_body,
      l.created_at
    FROM public.explore_post_likes l
    JOIN public.explore_posts p ON p.id = l.post_id
    LEFT JOIN public.profiles pr ON pr.id = l.user_id
    LEFT JOIN auth.users u ON u.id = l.user_id
    WHERE p.user_id = auth.uid() AND l.user_id <> auth.uid()

    UNION ALL

    SELECT
      'pc-' || c.id::text AS activity_id,
      CASE
        WHEN c.parent_id IS NOT NULL AND parent_c.user_id = auth.uid() THEN 'post_reply'::text
        ELSE 'post_comment'::text
      END AS activity_type,
      c.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), NULLIF(TRIM(c.username), ''), 'Rider') AS actor_username,
      COALESCE(
        NULLIF(TRIM(pr.avatar_url), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'picture'), ''),
        c.avatar_url
      ) AS actor_avatar_url,
      p.id AS target_id,
      p.image_url AS target_image_url,
      c.body AS comment_body,
      c.created_at
    FROM public.explore_post_comments c
    JOIN public.explore_posts p ON p.id = c.post_id
    LEFT JOIN public.explore_post_comments parent_c ON parent_c.id = c.parent_id
    LEFT JOIN public.profiles pr ON pr.id = c.user_id
    LEFT JOIN auth.users u ON u.id = c.user_id
    WHERE (p.user_id = auth.uid() OR parent_c.user_id = auth.uid())
      AND c.user_id <> auth.uid()

    UNION ALL

    SELECT
      'sl-' || sl.story_id::text || '-' || sl.user_id::text AS activity_id,
      'story_like'::text AS activity_type,
      sl.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), 'Rider') AS actor_username,
      COALESCE(
        NULLIF(TRIM(pr.avatar_url), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
      ) AS actor_avatar_url,
      s.id AS target_id,
      s.image_url AS target_image_url,
      NULL::text AS comment_body,
      sl.created_at
    FROM public.explore_story_likes sl
    JOIN public.explore_stories s ON s.id = sl.story_id
    LEFT JOIN public.profiles pr ON pr.id = sl.user_id
    LEFT JOIN auth.users u ON u.id = sl.user_id
    WHERE s.user_id = auth.uid() AND sl.user_id <> auth.uid()

    UNION ALL

    SELECT
      'sc-' || sc.id::text AS activity_id,
      'story_comment'::text AS activity_type,
      sc.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), NULLIF(TRIM(sc.username), ''), 'Rider') AS actor_username,
      COALESCE(
        NULLIF(TRIM(pr.avatar_url), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'picture'), ''),
        sc.avatar_url
      ) AS actor_avatar_url,
      s.id AS target_id,
      s.image_url AS target_image_url,
      sc.body AS comment_body,
      sc.created_at
    FROM public.explore_story_comments sc
    JOIN public.explore_stories s ON s.id = sc.story_id
    LEFT JOIN public.profiles pr ON pr.id = sc.user_id
    LEFT JOIN auth.users u ON u.id = sc.user_id
    WHERE s.user_id = auth.uid() AND sc.user_id <> auth.uid()
  ) AS combined
  ORDER BY combined.created_at DESC
  LIMIT 60;
$$;
REVOKE ALL ON FUNCTION public.get_explore_notifications() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_explore_notifications() TO authenticated;

DROP FUNCTION IF EXISTS public.get_monthly_leaderboard(TIMESTAMPTZ, TIMESTAMPTZ);
CREATE FUNCTION public.get_monthly_leaderboard(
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
    COALESCE(
      NULLIF(TRIM(p.avatar_url), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    ) AS avatar_url,
    COALESCE(SUM(t.total_distance_m), 0)::DOUBLE PRECISION AS total_distance_m,
    COUNT(t.id)::BIGINT AS total_trips,
    COALESCE(SUM(t.total_duration_seconds), 0)::BIGINT AS total_duration_seconds
  FROM public.trips t
  LEFT JOIN public.profiles p ON p.id = t.user_id
  LEFT JOIN auth.users u ON u.id = t.user_id
  WHERE t.status = 'completed'
    AND t.start_time >= p_start
    AND t.start_time < p_end
  GROUP BY
    t.user_id,
    p.username,
    p.avatar_url,
    u.raw_user_meta_data->>'avatar_url',
    u.raw_user_meta_data->>'picture',
    p.created_at
  HAVING COALESCE(SUM(t.total_distance_m), 0) > 0 OR COUNT(t.id) > 0
  ORDER BY rank ASC
  LIMIT 100;
$$;
REVOKE ALL ON FUNCTION public.get_monthly_leaderboard(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_monthly_leaderboard(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

NOTIFY pgrst, 'reload schema';
