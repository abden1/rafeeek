export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d*Math.PI)/180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sinLat = Math.sin(dLat/2);
  const sinLng = Math.sin(dLng/2);
  const a = sinLat*sinLat + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*sinLng*sinLng;
  const c = 2*Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R*c;
}

export function etaMinutes(distanceKm: number, avgSpeedKmh = 40): number {
  const speed = avgSpeedKmh > 0 ? avgSpeedKmh : 40;
  return Math.max(1, Math.round((distanceKm/speed)*60));
}