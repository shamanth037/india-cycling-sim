export interface RoutePoint {
  lat: number;
  lng: number;
  ele: number;
  distanceFromStart: number; // meters
  grade: number; // percentage
}

export const INDIAN_PRESET_ROUTES: Record<string, { name: string; center: [number, number]; points: RoutePoint[] }> = {
  nandiHills: {
    name: 'Nandi Hills Climb (Bengaluru)',
    center: [77.6835, 13.3702],
    points: [
      { lat: 13.3645, lng: 77.6742, ele: 960, distanceFromStart: 0, grade: 5.2 },
      { lat: 13.3678, lng: 77.6791, ele: 1080, distanceFromStart: 1500, grade: 7.8 },
      { lat: 13.3702, lng: 77.6835, ele: 1450, distanceFromStart: 4200, grade: 9.1 },
    ],
  },
  marineDrive: {
    name: 'Marine Drive Flat Sprint (Mumbai)',
    center: [72.8231, 18.9432],
    points: [
      { lat: 18.9256, lng: 72.8242, ele: 5, distanceFromStart: 0, grade: 0.1 },
      { lat: 18.9432, lng: 72.8231, ele: 6, distanceFromStart: 2000, grade: 0.0 },
      { lat: 18.9548, lng: 72.8155, ele: 8, distanceFromStart: 3600, grade: 0.2 },
    ],
  },
  khardungLa: {
    name: 'Khardung La Pass (Ladakh)',
    center: [77.6047, 34.2787],
    points: [
      { lat: 34.2412, lng: 77.6121, ele: 4800, distanceFromStart: 0, grade: 6.5 },
      { lat: 34.2601, lng: 77.6085, ele: 5100, distanceFromStart: 4500, grade: 7.2 },
      { lat: 34.2787, lng: 77.6047, ele: 5359, distanceFromStart: 8200, grade: 8.0 },
    ],
  },
};

export async function parseGpxFile(file: File): Promise<RoutePoint[]> {
  const text = await file.text();
  const parser = new DOMParser();
  const xml = parser.parseFromString(text, 'text/xml');
  const trkpts = Array.from(xml.querySelectorAll('trkpt'));

  const points: RoutePoint[] = [];
  let totalDist = 0;

  for (let i = 0; i < trkpts.length; i++) {
    const lat = parseFloat(trkpts[i].getAttribute('lat') || '0');
    const lng = parseFloat(trkpts[i].getAttribute('lon') || '0');
    const ele = parseFloat(trkpts[i].querySelector('ele')?.textContent || '0');

    let grade = 0;
    if (i > 0) {
      const prev = points[i - 1];
      const dist = haversineDistance(prev.lat, prev.lng, lat, lng);
      totalDist += dist;
      if (dist > 1) {
        grade = ((ele - prev.ele) / dist) * 100;
      }
    }
    points.push({ lat, lng, ele, distanceFromStart: totalDist, grade });
  }
  return points;
}

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
