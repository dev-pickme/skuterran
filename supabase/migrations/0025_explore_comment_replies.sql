-- ============================================================================
-- SKUTERRAN — Comment Replies Support for Explore Posts
-- Run this in Supabase SQL Editor.
-- ============================================================================

ALTER TABLE public.explore_post_comments
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.explore_post_comments(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_explore_post_comments_parent
  ON public.explore_post_comments (parent_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.get_explore_notifications()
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
      pr.avatar_url AS actor_avatar_url,
      p.id AS target_id,
      p.image_url AS target_image_url,
      NULL::text AS comment_body,
      l.created_at
    FROM public.explore_post_likes l
    JOIN public.explore_posts p ON p.id = l.post_id
    LEFT JOIN public.profiles pr ON pr.id = l.user_id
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
      COALESCE(pr.avatar_url, c.avatar_url) AS actor_avatar_url,
      p.id AS target_id,
      p.image_url AS target_image_url,
      c.body AS comment_body,
      c.created_at
    FROM public.explore_post_comments c
    JOIN public.explore_posts p ON p.id = c.post_id
    LEFT JOIN public.explore_post_comments parent_c ON parent_c.id = c.parent_id
    LEFT JOIN public.profiles pr ON pr.id = c.user_id
    WHERE (p.user_id = auth.uid() OR parent_c.user_id = auth.uid())
      AND c.user_id <> auth.uid()

    UNION ALL

    SELECT
      'sl-' || sl.story_id::text || '-' || sl.user_id::text AS activity_id,
      'story_like'::text AS activity_type,
      sl.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), 'Rider') AS actor_username,
      pr.avatar_url AS actor_avatar_url,
      s.id AS target_id,
      s.image_url AS target_image_url,
      NULL::text AS comment_body,
      sl.created_at
    FROM public.explore_story_likes sl
    JOIN public.explore_stories s ON s.id = sl.story_id
    LEFT JOIN public.profiles pr ON pr.id = sl.user_id
    WHERE s.user_id = auth.uid() AND sl.user_id <> auth.uid()

    UNION ALL

    SELECT
      'sc-' || sc.id::text AS activity_id,
      'story_comment'::text AS activity_type,
      sc.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), NULLIF(TRIM(sc.username), ''), 'Rider') AS actor_username,
      COALESCE(pr.avatar_url, sc.avatar_url) AS actor_avatar_url,
      s.id AS target_id,
      s.image_url AS target_image_url,
      sc.body AS comment_body,
      sc.created_at
    FROM public.explore_story_comments sc
    JOIN public.explore_stories s ON s.id = sc.story_id
    LEFT JOIN public.profiles pr ON pr.id = sc.user_id
    WHERE s.user_id = auth.uid() AND sc.user_id <> auth.uid()
  ) AS combined
  ORDER BY combined.created_at DESC
  LIMIT 60;
$$;

REVOKE ALL ON FUNCTION public.get_explore_notifications() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_explore_notifications() TO authenticated;

NOTIFY pgrst, 'reload schema';
