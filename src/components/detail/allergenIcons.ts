import {
  Bean,
  Droplet,
  Egg,
  Fish,
  FlaskConical,
  Flower2,
  Milk,
  Nut,
  Salad,
  Shell,
  Shrimp,
  ShieldAlert,
  Sprout,
  TreeDeciduous,
  Wheat,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

/** allergenGroups.json iconName -> lucide bileşeni (emoji yok, yalnızca çizgisel vektör ikon). */
export const allergenIcons: Record<string, LucideIcon> = {
  Wheat,
  Shrimp,
  Egg,
  Fish,
  Nut,
  Bean,
  Milk,
  TreeDeciduous,
  Salad,
  Droplet,
  Sprout,
  FlaskConical,
  Flower2,
  Shell,
};

/** Bilinmeyen ad için ShieldAlert döner. */
export function getAllergenIcon(iconName: string): LucideIcon {
  return allergenIcons[iconName] ?? ShieldAlert;
}
