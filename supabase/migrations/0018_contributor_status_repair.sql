-- Repair contributor profile fields for projects where migration 0015 was skipped.
-- Safe to run more than once from the Supabase SQL editor.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_contributor boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS contributor_status text NOT NULL DEFAULT 'not_requested',
  ADD COLUMN IF NOT EXISTS contributor_requested_at timestamptz;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_contributor_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_contributor_status_check
  CHECK (contributor_status IN ('not_requested', 'pending', 'approved', 'rejected'));

UPDATE public.profiles
SET contributor_status = CASE WHEN is_contributor THEN 'approved' ELSE 'not_requested' END
WHERE contributor_status IS NULL OR contributor_status = 'not_requested';

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT (id, is_contributor, contributor_status) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_contributor_profile_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF lower(coalesce(auth.jwt() ->> 'email', '')) <> 'ghffrnyrms@gmail.com'
     AND current_user = 'authenticated' THEN
    NEW.is_contributor := false;
    NEW.contributor_status := 'not_requested';
    NEW.contributor_requested_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_contributor_profile_insert ON public.profiles;
CREATE TRIGGER guard_contributor_profile_insert BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_contributor_profile_fields();
DROP TRIGGER IF EXISTS guard_contributor_profile_update ON public.profiles;
CREATE TRIGGER guard_contributor_profile_update BEFORE UPDATE OF is_contributor, contributor_status, contributor_requested_at ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_contributor_profile_fields();

CREATE OR REPLACE FUNCTION public.set_contributor_request(requested boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  UPDATE public.profiles SET
    is_contributor = CASE
      WHEN requested AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com' THEN true
      WHEN requested THEN is_contributor
      ELSE false
    END,
    contributor_status = CASE WHEN requested THEN
      CASE
        WHEN lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com' THEN 'approved'
        WHEN contributor_status = 'approved' THEN 'approved'
        ELSE 'pending'
      END
      ELSE 'not_requested' END,
    contributor_requested_at = CASE
      WHEN NOT requested OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com' THEN NULL
      ELSE COALESCE(contributor_requested_at, now())
    END
  WHERE id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_contributor_request(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_contributor_request(boolean) TO authenticated;

-- Parking review fields and admin queue RPC used by the Approval page.
ALTER TABLE public.scooter_parking
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.scooter_parking ALTER COLUMN approval_status SET DEFAULT 'pending';
ALTER TABLE public.scooter_parking DROP CONSTRAINT IF EXISTS scooter_parking_approval_status_check;
ALTER TABLE public.scooter_parking ADD CONSTRAINT scooter_parking_approval_status_check
  CHECK (approval_status IN ('pending', 'approved', 'rejected'));
CREATE INDEX IF NOT EXISTS scooter_parking_pending_idx
  ON public.scooter_parking (created_at DESC) WHERE approval_status = 'pending';

CREATE OR REPLACE FUNCTION public.set_parking_initial_approval()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com' THEN
    NEW.approval_status := 'approved';
    NEW.reviewed_at := now();
    NEW.reviewed_by := auth.uid();
  ELSE
    NEW.approval_status := 'pending';
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS parking_initial_approval ON public.scooter_parking;
CREATE TRIGGER parking_initial_approval BEFORE INSERT ON public.scooter_parking
  FOR EACH ROW EXECUTE FUNCTION public.set_parking_initial_approval();

DROP POLICY IF EXISTS "Authenticated users can view scooter parking" ON public.scooter_parking;
DROP POLICY IF EXISTS "View approved or own parking and admin queue" ON public.scooter_parking;
CREATE POLICY "View approved or own parking and admin queue" ON public.scooter_parking
  FOR SELECT TO authenticated USING (
    approval_status = 'approved' OR user_id = auth.uid()
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com'
  );

CREATE OR REPLACE FUNCTION public.review_parking_spot(target_id uuid, decision text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR lower(coalesce(auth.jwt() ->> 'email', '')) <> 'ghffrnyrms@gmail.com' THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF decision NOT IN ('approved', 'rejected') OR decision IS NULL THEN
    RAISE EXCEPTION 'Invalid review decision';
  END IF;
  UPDATE public.scooter_parking
  SET approval_status = decision, reviewed_at = now(), reviewed_by = auth.uid()
  WHERE id = target_id AND approval_status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission is no longer pending'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.review_parking_spot(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_parking_spot(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.get_pending_contributor_requests();
CREATE FUNCTION public.get_pending_contributor_requests()
RETURNS TABLE (id uuid, username text, email text, avatar_url text, joined_at timestamptz, contributor_requested_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR lower(coalesce(auth.jwt() ->> 'email', '')) <> 'ghffrnyrms@gmail.com' THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT p.id, p.username, u.email::text, p.avatar_url, p.created_at, p.contributor_requested_at
  FROM public.profiles p JOIN auth.users u ON u.id = p.id
  WHERE p.contributor_status = 'pending'
  ORDER BY p.contributor_requested_at ASC NULLS LAST;
END;
$$;
REVOKE ALL ON FUNCTION public.get_pending_contributor_requests() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_pending_contributor_requests() TO authenticated;

NOTIFY pgrst, 'reload schema';
