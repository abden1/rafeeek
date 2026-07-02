import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { LocationService } from "./location.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { UpdateLocationDto, SaveLocationDto } from "./dto/location.dto";

@Controller("location")
export class LocationController {
  constructor(private readonly location: LocationService) {}

  @Post("update")
  update(@CurrentUser("id") userId: string, @Body() dto: UpdateLocationDto) {
    return this.location.updateLocation(userId, dto);
  }

  @Get("nearby")
  nearby(
    @Query("lat") lat: string,
    @Query("lng") lng: string,
    @Query("radiusKm") radiusKm?: string,
    @Query("employeeType") employeeType?: string,
  ) {
    return this.location.nearbyEmployees(parseFloat(lat), parseFloat(lng), radiusKm ? parseFloat(radiusKm) : 5, employeeType);
  }

  @Get("reverse")
  reverse(@Query("lat") lat: string, @Query("lng") lng: string) {
    return this.location.reverseGeocode(parseFloat(lat), parseFloat(lng));
  }

  @Get("search")
  search(@Query("q") q: string) {
    return this.location.searchPlaces(q);
  }

  @Get("saved")
  saved(@CurrentUser("id") userId: string) {
    return this.location.listSaved(userId);
  }

  @Post("saved")
  addSaved(@CurrentUser("id") userId: string, @Body() dto: SaveLocationDto) {
    return this.location.addSaved(userId, dto);
  }

  @Delete("saved/:id")
  removeSaved(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.location.removeSaved(userId, id);
  }
}