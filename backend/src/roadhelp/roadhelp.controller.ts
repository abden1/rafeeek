import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { RoadHelpService } from "./roadhelp.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { CreateRoadHelpDto } from "./roadhelp.dto";

@Controller("road-help")
export class RoadHelpController {
  constructor(private readonly roadHelp: RoadHelpService) {}

  @Post()
  create(@CurrentUser("id") userId: string, @Body() dto: CreateRoadHelpDto) {
    return this.roadHelp.create(userId, dto);
  }

  @Get("nearby")
  nearby(@CurrentUser("id") userId: string, @Query("lat") lat: string, @Query("lng") lng: string, @Query("radiusKm") radiusKm?: string) {
    return this.roadHelp.nearby(userId, parseFloat(lat), parseFloat(lng), radiusKm ? parseFloat(radiusKm) : 15);
  }

  @Get("mine")
  mine(@CurrentUser("id") userId: string) {
    return this.roadHelp.mine(userId);
  }

  @Patch(":id/offer")
  offer(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.roadHelp.offer(id, userId);
  }

  @Patch(":id/complete")
  complete(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.roadHelp.complete(id, userId);
  }

  @Patch(":id/cancel")
  cancel(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.roadHelp.cancel(id, userId);
  }
}