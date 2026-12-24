-- ============================================================================
-- SKUTERRAN — Repair legacy NOT NULL columns on Explore tables
-- Run this in Supabase SQL Editor.
-- ============================================================================

DO $$
DECLARE
  rec RECORD;
BEGIN
  -- Drop NOT NULL on any legacy extra columns (e.g. media_type, media_url, title)
  -- that may exist from an earlier table version and lack defaults.
  FOR rec IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (
        'explore_posts',
        'explore_stories',
        'explore_post_comments',
        'explore_story_comments'
      )
      AND is_nullable = 'NO'
      AND column_default IS NULL
      AND column_name NOT IN (
        'id',
        'user_id',
        'post_id',
        'story_id',
        'image_url',
        'body',
        'created_at',
        'updated_at',
        'expires_at'
      )
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL',
      rec.table_name,
      rec.column_name
    );
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
