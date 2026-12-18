-- ============================================================================
-- SKUTERRAN — Username Availability Check RPC (Case-Insensitive)
-- Allows authenticated users to check if a username is already taken
-- without exposing other users' profile rows.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_username_available(
  check_username TEXT,
  current_user_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE LOWER(TRIM(p.username)) = LOWER(TRIM(check_username))
      AND (current_user_id IS NULL OR p.id <> current_user_id)
  );
$$;

REVOKE ALL ON FUNCTION public.is_username_available(TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_username_available(TEXT, UUID) TO authenticated;
