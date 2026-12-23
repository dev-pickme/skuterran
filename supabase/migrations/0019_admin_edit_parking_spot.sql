CREATE OR REPLACE FUNCTION public.admin_update_parking_spot(
  target_id uuid,
  spot_name text,
  spot_address text,
  spot_latitude double precision,
  spot_longitude double precision,
  spot_photos text[],
  spot_charger_available boolean,
  spot_free_parking boolean,
  spot_has_canopy boolean,
  spot_location_type text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR lower(coalesce(auth.jwt() ->> 'email', '')) <> 'ghffrnyrms@gmail.com' THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(spot_name), '') IS NULL OR nullif(btrim(spot_address), '') IS NULL THEN
    RAISE EXCEPTION 'Parking name and address are required';
  END IF;
  IF spot_latitude IS NULL OR spot_longitude IS NULL
     OR spot_latitude < -90 OR spot_latitude > 90
     OR spot_longitude < -180 OR spot_longitude > 180 THEN
    RAISE EXCEPTION 'Invalid parking coordinates';
  END IF;
  IF coalesce(cardinality(spot_photos), 0) NOT BETWEEN 1 AND 3 THEN
    RAISE EXCEPTION 'Choose between 1 and 3 parking photos';
  END IF;
  IF spot_location_type NOT IN ('indoor', 'outdoor') OR spot_location_type IS NULL THEN
    RAISE EXCEPTION 'Invalid parking location type';
  END IF;

  UPDATE public.scooter_parking
  SET name = btrim(spot_name),
      address = btrim(spot_address),
      latitude = spot_latitude,
      longitude = spot_longitude,
      photos = spot_photos,
      charger_available = coalesce(spot_charger_available, false),
      free_parking = coalesce(spot_free_parking, false),
      has_canopy = (spot_location_type = 'outdoor' AND coalesce(spot_has_canopy, false)),
      location_type = spot_location_type
  WHERE id = target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Parking spot not found'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_parking_spot(uuid, text, text, double precision, double precision, text[], boolean, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_parking_spot(uuid, text, text, double precision, double precision, text[], boolean, boolean, boolean, text) TO authenticated;
