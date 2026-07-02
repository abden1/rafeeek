import { requestForegroundPermissionsAsync, getCurrentPositionAsync, reverseGeocodeAsync, watchPositionAsync, Accuracy } from "expo-location";

export interface Coords {
  latitude: number;
  longitude: number;
}

export async function ensureLocationPermission(): Promise<boolean> {
  const { status } = await requestForegroundPermissionsAsync();
  return status === "granted";
}

export async function getCurrentLocation(): Promise<Coords> {
  const granted = await ensureLocationPermission();
  if (!granted) throw new Error("Location permission denied");
  const pos = await getCurrentPositionAsync({ accuracy: Accuracy.Balanced });
  return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
}

export async function watchLocation(onUpdate: (c: Coords) => void): Promise<{ remove: () => void } | null> {
  const granted = await ensureLocationPermission();
  if (!granted) return null;
  try {
    const sub = await watchPositionAsync(
      { accuracy: Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
      (pos) => onUpdate({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
    );
    return { remove: () => { try { sub.remove(); } catch {} } };
  } catch {
    return null;
  }
}

export async function describeCoords(coords: Coords): Promise<string> {
  try {
    const results = await reverseGeocodeAsync(coords);
    if (results && results[0]) {
      const r = results[0];
      return [r.name, r.street, r.city, r.region].filter(Boolean).join(", ");
    }
  } catch {
    return "";
  }
  return "";
}