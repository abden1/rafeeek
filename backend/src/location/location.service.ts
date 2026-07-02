import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { haversineKm, etaMinutes } from "../common/geo.util";
import { UpdateLocationDto, SaveLocationDto } from "./dto/location.dto";

@Injectable()
export class LocationService {
  private readonly logger = new Logger(LocationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async updateLocation(userId: string, dto: UpdateLocationDto) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLat: dto.latitude, lastLng: dto.longitude, lastLocationAt: new Date() },
    });
    await this.prisma.userLocation.create({
      data: {
        userId,
        latitude: dto.latitude,
        longitude: dto.longitude,
        heading: dto.heading ?? null,
        speed: dto.speed ?? null,
        accuracy: dto.accuracy ?? null,
      },
    });
    return { success: true };
  }

  async nearbyEmployees(lat: number, lng: number, radiusKm = 5, employeeType?: string) {
    const employees = await this.prisma.user.findMany({
      where: {
        isOnline: true,
        deletedAt: null,
        role: { in: ["driver", "mechanic"] },
        lastLat: { not: null },
        lastLng: { not: null },
        ...(employeeType ? { employeeType: employeeType as any } : {}),
      },
      select: { id: true, fullName: true, lastLat: true, lastLng: true, avgRating: true, employeeType: true },
    });

    return employees
      .map((e) => {
        const d = haversineKm(lat, lng, Number(e.lastLat), Number(e.lastLng));
        return {
          id: e.id,
          firstName: e.fullName.split(" ")[0],
          rating: Number(e.avgRating),
          employeeType: e.employeeType,
          distanceKm: Math.round(d*10)/10,
          etaMinutes: etaMinutes(d),
          latitude: Number(e.lastLat),
          longitude: Number(e.lastLng),
        };
      })
      .filter((e) => e.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 25);
  }

  async reverseGeocode(lat: number, lng: number) {
    const googleKey = this.config.get<string>("maps.googleApiKey");
    try {
      if (googleKey) {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${googleKey}`;
        const res = await fetch(url);
        const data: any = await res.json();
        const addr = data.results && data.results[0] && data.results[0].formatted_address;
        if (addr) return { address: addr, latitude: lat, longitude: lng };
      }
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
      const res = await fetch(url, { headers: { "User-Agent": "RafeekApp/1.0" } });
      const data: any = await res.json();
      return { address: data.display_name || "Unknown location", latitude: lat, longitude: lng };
    } catch (e) {
      this.logger.warn("reverseGeocode failed: " + (e as Error).message);
      return { address: "Unknown location", latitude: lat, longitude: lng };
    }
  }

  async searchPlaces(query: string) {
    if (!query || query.trim().length < 2) return [];
    try {
      const googleKey = this.config.get<string>("maps.googleApiKey");
      if (googleKey) {
        const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${googleKey}`;
        const res = await fetch(url);
        const data: any = await res.json();
        return (data.results || []).slice(0, 8).map((r: any) => ({
          name: r.name,
          address: r.formatted_address,
          latitude: r.geometry.location.lat,
          longitude: r.geometry.location.lng,
        }));
      }
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(query)}&limit=8`;
      const res = await fetch(url, { headers: { "User-Agent": "RafeekApp/1.0" } });
      const data: any = await res.json();
      return (data || []).map((r: any) => ({
        name: (r.display_name || "").split(",")[0],
        address: r.display_name,
        latitude: Number(r.lat),
        longitude: Number(r.lon),
      }));
    } catch (e) {
      this.logger.warn("searchPlaces failed: " + (e as Error).message);
      return [];
    }
  }

  async listSaved(userId: string) {
    return this.prisma.savedLocation.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
  }

  async addSaved(userId: string, dto: SaveLocationDto) {
    return this.prisma.savedLocation.create({ data: { userId, ...dto } });
  }

  async removeSaved(userId: string, id: string) {
    await this.prisma.savedLocation.deleteMany({ where: { id, userId } });
    return { success: true };
  }
}