export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d*Math.PI)/180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sLat = Math.sin(dLat/2);
  const sLng = Math.sin(dLng/2);
  const a = sLat*sLat + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*sLng*sLng;
  return R*(2*Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}