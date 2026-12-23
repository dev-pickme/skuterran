-- Existing parking spots remain visible. New contributor submissions require review.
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
CREATE POLICY "View approved or own parking and admin queue"
  ON public.scooter_parking FOR SELECT TO authenticated USING (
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
  UPDATE public.scooter_parking SET approval_status = decision, reviewed_at = now(), reviewed_by = auth.uid()
    WHERE id = target_id AND approval_status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission is no longer pending'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.review_parking_spot(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_parking_spot(uuid, text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.scooters (
  id text PRIMARY KEY,
  brand text NOT NULL,
  model text NOT NULL,
  max_speed_kmh numeric NOT NULL CHECK (max_speed_kmh > 0),
  range_km numeric NOT NULL CHECK (range_km > 0),
  motor_power text NOT NULL DEFAULT '-',
  battery text NOT NULL DEFAULT '-',
  weight_kg numeric NOT NULL CHECK (weight_kg > 0),
  tire text NOT NULL DEFAULT '-',
  category text NOT NULL CHECK (category IN ('Commuter', 'Performance', 'Off-Road', 'Compact')),
  image_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.scooters ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.scooters TO authenticated;
DROP POLICY IF EXISTS "Authenticated read scooters" ON public.scooters;
CREATE POLICY "Authenticated read scooters" ON public.scooters FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admin insert scooters" ON public.scooters;
CREATE POLICY "Admin insert scooters" ON public.scooters FOR INSERT TO authenticated
  WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com');
DROP POLICY IF EXISTS "Admin update scooters" ON public.scooters;
CREATE POLICY "Admin update scooters" ON public.scooters FOR UPDATE TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com')
  WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com');
GRANT DELETE ON public.scooters TO authenticated;
DROP POLICY IF EXISTS "Admin delete scooters" ON public.scooters;
CREATE POLICY "Admin delete scooters" ON public.scooters FOR DELETE TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ghffrnyrms@gmail.com');

-- Seed the original catalogue without overwriting subsequent admin edits.

INSERT INTO public.scooters (id, brand, model, max_speed_kmh, range_km, motor_power, battery, weight_kg, tire, category) VALUES
('xiaomi-4-ultra', 'Xiaomi', 'Electric Scooter 4 Ultra', 25, 70, '500W (Peak 940W)', '561.5 Wh (12.000 mAh)', 24.5, '10" DuraGel Self-Sealing', 'Commuter'),
('xiaomi-4-pro-2nd', 'Xiaomi', 'Electric Scooter 4 Pro (2nd Gen)', 25, 60, '400W (Peak 1000W)', '468 Wh (10.000 mAh)', 19, '10" Tubeless', 'Commuter'),
('xiaomi-4-lite-2nd', 'Xiaomi', 'Electric Scooter 4 Lite (2nd Gen)', 25, 25, '300W (Peak 390W)', '221 Wh (9.600 mAh)', 16.2, '10" Pneumatic', 'Compact'),
('xiaomi-pro-2', 'Xiaomi', 'Mi Electric Scooter Pro 2', 25, 45, '300W (Peak 600W)', '474 Wh (12.800 mAh)', 14.2, '8.5" Pneumatic', 'Commuter'),
('xiaomi-essential', 'Xiaomi', 'Mi Electric Scooter 3', 25, 30, '300W (Peak 600W)', '275 Wh (7.650 mAh)', 13.2, '8.5" Pneumatic', 'Compact'),
('ninebot-max-g2', 'Segway-Ninebot', 'Ninebot KickScooter MAX G2', 35, 70, '450W (Peak 1000W)', '551 Wh (15.300 mAh)', 24.3, '10" RideyLONG Self-Healing', 'Commuter'),
('ninebot-max-g30p', 'Segway-Ninebot', 'Ninebot KickScooter MAX G30P', 30, 65, '350W (Peak 700W)', '551 Wh (15.300 mAh)', 19.1, '10" Tubeless Pneumatic', 'Commuter'),
('ninebot-f2-pro', 'Segway-Ninebot', 'Ninebot KickScooter F2 Pro', 32, 55, '450W (Peak 900W)', '460 Wh (12.800 mAh)', 18.5, '10" Self-Sealing Tubeless', 'Commuter'),
('ninebot-e2-plus', 'Segway-Ninebot', 'Ninebot KickScooter E2 Plus', 25, 25, '300W (Peak 500W)', '220 Wh (10.200 mAh)', 14.4, '8.1" Inner Hollow', 'Compact'),
('ninebot-gt1', 'Segway-Ninebot', 'Segway SuperScooter GT1', 60, 70, '1400W (Peak 3000W)', '1008 Wh (20.000 mAh)', 47.6, '11" Self-Sealing Tubeless', 'Performance'),
('ninebot-gt2', 'Segway-Ninebot', 'Segway SuperScooter GT2', 70, 90, '2x 1500W (Peak 6000W)', '1512 Wh (30.000 mAh)', 52.6, '11" Self-Sealing Tubeless', 'Performance'),
('dualtron-thunder-3', 'Dualtron', 'Dualtron Thunder 3', 100, 125, '2x 2500W (Peak 10800W)', '72V 40Ah (2880 Wh)', 50, '11" Tubeless Ultra-Wide', 'Off-Road'),
('dualtron-victor-luxury-plus', 'Dualtron', 'Dualtron Victor Luxury+', 80, 100, '2x 1300W (Peak 4300W)', '60V 35Ah (2100 Wh)', 37.8, '10" Tubeless Pneumatic', 'Performance'),
('dualtron-mini-special', 'Dualtron', 'Dualtron Mini Special Long Body', 52, 65, '2x 450W (Peak 1450W)', '52V 21Ah (1092 Wh)', 23, '9" Pneumatic', 'Commuter'),
('dualtron-pop', 'Dualtron', 'Dualtron Pop', 52, 50, '2x 450W (Peak 1450W)', '52V 14Ah (728 Wh)', 22.8, '9" Tubeless', 'Commuter'),
('dualtron-spider-max', 'Dualtron', 'Dualtron Spider Max', 80, 100, '2x 1200W (Peak 4000W)', '60V 30Ah (1800 Wh)', 29.8, '10" Tubeless', 'Performance'),
('vsett-10-plus', 'VSETT', 'VSETT 10+', 80, 130, '2x 1400W (Peak 4200W)', '60V 25.6Ah (1536 Wh)', 36, '10" Pneumatic', 'Performance'),
('vsett-9-plus', 'VSETT', 'VSETT 9+', 50, 70, '2x 650W', '48V 19.2Ah (921 Wh)', 25, '8.5" Pneumatic', 'Commuter'),
('vsett-8', 'VSETT', 'VSETT 8', 42, 55, '600W Single', '48V 15.6Ah (748 Wh)', 19, '8.5" Pneumatic + Solid Rear', 'Commuter'),
('kaabo-wolf-king-gtr', 'Kaabo', 'Wolf King GTR', 105, 180, '2x 2000W (Peak 13440W)', '72V 35Ah (2520 Wh)', 63, '12" Hybrid Tubeless', 'Off-Road'),
('kaabo-mantis-king-gt', 'Kaabo', 'Mantis King GT', 70, 90, '2x 1100W (Peak 4200W)', '60V 24Ah (1440 Wh)', 33.1, '10" Pneumatic', 'Performance'),
('kaabo-skywalker-10h', 'Kaabo', 'Skywalker 10H', 50, 65, '800W Single', '48V 15.6Ah (748 Wh)', 21.4, '10" Pneumatic', 'Commuter'),
('niu-kqi3-max', 'NIU', 'KQi3 Max', 38, 65, '450W (Peak 900W)', '608.4 Wh (48V 12.6Ah)', 21, '9.5" Self-Healing Tubeless', 'Commuter'),
('niu-kqi3-pro', 'NIU', 'KQi3 Pro', 32, 50, '350W (Peak 700W)', '486 Wh', 20.3, '9.5" Pneumatic Tubeless', 'Commuter'),
('niu-kqi2-pro', 'NIU', 'KQi2 Pro', 28, 40, '300W (Peak 600W)', '365 Wh', 18.4, '10" Tubeless', 'Compact'),
('niu-kqi-air', 'NIU', 'KQi Air (Carbon)', 32, 50, '350W (Peak 700W)', '451.2 Wh', 11.9, '9.5" Tubeless', 'Compact'),
('inokim-oxo', 'Inokim', 'Inokim OXO', 65, 110, '2x 1000W', '60V 25.6Ah (1536 Wh)', 33.5, '10" Pneumatic', 'Off-Road'),
('inokim-light-2', 'Inokim', 'Inokim Light 2', 35, 40, '350W (Peak 650W)', '36V 10.4Ah (374 Wh)', 13.7, '8.5" Pneumatic', 'Compact'),
('apollo-city-pro', 'Apollo', 'Apollo City Pro', 52, 69, '2x 500W (Peak 2400W)', '48V 20Ah (960 Wh)', 29.5, '10" Self-Healing Tubeless', 'Commuter'),
('apollo-phantom-v4', 'Apollo', 'Apollo Phantom V4', 66, 80, '2x 1400W (Peak 3200W)', '52V 23.4Ah (1216 Wh)', 35, '10" Pneumatic', 'Performance'),
('selis-neo-scootic', 'Selis', 'Selis Neo Scootic', 25, 30, '350W', '36V 7.8Ah (280 Wh)', 14, '8.5" Solid / Pneumatic', 'Compact'),
('exotic-et-hb320', 'Exotic', 'Exotic ET-HB 320', 25, 25, '350W', '36V 7.5Ah (270 Wh)', 13.5, '8.5" Honeycomb Solid', 'Compact')
ON CONFLICT (id) DO NOTHING;

UPDATE public.scooters SET image_url = CASE category
  WHEN 'Compact' THEN '/scooters/compact.svg'
  WHEN 'Performance' THEN '/scooters/performance.svg'
  WHEN 'Off-Road' THEN '/scooters/off-road.svg'
  ELSE '/scooters/commuter.svg'
END WHERE image_url IS NULL;

-- Contributor access is opt-in and must be approved by the admin.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS contributor_status text NOT NULL DEFAULT 'not_requested',
  ADD COLUMN IF NOT EXISTS contributor_requested_at timestamptz;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_contributor_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_contributor_status_check
  CHECK (contributor_status IN ('not_requested', 'pending', 'approved', 'rejected'));
UPDATE public.profiles SET contributor_status = CASE WHEN is_contributor THEN 'approved' ELSE 'not_requested' END;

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

CREATE OR REPLACE FUNCTION public.review_contributor_request(target_user_id uuid, decision text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR lower(coalesce(auth.jwt() ->> 'email', '')) <> 'ghffrnyrms@gmail.com' THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF decision NOT IN ('approved', 'rejected') OR decision IS NULL THEN RAISE EXCEPTION 'Invalid review decision'; END IF;
  UPDATE public.profiles SET contributor_status = decision, is_contributor = (decision = 'approved')
    WHERE id = target_user_id AND contributor_status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Request is no longer pending'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.review_contributor_request(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_contributor_request(uuid, text) TO authenticated;
