import {
  MapPin,
  Home,
  Briefcase,
  Coffee,
  ShoppingBag,
  Dumbbell,
  GraduationCap,
  Star,
  Heart,
  Building2,
  Utensils,
  Trees,
  Train,
  Stethoscope,
  Zap,
  Landmark,
  type LucideIcon,
} from "lucide-react";

export interface LocationIconOption {
  id: string;
  labelId: string;
  labelEn: string;
  icon: LucideIcon;
}

export const LOCATION_ICONS: LocationIconOption[] = [
  { id: "pin", labelId: "Lokasi", labelEn: "Pin", icon: MapPin },
  { id: "home", labelId: "Rumah", labelEn: "Home", icon: Home },
  { id: "work", labelId: "Kantor", labelEn: "Work", icon: Briefcase },
  { id: "building", labelId: "Gedung", labelEn: "Building", icon: Building2 },
  { id: "cafe", labelId: "Kafe", labelEn: "Cafe", icon: Coffee },
  { id: "food", labelId: "Restoran", labelEn: "Food", icon: Utensils },
  { id: "shop", labelId: "Belanja", labelEn: "Shop", icon: ShoppingBag },
  { id: "gym", labelId: "Olahraga", labelEn: "Gym", icon: Dumbbell },
  { id: "park", labelId: "Taman", labelEn: "Park", icon: Trees },
  { id: "station", labelId: "Stasiun", labelEn: "Station", icon: Train },
  { id: "school", labelId: "Kampus", labelEn: "Campus", icon: GraduationCap },
  { id: "health", labelId: "Kesehatan", labelEn: "Health", icon: Stethoscope },
  { id: "charge", labelId: "Charging", labelEn: "Charging", icon: Zap },
  { id: "landmark", labelId: "Landmark", labelEn: "Landmark", icon: Landmark },
  { id: "heart", labelId: "Suka", labelEn: "Like", icon: Heart },
  { id: "star", labelId: "Favorit", labelEn: "Favorite", icon: Star },
];

export function getLocationIcon(iconId?: string | null): LucideIcon {
  const found = LOCATION_ICONS.find((item) => item.id === iconId);
  return found ? found.icon : MapPin;
}
