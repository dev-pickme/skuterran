export type TripType = "route" | "free_drive";
export type TripStatus = "active" | "paused" | "completed" | "interrupted";
export type ThemePreference = "dark" | "light" | "system";
export type DistanceUnit = "km" | "miles";
export type SpeedUnit = "kmh" | "mph";
export type LanguagePreference = "id" | "en";
export type GpsAccuracyPreference = "high" | "balanced";

export interface Profile {
  id: string;
  username: string | null;
  full_name?: string | null;
  scooter_id?: string | null;
  is_contributor?: boolean;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedLocation {
  id: string;
  user_id?: string;
  name: string;
  display_name: string;
  icon?: string | null;
  latitude: number;
  longitude: number;
  created_at: string;
}

export interface Trip {
  id: string;
  user_id: string;
  trip_type: TripType;
  status: TripStatus;
  start_time: string;
  end_time: string | null;
  total_distance_m: number;
  total_duration_seconds: number;
  average_speed_kmh: number;
  max_speed_kmh: number;
  start_latitude: number | null;
  start_longitude: number | null;
  end_latitude: number | null;
  end_longitude: number | null;
  destination_name: string | null;
  created_at: string;
}

export interface TripLocation {
  id?: number;
  trip_id: string;
  latitude: number;
  longitude: number;
  speed_kmh: number | null;
  accuracy_m: number | null;
  recorded_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  theme: ThemePreference;
  distance_unit: DistanceUnit;
  speed_unit: SpeedUnit;
  language: LanguagePreference;
  gps_accuracy_preference: GpsAccuracyPreference;
  auto_save_trip: boolean;
  keep_screen_active: boolean;
  voice_navigation: boolean;
  created_at: string;
  updated_at: string;
}

export interface NominatimPlace {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
}

export interface RouteStep {
  instruction: string;
  distance_m: number;
  duration_s: number;
  name: string;
  type?: string;
  modifier?: string;
  location?: [number, number]; // [lat, lon]
}

export interface OSRMRoute {
  coordinates: [number, number][]; // [lat, lon]
  distanceMeters: number;
  durationSeconds: number;
  steps: RouteStep[];
  alternatives?: OSRMRoute[];
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  username: string;
  avatar_url: string | null;
  total_distance_m: number;
  total_trips: number;
  total_duration_seconds: number;
}
