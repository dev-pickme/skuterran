-- ============================================================================
-- SKUTERRAN — Story Viewers & Notification Seen Timestamp
-- Run this in Supabase SQL Editor.
-- ============================================================================

-- 1. STORY VIEWS TABLE
CREATE TABLE IF NOT EXISTS public.explore_story_views (
  story_id UUID NOT NULL REFERENCES public.explore_stories(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_explore_story_views_story
  ON public.explore_story_views (story_id, viewed_at DESC);

ALTER TABLE public.explore_story_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Story owner and viewer read story views" ON public.explore_story_views;
CREATE POLICY "Story owner and viewer read story views"
  ON public.explore_story_views FOR SELECT TO authenticated
  USING (
    auth.uid() = viewer_id
    OR EXISTS (
      SELECT 1 FROM public.explore_stories s
      WHERE s.id = story_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users insert own story view" ON public.explore_story_views;
CREATE POLICY "Users insert own story view"
  ON public.explore_story_views FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = viewer_id);

DROP POLICY IF EXISTS "Users update own story view" ON public.explore_story_views;
CREATE POLICY "Users update own story view"
  ON public.explore_story_views FOR UPDATE TO authenticated
  USING (auth.uid() = viewer_id)
  WITH CHECK (auth.uid() = viewer_id);

GRANT SELECT, INSERT, UPDATE ON public.explore_story_views TO authenticated;

-- 2. RPC: FETCH FRESH VIEWER LIST FOR STORY OWNER
CREATE OR REPLACE FUNCTION public.get_story_viewers(p_story_id UUID)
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
    pr.avatar_url,
    v.viewed_at
  FROM public.explore_story_views v
  JOIN public.explore_stories s ON s.id = v.story_id
  LEFT JOIN public.profiles pr ON pr.id = v.viewer_id
  WHERE v.story_id = p_story_id
    AND s.user_id = auth.uid()
    AND v.viewer_id <> auth.uid()
  ORDER BY v.viewed_at DESC
  LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.get_story_viewers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_story_viewers(UUID) TO authenticated;

-- 3. NOTIFICATION READ STATE ON USER_SETTINGS
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS notifications_seen_at TIMESTAMPTZ;

NOTIFY pgrst, 'reload schema';
