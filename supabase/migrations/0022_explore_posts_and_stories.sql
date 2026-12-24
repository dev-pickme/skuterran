-- ============================================================================
-- SKUTERRAN — Explore Feed Posts, Stories, Likes, Comments, Saves & Activity
-- Run this in Supabase SQL Editor.
-- ============================================================================

-- 1. STORAGE BUCKET FOR EXPLORE MEDIA (Photos only in Phase 1)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'explore-media',
  'explore-media',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read explore media" ON storage.objects;
CREATE POLICY "Public read explore media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'explore-media');

DROP POLICY IF EXISTS "Authenticated upload explore media" ON storage.objects;
CREATE POLICY "Authenticated upload explore media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'explore-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users delete own explore media" ON storage.objects;
CREATE POLICY "Users delete own explore media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'explore-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. EXPLORE POSTS (Feed)
CREATE TABLE IF NOT EXISTS public.explore_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT 'Rider',
  avatar_url TEXT,
  image_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  location_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.explore_posts
  ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT 'Rider',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS caption TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS location_name TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_explore_posts_created
  ON public.explore_posts (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_explore_posts_user
  ON public.explore_posts (user_id, created_at DESC);

ALTER TABLE public.explore_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read explore posts" ON public.explore_posts;
CREATE POLICY "Authenticated read explore posts"
  ON public.explore_posts FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own explore posts" ON public.explore_posts;
CREATE POLICY "Users insert own explore posts"
  ON public.explore_posts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own explore posts" ON public.explore_posts;
CREATE POLICY "Users update own explore posts"
  ON public.explore_posts FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own explore posts" ON public.explore_posts;
CREATE POLICY "Users delete own explore posts"
  ON public.explore_posts FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.explore_posts TO authenticated;

-- 3. POST LIKES
CREATE TABLE IF NOT EXISTS public.explore_post_likes (
  post_id UUID NOT NULL REFERENCES public.explore_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

ALTER TABLE public.explore_post_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read post likes" ON public.explore_post_likes;
CREATE POLICY "Authenticated read post likes"
  ON public.explore_post_likes FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own post likes" ON public.explore_post_likes;
CREATE POLICY "Users insert own post likes"
  ON public.explore_post_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own post likes" ON public.explore_post_likes;
CREATE POLICY "Users delete own post likes"
  ON public.explore_post_likes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.explore_post_likes TO authenticated;

-- 4. POST COMMENTS
CREATE TABLE IF NOT EXISTS public.explore_post_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.explore_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT 'Rider',
  avatar_url TEXT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.explore_post_comments
  ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT 'Rider',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS body TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_explore_post_comments_post
  ON public.explore_post_comments (post_id, created_at DESC);

ALTER TABLE public.explore_post_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read post comments" ON public.explore_post_comments;
CREATE POLICY "Authenticated read post comments"
  ON public.explore_post_comments FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own post comments" ON public.explore_post_comments;
CREATE POLICY "Users insert own post comments"
  ON public.explore_post_comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own post comments" ON public.explore_post_comments;
CREATE POLICY "Users delete own post comments"
  ON public.explore_post_comments FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.explore_post_comments TO authenticated;

-- 5. POST SAVES (BOOKMARKS)
CREATE TABLE IF NOT EXISTS public.explore_post_saves (
  post_id UUID NOT NULL REFERENCES public.explore_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

ALTER TABLE public.explore_post_saves ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own saved posts" ON public.explore_post_saves;
CREATE POLICY "Users read own saved posts"
  ON public.explore_post_saves FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own saved posts" ON public.explore_post_saves;
CREATE POLICY "Users insert own saved posts"
  ON public.explore_post_saves FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own saved posts" ON public.explore_post_saves;
CREATE POLICY "Users delete own saved posts"
  ON public.explore_post_saves FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.explore_post_saves TO authenticated;

-- 6. EXPLORE STORIES (24h active)
CREATE TABLE IF NOT EXISTS public.explore_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT 'Rider',
  avatar_url TEXT,
  image_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

ALTER TABLE public.explore_stories
  ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT 'Rider',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS caption TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours');

CREATE INDEX IF NOT EXISTS idx_explore_stories_expires
  ON public.explore_stories (expires_at DESC, created_at DESC);

ALTER TABLE public.explore_stories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read active stories" ON public.explore_stories;
CREATE POLICY "Authenticated read active stories"
  ON public.explore_stories FOR SELECT TO authenticated
  USING (expires_at > NOW() OR auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own stories" ON public.explore_stories;
CREATE POLICY "Users insert own stories"
  ON public.explore_stories FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own stories" ON public.explore_stories;
CREATE POLICY "Users delete own stories"
  ON public.explore_stories FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.explore_stories TO authenticated;

-- 7. STORY LIKES
CREATE TABLE IF NOT EXISTS public.explore_story_likes (
  story_id UUID NOT NULL REFERENCES public.explore_stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_id, user_id)
);

ALTER TABLE public.explore_story_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read story likes" ON public.explore_story_likes;
CREATE POLICY "Authenticated read story likes"
  ON public.explore_story_likes FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own story likes" ON public.explore_story_likes;
CREATE POLICY "Users insert own story likes"
  ON public.explore_story_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own story likes" ON public.explore_story_likes;
CREATE POLICY "Users delete own story likes"
  ON public.explore_story_likes FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.explore_story_likes TO authenticated;

-- 8. STORY COMMENTS
CREATE TABLE IF NOT EXISTS public.explore_story_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID NOT NULL REFERENCES public.explore_stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT 'Rider',
  avatar_url TEXT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.explore_story_comments
  ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT 'Rider',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS body TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_explore_story_comments_story
  ON public.explore_story_comments (story_id, created_at ASC);

ALTER TABLE public.explore_story_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read story comments" ON public.explore_story_comments;
CREATE POLICY "Authenticated read story comments"
  ON public.explore_story_comments FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users insert own story comments" ON public.explore_story_comments;
CREATE POLICY "Users insert own story comments"
  ON public.explore_story_comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own story comments" ON public.explore_story_comments;
CREATE POLICY "Users delete own story comments"
  ON public.explore_story_comments FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, DELETE ON public.explore_story_comments TO authenticated;

-- 9. EXPLORE ACTIVITY / NOTIFICATIONS RPC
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
      'post_comment'::text AS activity_type,
      c.user_id AS actor_id,
      COALESCE(NULLIF(TRIM(pr.username), ''), NULLIF(TRIM(c.username), ''), 'Rider') AS actor_username,
      COALESCE(pr.avatar_url, c.avatar_url) AS actor_avatar_url,
      p.id AS target_id,
      p.image_url AS target_image_url,
      c.body AS comment_body,
      c.created_at
    FROM public.explore_post_comments c
    JOIN public.explore_posts p ON p.id = c.post_id
    LEFT JOIN public.profiles pr ON pr.id = c.user_id
    WHERE p.user_id = auth.uid() AND c.user_id <> auth.uid()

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
