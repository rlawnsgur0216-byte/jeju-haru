import raw from "@/data/locations.json";
import { toGrid } from "./weather/grid";

export interface Place {
  id: string;
  name: string;
  city: "jeju-si" | "seogwipo-si";
  lat: number;
  lng: number;
  mid_ta: "jeju" | "seogwipo" | "seongsan" | "gosan";
  nx: number;
  ny: number;
}

export const locationsMeta = {
  source_name: raw.source_name,
  last_verified: raw.last_verified,
  verified: raw.verified,
};

export const PLACES: Place[] = raw.locations.map((l) => ({
  ...(l as Omit<Place, "nx" | "ny">),
  ...toGrid(l.lat, l.lng),
}));

export const DEFAULT_PLACE_ID = "nohyeong";

export function placeById(id: string | null | undefined): Place | null {
  return PLACES.find((p) => p.id === id) ?? null;
}

/** 위치 동의 후 받은 좌표로 가장 가까운 동을 고른다(좌표는 저장하지 않는다) */
export function nearestPlace(lat: number, lng: number): Place {
  let best = PLACES[0];
  let bestD = Infinity;
  for (const p of PLACES) {
    const d = distanceKm(lat, lng, p.lat, p.lng);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
