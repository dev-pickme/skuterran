-- ============================================================================
-- SKUTERRAN — Multi-Photo Carousel Support for Explore Posts
-- Run this in Supabase SQL Editor.
-- ============================================================================

ALTER TABLE public.explore_posts
  ADD COLUMN IF NOT EXISTS image_urls TEXT[] NOT NULL DEFAULT '{}';

UPDATE public.explore_posts
SET image_urls = ARRAY[image_url]
WHERE (image_urls IS NULL OR cardinality(image_urls) = 0)
  AND NULLIF(TRIM(image_url), '') IS NOT NULL;

NOTIFY pgrst, 'reload schema';
